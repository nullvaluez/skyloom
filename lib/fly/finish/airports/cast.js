import { Matrix4 } from 'three';
import { pose } from './bridge.js';

/**
 * Who works at one stand while its aircraft comes, stays and goes (plays.js): the bridge, the carts and trucks that drive
 * up and off again, cases on the belts, passengers in the glass tunnel, the man with the wands. u is the time since the
 * aircraft stopped, U when it is pushed; everything here is a function of u, so the scene may begin anywhere.
 */
const ease = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); }, hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
const COATS = [0x5a6270, 0x7a3a34, 0x39424c, 0x8d7a5c, 0x4a5f4a, 0x9aa0a6, 0x2e2f36, 0x6e5470], CIVIL = ['pax-a', 'pax-b', 'pax-c'], CASES = ['bag-a', 'bag-b', 'bag-c', 'bag-d'], WALK = 1.25, BELT = 0.42;
const swing = ([x, y, z], a, axis = 'X') => new Matrix4().makeTranslation(x, y, z).multiply(new Matrix4()[`makeRotation${axis}`](a)).multiply(new Matrix4().makeTranslation(-x, -y, -z));
/** By kind: when it comes and when it has gone, both as [begins, done]; from the end where negative. */
const HOURS = {
  gpu: [[15, 27], [-42, -28]], 'belt-loader': [[20, 34], [-60, -46]], tug: [[28, 44], [-70, -52]], cart: [[28, 44], [-70, -52]], 'cart-red': [[28, 44], [-70, -52]], 'tug-white': [[28, 44], [-70, -52]],
  catering: [[38, 54], [-150, -134]], 'catering-up': [[38, 54], [-150, -134]], 'catering-up-wide': [[38, 54], [-150, -134]], pushback: [[-46, -30], null], 'pushback-heavy': [[-46, -30], null],
};
const PEOPLE = { loader: [36, -62], crew: [10, -10], pair: [30, -80] }, TRAIN = new Set(['tug', 'cart', 'cart-red', 'tug-white']);

export class Cast {
  constructor(play, apron) {
    Object.assign(this, { play, apron, near: apron.near, s: play.s, items: [], cases: [], walkers: [], k: -1 });
    const { s } = this; this.right = [-s.uz, s.ux];
    for (const spot of play.spots) {
      const side = Math.sign((spot.x - s.x) * this.right[0] + (spot.z - s.z) * this.right[1]) || 1, hx = Math.cos(spot.heading), hz = Math.sin(spot.heading), tug = /^pushback/.test(spot.kind), from = TRAIN.has(spot.kind) ? [spot.x - hx * 46, spot.z - hz * 46] : tug ? [s.x + s.ux * 8 + this.right[0] * 17, s.z + s.uz * 8 + this.right[1] * 17] : [s.x + s.ux * 8 + this.right[0] * side * 15, s.z + s.uz * 8 + this.right[1] * side * 15];
      this.items.push({ spot, from, hx, hz, tug, train: TRAIN.has(spot.kind), hours: HOURS[spot.kind], people: PEOPLE[spot.kind], gear: spot.kind.startsWith('gear') });
    }
  }
  show(it, on, t) {
    if (!on) { if (it.thing) { this.near.remove(it.thing); it.thing = null; } return null; }
    it.thing ??= this.apron.dress(it.spot); if (it.thing) it.thing.set({ shown: Math.min(1, Math.max(0.02, t)) });
    return it.thing;
  }
  /** On the way from where it waits (0) to its place (1): a curve that ends in the direction it stands in. */
  drive(it, k) {
    const { spot, from: [ax, az] } = it, b = k * k * (3 - 2 * k), l = Math.hypot(spot.x - ax, spot.z - az), { s } = this;
    if (it.train) return [ax + (spot.x - ax) * b, az + (spot.z - az) * b, spot.heading];
    const t0 = it.tug ? [-this.right[0], -this.right[1]] : [-s.ux, -s.uz], d = [it.hx, it.hz], h = (p, q, m0, m1, t) => (2 * t ** 3 - 3 * t * t + 1) * p + (t ** 3 - 2 * t * t + t) * m0 + (-2 * t ** 3 + 3 * t * t) * q + (t ** 3 - t * t) * m1, at = (t) => [h(ax, spot.x, t0[0] * l, d[0] * l, t), h(az, spot.z, t0[1] * l, d[1] * l, t)], [x, z] = at(b), [x1, z1] = at(Math.min(1, b + 0.01)), [x0, z0] = at(Math.max(0, b - 0.01));
    return [x, z, b > 0.985 ? spot.heading : Math.atan2(z1 - z0, x1 - x0)];
  }

