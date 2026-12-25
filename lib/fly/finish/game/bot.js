import { FlightCore } from '../flight/core.js';
import { Run } from './run.js';
import { follow, planAt, speedPlan } from './pilot.js';

/**
 * A ring's breath: a push along the path, worth most through the middle. The one thing in a run no real aircraft has,
 * so it is small, it is the same for everybody, and it is the reward for precision.
 */
const BREATH = { sec: 0.35, clean: 0.04, rim: 0.015 };
export class Breath {
  constructor() { this.left = this.rate = 0; }
  take(off) {
    this.left = BREATH.sec;
    this.rate = (BREATH.rim + (BREATH.clean - BREATH.rim) * Math.max(0, 1 - Math.max(0, off - 0.3) / 0.7)) / BREATH.sec;
  }
  /** Factor for the velocity over the next dt seconds. */
  step(dt) {
    const t = Math.min(dt, this.left);
    this.left -= t;
    return 1 + this.rate * t;
  }
}

/** Where a run begins for an aircraft: a little over two seconds before its first ring, faster than cruise. */
export function rollingStart(line, gates, F, plan) {
  const at = gates[0].s;
  const v = Math.min(F.ias.cruise * (F.eng === 'none' ? 1.2 : 1.25), F.ne * 0.95, plan ? planAt(line, plan, at) : Infinity);
  return { s: at - Math.max(180, v * 2.2), v };
}

/** Flies a line like a player would who never makes a mistake. A generator, so that the page can spread it over frames; returns the times. */
function* flyLine(line, gates, F, { push = 0.86, limit = 900, watch = null } = {}) {
  const plan = speedPlan(line, F, push);
  const core = new FlightCore(F);
  const run = new Run({ line, gates, rolling: true });
  const breath = new Breath();
  const start = rollingStart(line, gates, F, plan);
  const p = line.at(start.s, {});
  const d = line.dir(Math.max(0, start.s), {});
  core.set(start.v, Math.atan2(d.x, -d.z), Math.asin(d.y), p.y);
  core.pos.set(p.x, p.y, p.z);
  core.spool = 0.8;
  const cmd = {};
  const was = { x: p.x, y: p.y, z: p.z };
  let s = start.s;
  let worst = 0;
  let top = 0;
  let load = 0;
  for (let i = 0; run.state !== 'finished' && run.state !== 'left' && i < limit * 60; i++) {
    follow(line, plan, F, core.pos, core, s, cmd);
    s = cmd.s;
    for (let k = 0; k < 2; k++) {
      Object.assign(was, { x: core.pos.x, y: core.pos.y, z: core.pos.z });
      core.vel.multiplyScalar(breath.step(1 / 120));
      core.step(1 / 120, cmd);
      for (const e of run.step(was, core.pos, 1 / 120)) if (e.type === 'ring') { breath.take(e.off); worst = Math.max(worst, e.off); }
    }
    top = Math.max(top, core.speed);
    load = Math.max(load, core.n);
    watch?.(core, s, i / 60);
    if (i % 60 === 59) yield i;
  }
  return { done: run.state === 'finished', ms: run.timeMs, splits: Array.from(run.splits, Math.round), misses: run.misses, clean: run.clean, worst, top, load };
}
export function flyLineNow(...args) {
  const it = flyLine(...args);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}
