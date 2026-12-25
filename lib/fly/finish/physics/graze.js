import { Quaternion, Vector3 } from 'three';
import { buildingHit } from '../../building-contact.js';
import { clamp } from '../flight/core.js';

/**
 * A wall, a roof or a mast that is touched and not hit. The sweep of the crash system has found the contact; here the
 * place and the angle decide. A wingtip may scrape along a facade and may lose its last yard to a corner, a belly may
 * brush a roof: that costs speed and paint, turns the nose, and one flies on. The rest ends the flight.
 */
const SCRAPE = 16; // m/s into a wall a wingtip stands
const SKIN = 6; // the same for nose, belly and tail
const YARD = 0.17; // of a wing, from its tip, that may meet a corner
const HOLD = 0.25; // s one touch lasts at least
const LONGEST = 1.2; // s after which a wall that has not been met again is behind us
const COST = 0.35; // friction of skin on a facade
const CORNER = [0.08, 14]; // speed a corner takes from a wingtip: share of what it has, m/s at most
const PARTS = ['belly', 'nose', 'left', 'right', 'tail', 'tail'];

const vel = new Vector3();
const n = new Vector3();
const push = new Vector3();
const turn = new Vector3();
const axis = new Vector3();
const a = new Vector3();
const b = new Vector3();
const back = new Quaternion();

export class Graze {
  constructor() {
    this.normal = new Vector3(); // of the surface that is touched, out of it, true axes
    this.at = new Vector3(); // a point of it, scene
    this.arm = new Vector3(); // the part that touches it, body axes, m
    this.left = this.since = 0; // s until the touch is over; since the surface was met last
  }
  reset() { this.left = 0; }

  /** Once a frame while it lasts: the part comes out of the wall within a tenth of a second and stays a hand's breadth off. */
  hold(pos, core, k, dt) {
    if (this.left <= 0) return;
    const { normal, at } = this;
    this.since += dt;
    this.left = this.since > LONGEST ? 0 : this.left - dt;
    a.copy(this.arm).applyQuaternion(core.q);
    const deep = 0.3 + ((at.x - pos.x) / k - a.x) * normal.x + (at.y - pos.y - a.y) * normal.y + ((at.z - pos.z) / k - a.z) * normal.z;
    if (deep > 0.3) this.left = Math.max(this.left, 0.06);
    core.shove.copy(normal).multiplyScalar(Math.max(0, 9 * deep - core.vel.dot(normal)));
  }

  /**
   * hit: { probe 0 belly, 1 nose, 2 left tip, 3 right tip, 4 tail, 5 back; fraction; normal in scene units; column }.
   * from, to: the probes before and after the frame; start: the aircraft before it, pos: after. Writes what was felt to
   * `out` ({ part, into, along, force, first }); false: too much.
   */
  touch(hit, { from, to, start }, pos, core, k, dt, out) {
    const { probe } = hit;
    const { F } = core;
    const side = probe === 2 ? -1 : probe === 3 ? 1 : 0;
    const going = this.left > 0;
    vel.subVectors(to[probe], from[probe]);
    vel.set(vel.x / k, vel.y, vel.z / k).divideScalar(Math.max(1e-4, dt));
    n.set(hit.normal.x * k, hit.normal.y, hit.normal.z * k).normalize();
    if (n.dot(vel) > 0) n.negate();
    const into = -vel.dot(n);
    out.first = !going;
    out.part = PARTS[probe];
    out.into = into;
    out.along = Math.sqrt(Math.max(0, vel.lengthSq() - into * into));
    out.force = clamp(0.25 + 0.05 * into, 0, 1);
    // On its way out of the wall it came into, or past a ledge of it.
    if (going && Math.abs(n.dot(this.normal)) > 0.8) {
      if (n.dot(this.normal) > 0) this.since = 0;
      return true;
    }
    const scrapes = into < (side ? SCRAPE : n.y > 0.7 ? 1.3 * F.sink + 1 : SKIN);
    if (scrapes) {
      push.copy(vel).addScaledVector(n, into).normalize().multiplyScalar(-COST * into);
      this.normal.copy(n);
      this.at.lerpVectors(from[probe], to[probe], hit.fraction);
      this.arm.set((to[probe].x - pos.x) / k, to[probe].y - pos.y, (to[probe].z - pos.z) / k).applyQuaternion(back.copy(core.q).invert());
      this.since = 0;
      this.left = HOLD;
    } else {
      if (!side) return false;
      const inside = (p, at, tip) => p.subVectors(tip, at).multiplyScalar(1 - YARD).add(at);
      if (buildingHit(inside(a, start, from[probe]), inside(b, pos, to[probe]), hit.column) <= 1) return false;
      if (going) return true; // the far side of the same corner
      out.force = 1;
      push.copy(vel).multiplyScalar(-Math.min(CORNER[0], CORNER[1] / vel.length()));
      this.normal.set(0, 0, 0);
      this.since = 0;
      this.left = HOLD;
    }
    core.vel.add(push);
    // Held back at one side it turns, no further than its fin brings it round again.
    a.set((to[probe].x - pos.x) / k, to[probe].y - pos.y, (to[probe].z - pos.z) / k);
    turn.crossVectors(a, push.addScaledVector(n, scrapes ? 0.4 * into : 0));
    const { k2 } = core.wheels;
    const spin = (x, y, z, i, top) => clamp(turn.dot(axis.set(x, y, z).applyQuaternion(core.q)) / (k2[i] + a.lengthSq()), -top, top);
    core.qr += spin(1, 0, 0, 0, 0.12 * F.wq);
    core.r -= spin(0, 1, 0, 1, 0.24 * F.wr);
    core.p -= spin(0, 0, 1, 2, 0.35 * F.wp);
    return true;
  }
}