  update(now) {
    const { play, s } = this, stay = play.state === 'stay', u = stay ? now - play.since : play.state === 'come' ? (now - play.since) - play.ends : play.state === 'empty' ? -1e3 : 1e3, U = play.stays, time = (t) => (t < 0 ? U + t : t);
    for (const it of this.items) {
      const spot = it.spot;
      if (it.gear || it.people) { const [a, b] = it.gear ? [11, -14] : it.people, k = Math.min(ease(time(a), time(a) + 1.6, u), 1 - ease(time(b), time(b) + 1.6, u)); this.show(it, stay && k > 0, k); continue; }
      if (!it.hours) continue;
      const [come, leave] = it.hours, a = [time(come[0]), time(come[1])], b = leave && [time(leave[0]), time(leave[1])], there = stay && u > a[0] && (!b || u < b[1]);
      if (it.tug && !stay) { this.tow(it, now); continue; }
      const t = this.show(it, there, Math.min(ease(a[0], a[0] + 1.2, u), b ? 1 - ease(b[1] - 1.2, b[1], u) : 1)); if (!t) continue;
      const off = b ? ease(b[0], b[1], u) : 0, k = u < a[1] ? (u - a[0]) / (a[1] - a[0]) : 1, still = k >= 1 && off <= 0;
      if (!still || !it.rests) { const [x, z, h] = it.train && off > 0 ? [spot.x + it.hx * 42 * off * off, spot.z + it.hz * 42 * off * off, spot.heading] : this.drive(it, off > 0 ? 1 - (u - b[0]) / (b[1] - b[0]) : k); t.at(x, spot.y, z, h); it.rests = still; }
      if (t.name === 'catering') { const up = Math.max(0, spot.rise - 0.95) * Math.min(ease(a[1] + 2, a[1] + 14, u), 1 - ease(b[0] - 16, b[0] - 3, u)); if (up !== it.up) { it.up = up; t.part(1, new Matrix4().makeTranslation(0, up, 0)); t.part(2, new Matrix4().makeTranslation(0, 0.72, 0).multiply(new Matrix4().makeScale(1, Math.max(0.12, up), 1))); } }
      if (t.name === 'belt-loader') { const up = Math.asin(Math.min(0.45, Math.max(0, (spot.rise - 1.12) / 6.4))) * Math.min(ease(a[1], a[1] + 6, u), 1 - ease(b[0] - 7, b[0], u)); if (up !== it.up) { it.up = up; t.part(1, swing(t.model.parts.boom[1], up)); } }
      t.set({ lamps: still ? (t.name === 'belt-loader' ? 1 : 0) : 3 });
    }
    this.bridge(stay ? Math.min(Math.min(1, Math.max(0, (u - 15) / 23)), 1 - Math.min(1, Math.max(0, (u - U + 27) / 20))) : 0);
    this.belts(stay ? u : -1, U, now); this.people(stay ? u : -1, U, now); this.marshal(u, now);
  }
  bridge(k) {
    const q = this.apron.bridges.find((b) => b.b === this.play.bridge); if (!q) return; const moves = k !== q.k;
    q.k = k; if (q.thing && (moves || this.k !== q.thing)) { this.tunnel = pose(q.thing, q.b, k); this.k = q.thing; } q.thing?.set({ lamps: moves ? 1 : 0 }); this.docked = k >= 1 && q.fine;
  }
  /** Cases out of the hold for the first half, into it for the second, one every four seconds on each belt. */
  belts(u, U, now) {
    const loaders = this.items.filter((it) => it.thing?.name === 'belt-loader' && it.rests), a = 44, b = U - 72, half = (a + b) / 2; let n = 0;
    if (u > a && u < b) for (const it of loaders) for (let k = 0; k < 4; k++) {
      const down = u < half, run = 7.3 / BELT, p = ((now + k * (run / 4) + it.spot.seed * 9) % run) / run, id = Math.floor((now + k * (run / 4) + it.spot.seed * 9) / run) + k * 7, c = (this.cases[n] ??= {}), name = CASES[Math.floor(hash(id, k) * 4)];
      if (c.name !== name) { if (c.thing) this.near.remove(c.thing); c.thing = this.near.add(name, { seed: hash(id, 2) }); c.name = name; } n++;
      if (!c.thing) continue;
      const z = 3.55 - 7.1 * (down ? 1 - p : p), t = it.thing; c.thing.root.copy(t.root).multiply(t.parts.get(1)).multiply(new Matrix4().makeTranslation(0.36 + (hash(id, 5) - 0.5) * 0.25, 1.1, z)).multiply(new Matrix4().makeRotationY(1.5 + hash(id, 7))); c.thing.x = t.x; c.thing.z = t.z; c.thing.stale = true; c.thing.set({ shown: Math.min(1, Math.min(p, 1 - p) * 26) });
    }
    for (; n < this.cases.length; n++) if (this.cases[n].thing) { this.near.remove(this.cases[n].thing); this.cases[n] = {}; }
  }
  /** Passengers walk off through the bridge, later others walk on. */
  people(u, U, now) {
    const b = this.play.bridge, w = this.tunnel, off = [44, 15], on = [Math.max(80, U - 158), 22]; let n = 0;
    if (this.docked && w) for (const [first, many, way] of [[...off, -1], [...on, 1]]) for (let i = 0; i < many; i++) {
      const t0 = first + i * 2.6 + hash(i, b.x) * 1.6, inside = b.link - 1.2, long = w.len + 1.5 + inside, d = (u - t0) * WALK * (0.9 + 0.25 * hash(i, 3)); if (d < 0 || d > long || n >= 9) continue;
      const c = (this.walkers[n] ??= {}), name = CIVIL[Math.floor(hash(i + way, b.z) * 3)]; if (c.name !== name) { if (c.thing) this.near.remove(c.thing); c.thing = this.near.add(name); c.name = name; } n++; if (!c.thing) continue;
      const p = way > 0 ? d - inside : w.len + 1.5 - d, side = (hash(i, 8) - 0.5) * 0.9, a = p < 0 ? b.wall + Math.PI : w.way, x = b.x + Math.cos(a) * (p < 0 ? p : p), z = b.z + Math.sin(a) * p, y = p < 0 ? b.floor : w.line(Math.min(p, w.len)) - (p > w.len - 10.4 ? 0.24 : 0), stride = Math.sin(d * 4.1 + i) * 0.52, L = c.thing.model.parts;
      c.thing.at(x - Math.sin(a) * side, y + 0.01, z + Math.cos(a) * side, way > 0 ? a : a + Math.PI); c.thing.part(1, swing(L.legL[1], stride)).part(2, swing(L.legR[1], -stride)).part(3, swing(L.armL[1], -stride * 0.7)).part(4, swing(L.armR[1], stride * 0.5));
      c.thing.set({ tint: COATS[Math.floor(hash(i, 11 + way) * COATS.length)], seed: hash(i, 4), shown: Math.min(1, Math.min(d, long - d) * 1.2) });
    }
    for (; n < this.walkers.length; n++) if (this.walkers[n].thing) { this.near.remove(this.walkers[n].thing); this.walkers[n] = {}; }
  }
  /** Waves the aircraft in, then crosses the wands. */
  marshal(u, now) {
    const on = u > -46 && u < 7, { s } = this; if (!on) { if (this.man) { this.near.remove(this.man); this.man = null; } return; }
    this.man ??= this.near.add('marshal', { seed: 0.4 }); if (!this.man) return;
    const L = this.man.model.parts, stop = ease(-2.5, 0.5, u), a = (1 - stop) * (0.30 + 0.42 * Math.sin(now * 3.3)); this.man.at(s.x + s.ux * 8.5, s.y, s.z + s.uz * 8.5, Math.atan2(-s.uz, -s.ux)); this.man.part(3, swing(L.armL[1], a).multiply(swing(L.armL[1], -0.55 * stop, 'Z'))).part(4, swing(L.armR[1], a).multiply(swing(L.armR[1], 0.55 * stop, 'Z'))); this.man.set({ lamps: 4, shown: Math.min(ease(-46, -44.5, u), 1 - ease(5.5, 7, u)) });
  }
  /** The tug on its bar before the nose while it pushes, then off to where it waits. */
  tow(it, now) {
    const { play, s } = this, big = it.spot.kind === 'pushback-heavy', bar = big ? 9.3 : 7.05, t = now - play.since, o = play.now;
    if (play.state === 'push' || (play.state === 'start' && t < 24)) {
      const th = this.show(it, true, 1); if (!th) return; const nx = o.x + Math.cos(o.heading) * play.body.nose, nz = o.z + Math.sin(o.heading) * play.body.nose;
      if (play.state === 'push') { // the bar points along the way the nose wheel has come
        const dx = nx - (it.nx ?? nx - s.ux), dz = nz - (it.nz ?? nz - s.uz), l = Math.hypot(dx, dz); it.dir ??= Math.atan2(s.uz, s.ux); if (l > 0.02) { const want = Math.atan2(-dz, -dx), turn = Math.atan2(Math.sin(want - it.dir), Math.cos(want - it.dir)); it.dir += Math.max(-0.02, Math.min(0.02, turn)); it.nx = nx; it.nz = nz; }
        th.at(nx + Math.cos(it.dir) * bar, s.y, nz + Math.sin(it.dir) * bar, it.dir + Math.PI); it.hold = [nx + Math.cos(it.dir) * bar, nz + Math.sin(it.dir) * bar, it.dir + Math.PI];
      } else { const k = ease(5, 23, t), [x, z, h] = it.hold ?? [nx, nz, 0]; th.at(x - Math.cos(h) * 16 * k + Math.sin(h) * 26 * k * k, s.y, z - Math.sin(h) * 16 * k - Math.cos(h) * 26 * k * k, h - 0.9 * k); th.set({ shown: 1 - ease(21, 23.5, t) }); }
      th.set({ lamps: 3 });
    } else { this.show(it, false); it.nx = it.dir = undefined; it.rests = false; }
  }
  dispose() { for (const c of [...this.items, ...this.cases, ...this.walkers]) if (c.thing) this.near.remove(c.thing); if (this.man) this.near.remove(this.man); }
}
