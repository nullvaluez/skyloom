import { Euler, Quaternion, Vector3 } from 'three';
import { CRASH } from './fly-constants';
import { buildingHit } from './building-contact';

const attitude = new Euler(0, 0, 0, 'YXZ'), rotation = new Quaternion();
const probes = () => Array.from({ length: 6 }, () => new Vector3());

// Physical metres around the aircraft origin. Use model proportions, never
// the map style's display multiplier. Offsets rotate about the aircraft
// before their horizontal components enter the Mercator frame.
function hull(out, flight, k, size) {
  const length = flight.cfg.lengthM ?? 20;
  const span = size?.length > 0 ? length * size.width / size.length : length * 0.72;
  const height = size?.length > 0 ? length * size.height / size.length : length * 0.23;
  rotation.setFromEuler(attitude.set(flight.pitch, -flight.heading, -flight.bank));
  out[0].set(0, -height * 0.32, 0);
  out[1].set(0, 0, -length * 0.48);
  out[2].set(-span * 0.48, 0, 0);
  out[3].set(span * 0.48, 0, 0);
  out[4].set(0, height * 0.30, length * 0.40);
  out[5].set(0, height * 0.24, -length * 0.18);
  for (const p of out) {
    p.applyQuaternion(rotation);
    p.x *= k;
    p.z *= k;
    p.add(flight.pos);
  }
}

/** Probe both ends against the SAME resident terrain this tick. A finer
 * tile arriving around a stationary aircraft cannot manufacture a crossing. */
function traceGround(a, b, k, sample, result) {
  const count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (k * CRASH.terrain.probeSpacingM)));
  let previous = null;
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const ground = sample(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
    const gap = ground == null ? null : a.y + (b.y - a.y) * t - ground;
    if (gap != null && gap <= 0 && previous != null && previous >= 0 && previous > gap) {
      const fraction = (i - 1 + previous / (previous - gap)) / count;
      if (fraction < result.fraction) Object.assign(result, { kind: 'terrain', fraction, topY: ground,
        x: a.x + (b.x - a.x) * fraction, z: a.z + (b.z - a.z) * fraction });
      return;
    }
    if (i === count && gap != null && gap < 0) result.lift = Math.max(result.lift, -gap + 1);
    previous = gap;
  }
}

export class CrashSystem {
  constructor() {
    this.armT = 0;
    this.lastKind = null;
    this.start = new Vector3();
    this.from = probes();
    this.to = probes();
    this.contact = { normal: new Vector3() };
    this.facing = new Vector3();
  }
  disarm() { this.armT = 0; }
  get armed() { return this.armT >= CRASH.armDelaySec; }

  beginStep(flight, k, size) {
    this.start.copy(flight.pos);
    hull(this.from, flight, k, size);
  }

  update(dt, ctx) {
    this.armT += dt;
    const world = ctx.flight?.world; // FINISH_PHYSICS: wheels and hull feel the ground themselves
    const felt = world?.takeHit();
    if (felt && this.armed) return felt;
    if (!ctx.enabled || !this.armed || ctx.autopilot) return null;
    const { flight, mercK, size, sampleGround } = ctx;
    const end = flight.pos;
    hull(this.to, flight, mercK, size);
    const result = this.contact;
    Object.assign(result, { kind: null, fraction: Infinity, lift: 0, topY: 0 });
    // At cruise one fuselage trace is enough. Near terrain, sweep the nose,
    // belly, tail and both wingtips, including their travel during a roll.
    const near = Math.min(this.start.y, end.y) - flight.groundElev < CRASH.terrain.fullHullAglM;
    if (ctx.terrain !== false && !(world && (flight.dynamics.core.wheels.touching || flight.dynamics.core.hull.touching))) {
      for (let i = 0; i < (near ? this.to.length : 1); i++) {
        traceGround(this.from[i], this.to[i], mercK, sampleGround, result);
      }
    }
    if (ctx.satellite && ctx.satBuildings) {
      let bottom = Infinity;
      for (let i = 0; i < this.from.length; i++) bottom = Math.min(bottom, this.from[i].y, this.to[i].y);
      const radius = Math.hypot(end.x - this.start.x, end.z - this.start.z) / 2 +
        (flight.cfg.lengthM ?? 20) * mercK;
      const columns = ctx.satBuildings.queryColumns?.((end.x + this.start.x) / 2,
        (end.z + this.start.z) / 2, radius, Infinity, true, bottom);
      for (const column of columns ?? []) {
        if (column.topY < bottom) continue;
        for (let i = 0; i < this.from.length; i++) {
          const fraction = buildingHit(this.from[i], this.to[i], column, this.facing);
          if (fraction >= result.fraction) continue;
          Object.assign(result, { kind: 'building', fraction, topY: column.topY, probe: i, column });
          result.normal.copy(this.facing);
        }
      }
    }
    if (result.kind && world?.gentle(result, flight, this, dt)) return null;
    if (result.kind) {
      end.lerp(this.start, 1 - result.fraction);
      this.lastKind = result.kind;
      return result;
    }
    // Streaming supplied terrain where the whole segment was already buried.
    // Clear the new surface once, without reporting an impact or using a
    // missing elevation as a substitute for sea level.
    if (result.lift > 0 && !world) end.y += result.lift;
    return null;
  }
}

/** Place the restart behind the impact. Reserve clearance over the first
 * seconds of the new track as well, including the obstacle just encountered. */
export function respawnPose(track, groundElev, mercK, sampleGround, buildings) {
  const k = mercK || 1, dx = Math.sin(track.heading) * k, dz = -Math.cos(track.heading) * k;
  const x = track.x - dx * CRASH.respawn.backM, z = track.z - dz * CRASH.respawn.backM;
  const elev = sampleGround?.(x, z) ?? groundElev;
  let highest = Math.max(elev, track.topY ?? elev);
  if (sampleGround) {
    const reach = Math.max(CRASH.respawn.backM, (track.cruise ?? 0) * (CRASH.armDelaySec + 3));
    for (let along = 0; along <= reach; along += 100) {
      const px = x + along * dx, pz = z + along * dz;
      highest = Math.max(highest, sampleGround(px, pz) ?? -Infinity);
      for (const c of buildings?.queryColumns?.(px, pz, 55 * k) ?? []) {
        if (Math.hypot(px - c.x, pz - c.z) <= c.r + 55 * k) highest = Math.max(highest, c.topY);
      }
    }
  }
  return { x, y: highest + CRASH.respawn.aglM, z, elev };
}
