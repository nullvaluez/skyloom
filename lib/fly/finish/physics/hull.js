import { Vector3 } from 'three';
import { G, clamp, lag } from '../flight/core.js';
import { HULLS } from './hulls.js';

const DEG = Math.PI / 180;
const SOFT = 0.04; // m a point is pressed in by one g
const STIFF = G / SOFT;
const DAMP = 1.8 * Math.sqrt(STIFF); // metal does not bounce
/** How a skin slides: friction on what the wheels call by the same name. Earth gives way and holds. */
const SLIDE = { runway: 0.32, deck: 0.36, concrete: 0.34, asphalt: 0.34, ice: 0.05, snow: 0.18, sand: 0.5, grass: 0.45, soil: 0.52, rock: 0.55 };

/**
 * Water: `draught` of the hull at rest as a share of its length, lift of a planing metre a second into it at a metre a
 * second along it, drag of a metre of depth at the speed squared. How much of it a part meets: WET.
 */
const WATER = { draught: 0.045, plane: 0.16, drag: 0.006 };
const WET = { belly: 1, nose: 0.7, tail: 0.6, left: 0.3, right: 0.3 };

const right = new Vector3();
const up = new Vector3();
const aft = new Vector3();
const normal = new Vector3();
const u = new Vector3();
const force = new Vector3();

/** What a push in direction d at a point of the body moves, as the aircraft's mass over the mass felt there: 1 at the centre, 40 at a wingtip. */
function weight(d, x, y, z, k2) {
  const dx = d.dot(right);
  const dy = d.dot(up);
  const dz = d.dot(aft);
  return 1 + (y * dz - z * dy) ** 2 / k2[0] + (z * dx - x * dz) ** 2 / k2[1] + (x * dy - y * dx) ** 2 / k2[2];
}

/**
 * Everything of an aircraft that is not a wheel and can meet the ground: nose, belly, tail, wingtips, engines, fin and
 * propeller. A touch is a push and friction where it happens: a wingtip on the runway costs speed and turns the nose
 * toward it, a belly slides to a stop. How hard one was says `worst`; service.js decides what becomes of it.
 */
export class Hull {
  /** wheels: the Undercarriage, for the ground below and the radii of gyration. */
  constructor(id, F, wheels) {
    const h = HULLS[id];
    this.wheels = wheels;
    const { y: ground, z: axle } = wheels.legs[0];
    // No tail lower than the angle the type is rotated to: some models still stand on legs that are too short.
    const clear = ([x, y, z]) => [x, Math.max(y, ground + 0.15 + Math.max(0, z - axle) * Math.tan((F.strike + 0.5) * DEG)), z];
    const point = (part, [x, y, z], limit, thin = false) => ({ part, x, y, z, limit, thin }); // thin: wears through
    const { sink } = F;
    this.points = [
      point('nose', h.nose, 3.5, true),
      ...h.belly.map((p) => point('belly', clear(p), 1.3 * sink + 1)),
      point('tail', clear(h.tail), sink + 1),
      point('left', [-h.tip[0], h.tip[1], h.tip[2]], sink, true),
      point('right', h.tip, sink, true),
      point('tail', h.fin, 1.5),
      ...(h.pod ? [point('left', clear([-h.pod[0], h.pod[1], h.pod[2]]), sink + 0.5), point('right', clear(h.pod), sink + 0.5)] : []),
      ...(h.disc ? [point('nose', [0, Math.max(h.disc[1], ground + 0.2), h.disc[2]], 2, true)] : []),
    ];
    this.tip = this.points.find((p) => p.part === 'right'); // the wing, not the engine
    this.other = this.points.find((p) => p.part === 'left');
    this.top = this.points.find((p) => p.part === 'tail' && p.y === h.fin[1]);
    this.reach = Math.max(...this.points.map((p) => Math.hypot(p.x, p.y, p.z))) + 1;
    this.depth = -Math.min(...this.points.filter((p) => p.part === 'belly').map((p) => p.y)); // m the belly hangs below the origin
    /** The hardest contact since somebody read it: part, m/s into the surface and along it, share of a g it took, place in the core's metres. */
    this.worst = { part: null, thin: false, into: 0, along: 0, force: 0, limit: 1, x: 0, y: 0, z: 0 };
    this.touching = false;
  }
  reset() {
    this.touching = false;
    this.worst.part = null;
  }
  /** The bank that keeps the wingtips off the ground, where the aircraft will be in a second and with the nose this high. */
  room(core) {
    const { x, y, z } = this.tip;
    const wheels = core.agl - this.wheels.clearance;
    const h = core.agl - clamp(1.2 * -core.vel.y, 0, Math.max(0, wheels)) + y * Math.cos(core.pitch) - z * Math.sin(core.pitch) - 0.3;
    return h >= x ? Infinity : 0.85 * Math.asin(clamp(h / x, 0.01, 1));
  }

