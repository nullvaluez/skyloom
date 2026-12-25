import { Vector3 } from 'three';
import { crashStakesOn } from '../../fly-settings.js';
import { clamp } from '../flight/core.js';
import { createCanopy } from './canopy.js';
import { Graze } from './graze.js';

const HARD = 1.5; // x the sink the legs are built for: they break
const WEAR = 1.1; // s a wingtip or the nose lasts on the ground at 70 m/s; for ever below 25
const REACH = 5; // m either side of a hit the slope is measured over
const TREES = 48; // m over the ground above which none reaches
const normal = new Vector3();
const up = new Vector3();
const arm = new Vector3();

/**
 * What becomes of a contact: a touch costs speed and paint and is told to FLIGHT every frame it lasts, an impact ends
 * the flight and waits for the scene's crash check, which hands it to the rewind. hit = { kind, part, x, y, z (scene
 * point), topY, speed m/s into the surface, along m/s, force 0..1 }.
 */
export class Judge {
  constructor({ runtime, ground, heightAt }) {
    this.runtime = runtime;
    this.ground = ground;
    this.heightAt = heightAt;
    this.hit = null;
    this.wear = 0;
    this.quiet = 9; // s since the skin last touched anything
    this.graze = new Graze();
    this.canopy = createCanopy({ runtime });
    this.last = { kind: '', part: '', x: 0, y: 0, z: 0, topY: 0, speed: 0, along: 0, force: 0 };
  }

  /** Once a frame, after the steps. k: scene units a metre. */
  after(dt, f, core, k) {
    const { hull, wheels, F } = core;
    const { worst } = hull;
    const { last } = this;
    const legs = wheels.hit;
    this.wear = Math.max(0, this.wear - 0.3 * dt);
    if (this.graze.left > 0) {
      this.graze.hold(f.pos, core, k, dt);
      this.wear += dt;
      this.runtime.finishFlight?.touch?.(last);
    }
    if (core.agl < TREES && core.speed > 2) this.branches(dt, f, core, k);
    this.quiet += dt;
    if (!worst.part && !legs) return;
    const { kind } = this.ground;
    const at = (part, x, y, z, speed, along, force) => Object.assign(last, { kind: kind === 'grass' || kind === 'soil' ? 'terrain' : kind, part, x: f.pos.x + (x - core.pos.x) * k, y, z: f.pos.z + (z - core.pos.z) * k, topY: y, speed, along, force });
    if (worst.part) {
      const water = kind === 'water';
      const thin = worst.thin && !(water && worst.part === 'nose');
      const most = worst.limit * (water ? (worst.part === 'nose' ? 1.6 : 0.85) : 1);
      if (thin) this.wear += dt * (0.3 + 1.55 * Math.max(0, worst.along / 70 - 0.35) * (this.ground.runway || water ? 0.7 : 1.4));
      const over = up.set(0, 1, 0).applyQuaternion(core.q).y < 0.25;
      at(worst.part, worst.x, worst.y, worst.z, worst.into, worst.along, clamp(0.2 + 0.12 * worst.force + 0.5 * (worst.into / most), 0, 1));
      if (worst.into > most || over || (thin && this.wear > WEAR)) this.end();
      else {
        this.runtime.finishFlight?.touch?.(last);
        if (this.quiet > 0.4) this.runtime.finishFlight?.event?.({ type: water ? 'splash' : 'scrape', kind: last.kind, part: last.part, force: last.force });
      }
      this.quiet = 0;
      worst.part = null;
      worst.along = worst.force = worst.into = 0;
    }
    // read by referee.js as well, which clears it
    if (legs && legs.sink > HARD * F.sink) {
      at('belly', core.pos.x, core.pos.y - wheels.clearance, core.pos.z, legs.sink, core.speed, 1);
      this.end();
    }
    wheels.hit = null;
  }
  /** Crowns give way and hold back what flies through them; the trunk below them does not give way. */
  branches(dt, f, core, k) {
    const { last, ground } = this;
    const { points, tip, other } = core.hull;
    const v = core.speed;
    let body = 0; // the fuselage is held once, however many points of it are in there
    for (const w of points) {
      const side = w === tip ? 1 : w === other ? -1 : 0;
      if (!side && w.part !== 'nose' && w.part !== 'belly') continue;
      arm.set(w.x, w.y, w.z).applyQuaternion(core.q);
      const x = f.pos.x + arm.x * k;
      const z = f.pos.z + arm.z * k;
      const top = this.canopy.topAt(x, z);
      const deep = top && top - (f.pos.y + arm.y - ground.h - ground.sx * arm.x - ground.sz * arm.z);
      if (!(deep > 0)) continue;
      const trunk = deep > 0.45 * top;
      const force = clamp(0.25 + 0.12 * deep, 0, 1);
      let held = v * (side ? 0.05 : 0.1) * clamp(deep / 4, 0.15, 1) * (trunk && side ? 3 : 1) * dt; // m/s
      if (!side) [held, body] = [Math.max(0, held - body), Math.max(held, body)];
      core.vel.multiplyScalar(1 - Math.min(0.5, held / v));
      core.r += (side * held * Math.abs(w.x)) / (core.wheels.k2[1] + w.x * w.x);
      if (trunk) this.wear += 3 * dt;
      Object.assign(last, { kind: 'tree', part: w.part, x, y: f.pos.y + arm.y, z, topY: ground.h + top, speed: 0, along: v, force });
      if (v > 35 && ((trunk && !side) || this.wear > WEAR)) this.end();
      else this.runtime.finishFlight?.touch?.(last);
    }
  }
  end() {
    if (crashStakesOn() && this.runtime.crashSys?.armed !== false) this.hit ??= { ...this.last };
  }

  /** The hit that ends this flight, once. */
  take() {
    const { hit } = this;
    this.hit = null;
    return hit;
  }

  wall(hit, f, core, k, sweep, dt) {
    const { last } = this;
    const at = sweep.from[hit.probe];
    const to = sweep.to[hit.probe];
    const felt = { part: '', into: 0, along: 0, force: 0, first: false };
    if (!this.graze.touch(hit, sweep, f.pos, core, k, dt, felt)) return false;
    if (felt.first) this.wear += 0.35;
    const { part, force } = felt;
    Object.assign(last, { kind: 'building', part, x: at.x + (to.x - at.x) * hit.fraction, y: at.y + (to.y - at.y) * hit.fraction, z: at.z + (to.z - at.z) * hit.fraction, topY: hit.topY, speed: felt.into, along: felt.along, force });
    if (this.wear > WEAR) return false;
    if (felt.first) this.runtime.finishFlight?.event?.({ type: 'scrape', kind: 'building', part, force });
    return true;
  }

  /** The sweep of the crash system has met something: is it no more than the hull can take? */
  gentle(hit, f, core, k, sweep, dt) {
    if (hit.kind === 'building') return this.wall(hit, f, core, k, sweep, dt);
    const { x, z } = hit;
    const d = REACH * k;
    const here = hit.topY;
    const e = this.heightAt(x + d, z) ?? here;
    const w = this.heightAt(x - d, z) ?? here;
    const s = this.heightAt(x, z + d) ?? here;
    const n = this.heightAt(x, z - d) ?? here;
    normal.set((w - e) / (2 * REACH), 1, (n - s) / (2 * REACH)).normalize();
    hit.speed = -core.vel.dot(normal);
    if (hit.speed > 0.8 * core.F.sink) return false;
    this.ground.eased = 0; // the ground is where it is: let the hull feel it
    return true;
  }
}