  /** Called by the core after the wheels: adds what the skin feels to acc and turns the aircraft. True while it rests on its belly or slides. */
  step(core, acc, dt) {
    const g = this.wheels.ground;
    this.touching = false;
    if (!g || !g.known || core.agl > this.reach) return false;
    right.set(1, 0, 0).applyQuaternion(core.q);
    up.set(0, 1, 0).applyQuaternion(core.q);
    aft.set(0, 0, 1).applyQuaternion(core.q);
    normal.set(-g.sx, 1, -g.sz).normalize();
    const { k2, cg } = this.wheels;
    const slide = SLIDE[g.kind] ?? 0.4;
    const wet = g.kind === 'water';
    const { L } = core.F;
    const broad = Math.sqrt(20 / L); // a big hull has less skin for its weight
    const { p, qr, r } = core;
    let mx = 0;
    let my = 0;
    let mz = 0;
    let resting = false;
    for (const w of this.points) {
      const px = right.x * w.x + up.x * w.y + aft.x * w.z;
      const py = right.y * w.x + up.y * w.y + aft.y * w.z;
      const pz = right.z * w.x + up.z * w.y + aft.z * w.z;
      const gap = (core.pos.y + py - (g.h + g.sx * (core.pos.x + px - g.x) + g.sz * (core.pos.z + pz - g.z))) * normal.y;
      if (gap >= 0) continue;
      u.set(core.vel.x - g.vx, core.vel.y - g.vy, core.vel.z - g.vz).addScaledVector(right, p * w.y - r * w.z).addScaledVector(up, -p * w.x - qr * w.z).addScaledVector(aft, qr * w.y + r * w.x);
      const into = -u.dot(normal);
      const z = w.z - cg;
      // At the end of a wing the aircraft is light: it gives way by turning. Spring, damper and friction know that.
      const heavy = weight(normal, w.x, w.y, z, k2);
      u.addScaledVector(normal, into);
      const along = u.length();
      const N = wet
        ? clamp(WET[w.part] * ((G * -gap) / (3 * WATER.draught * L) + (WATER.plane * along * broad + 3) * into), 0, (18 * G) / heavy)
        : clamp((STIFF * -gap + DAMP * into) / heavy, 0, 25 * G);
      force.copy(normal).multiplyScalar(N);
      if (along > 1e-3) {
        u.multiplyScalar(1 / along);
        const rub = wet ? WET[w.part] * WATER.drag * broad * Math.min(1.5, -gap) * along * along + 0.05 * N : slide * N;
        force.addScaledVector(u, -Math.min(rub, (0.5 * along) / dt / weight(u, w.x, w.y, z, k2)));
      }
      acc.add(force);
      const fx = force.dot(right);
      const fy = force.dot(up);
      const fz = force.dot(aft);
      mx += w.y * fz - z * fy;
      my += z * fx - w.x * fz;
      mz += w.x * fy - w.y * fx;
      this.touching = true;
      if (w !== this.tip && w !== this.other && w !== this.top) resting = true; // on anything but a wingtip or its fin
      const { worst } = this;
      if (!worst.part || into / w.limit > worst.into / worst.limit) Object.assign(worst, { part: w.part, thin: w.thin, into, limit: w.limit, x: core.pos.x + px, y: core.pos.y + py, z: core.pos.z + pz });
      worst.along = Math.max(worst.along, along);
      worst.force = Math.max(worst.force, N / G);
    }
    core.qr += (mx / k2[0]) * dt;
    core.r -= (my / k2[1]) * dt;
    core.p -= (mz / k2[2]) * dt;
    return resting;
  }

  /** Nose rate while it lies on its belly: the ground says it, the tail helps as far as it has air. */
  nod(core, qr, pull, dt) {
    const wind = Math.min(1, (core.eas / (0.7 * core.F.ias.slow)) ** 2);
    return lag(qr, pull * core.F.nodes * DEG * wind, 1 + 2 * wind, dt);
  }
}
