import { clamp, lag, smooth, wrap } from '../flight/core.js';

/**
 * What he dares us to. He draws level with our canopy, looks across, dips his nose and goes ahead; one sentence with one key
 * says what it is. Eight seconds, then he falls back to his place and does not ask again for four minutes.
 *
 *   race    first at the heart of the place, by his own way: honest, his speed is what the plain airframe gives, and he makes
 *           mistakes, more of them the farther he is ahead
 *   chase   he breaks and runs, low, through what there is; what counts is how long we stay behind him
 *
 * goals(s): { name, x, z, y, by } of the heart of this place, scene units, or null; tell(prompt | null); hold: { get(key), set(key, value) } our best.
 */
export const DARE = { after: 55, every: 240, asks: 8, race: [4500, 17000] }; // s with us before the first, s between two, s one has; m
const RUN = { sec: 60, near: 70, far: 800, cone: 0.21, lost: 14, ahead: 165 }; // s a chase lasts; m and rad that count as behind him; s out of it that end it; m he likes to keep
const SHOWS = 4.2; // s at the start of a chase in which he can be seen by anybody
const TURNS = [0, 0.3, -0.3, 0.62, -0.62, 1.05, -1.05, 1.5, -1.5];
const LEVELS = [38, 75, 130, 240]; // m over the ground
const V3 = () => ({ x: 0, y: 0, z: 0 });
const plural = (n) => `${n} second${n === 1 ? '' : 's'}`;

export class Games {
  constructor({ man, plain, goals = () => null, tell = () => {}, best = { get: () => null, set: () => {} }, on = () => {} }) {
    Object.assign(this, { man, plain, goals, tell, best, on });
    this.rich = man.F;
    this.state = 'idle';
    this.next = DARE.after;
    this.t = 0;
    this.told = '';
    this.a = V3();
    this.b = V3();
    this.c = V3();
    this.score = new Float64Array(TURNS.length);
    this.levels = new Uint8Array(TURNS.length).fill(2);
    this.took = 0;
    this.race = (w, dt, s) => this.races(w, dt, s);
    this.run = (w, dt, s) => this.runs(w, dt, s);
  }
  get playing() { return this.state === 'race' || this.state === 'chase'; }
  say(text, more) { if (text === this.told && !more) return; this.told = text; this.tell(text ? { text, ...more } : null); }

  /** Once a frame, before he flies. pressed: the key of the sentence. */
  frame(dt, s, pressed) {
    const { man } = this;
    this.t += dt;
    if (man.away || man.phase === 'join') { if (this.playing) this.end(null); this.state = 'idle'; return; }
    if (this.playing) return;
    const quiet = Math.abs(s.bank) < 0.45 && s.n < 2 && man.narrow === 0;
    this.next -= dt;
    if (this.state === 'idle') {
      if (this.next > 0 || !man.home || !quiet) return;
      this.pick(s);
      this.state = 'level';
      this.since = 0;
      man.sit('dare');
      man.next = 60;
      return;
    }
    this.since += dt;
    if (this.state === 'level') {
      if (!quiet && this.since > 2) { this.back(20); return; }
      if (this.since > 14 || (man.error < 9 && this.since > 2.6)) { this.state = 'dips'; this.since = 0; man.dips = 1.7; }
    } else if (this.state === 'dips') {
      if (this.since < 1.1) return;
      this.state = 'asks';
      this.since = 0;
      man.sit('asks');
      this.say(this.kind === 'race' ? `Race him to ${this.goal.name}` : 'Catch him if you can', { key: 'Y', priority: 4, ttlMs: DARE.asks * 1000 });
    } else if (this.state === 'asks') {
      if (pressed) this.begin(s);
      else if (this.since > DARE.asks) this.back(DARE.every);
    }
  }
  back(wait) { this.state = 'idle'; this.next = wait; this.man.sit('beside'); this.man.next = 12; this.told = ''; }
  /** A race where the heart of the place lies ahead and far enough, else a chase; and never the same twice while there are two. */
  pick(s) {
    const g = this.goals(s);
    const far = g ? Math.hypot(g.x - s.pos.x, g.z - s.pos.z) / s.k : 0;
    const ahead = g ? Math.abs(wrap(Math.atan2(g.x - s.pos.x, -(g.z - s.pos.z)) - s.track)) < 1.9 : false;
    const race = g && ahead && far > DARE.race[0] && far < DARE.race[1];
    this.kind = race && this.last !== 'race' ? 'race' : 'chase';
    this.goal = g;
  }
  begin(s, kind = this.kind) {
    const { man } = this;
    this.kind = this.last = kind;
    this.state = kind;
    this.clock = this.since = 0;
    this.lead = 0;
    this.pace = s.tas;
    this.togo = this.goal ? Math.hypot(this.goal.x - s.pos.x, this.goal.z - s.pos.z) / s.k : 0;
    man.rolls = 0;
    man.phase = 'hold';
    man.F = man.core.F = this.plain;
    man.held = 0;
    if (kind === 'race') {
      this.from = { x: man.pos.x, z: man.pos.z };
      this.far = Math.hypot(this.goal.x - s.pos.x, this.goal.z - s.pos.z) / s.k;
      this.bow = (man.rnd() < 0.5 ? -1 : 1) * clamp(0.05 * this.far, 160, 520) * (0.6 + 0.4 * man.rnd());
      this.slip = 0;
      man.lead = this.race;
      this.say(`${this.goal.name}, ${(this.far / 1000).toFixed(0)} km. Go`, { priority: 4, ttlMs: 2600 });
    } else {
      this.on_ = this.streak = this.longest = this.out = 0;
      this.turnTo = s.track + man.side * 0.16;
      this.level = LEVELS[1];
      this.decide = SHOWS;
      this.ask = 0;
      man.lead = this.run;
      this.say('Stay behind him', { priority: 4, ttlMs: 2600 });
    }
    this.on('begin', kind);
  }

  /** Speed and height for the way he has chosen: goal.v, and no place at all. */
  fly(w, s, heading, speed, y, most) {
    const { goal, core } = w;
    const climb = clamp((y - w.pos.y) * 0.55, -0.32 * speed, 0.3 * speed);
    const flat = Math.sqrt(Math.max(1, speed * speed - climb * climb));
    goal.v.x = Math.sin(heading) * flat;
    goal.v.y = climb;
    goal.v.z = -Math.cos(heading) * flat;
    // A turn is flown round, not cut: only so much of it is wished for at a time.
    const now = Math.atan2(core.vel.x, -core.vel.z);
    const turn = wrap(heading - now);
    if (Math.abs(turn) > 0.7) { const h = now + Math.sign(turn) * 0.7; goal.v.x = Math.sin(h) * flat; goal.v.z = -Math.cos(h) * flat; }
    goal.a.x = goal.a.y = goal.a.z = 0;
    goal.p.x = w.rel.x; goal.p.y = w.rel.y; goal.p.z = w.rel.z;
    w.most = most;
    w.error = 0;
  }
  /** The highest thing on his way within the next seconds. */
  top(w, sec = 4) { let y = -Infinity; for (let i = 0; i < w.look.h.length; i += 2) if (i / 2 < sec) y = Math.max(y, w.look.h[i]); return y; }

  races(w, dt, s) {
    const { goal: g } = this;
    this.clock += dt;
    const k = s.k;
    const his = Math.hypot(g.x - w.pos.x, g.z - w.pos.z) / k;
    const ours = Math.hypot(g.x - s.pos.x, g.z - s.pos.z) / k;
    const lead = ours - his;
    // His own way: a bow to one side that is gone at the end, where the two come together.
    const u = clamp(1 - his / this.far, 0, 1);
    const dx = (g.x - this.from.x) / k;
    const dz = (g.z - this.from.z) / k;
    const L = Math.max(1, Math.hypot(dx, dz));
    const V = w.core.speed;
    const v = clamp(u + (4.2 * V) / L, 0, 1);
    const off = this.bow * Math.sin(Math.PI * smooth(0, 1, v)) + (1 - v) * 0;
    const end = v >= 1 ? g.by * Math.sign(this.bow) : g.by * Math.sign(this.bow) * smooth(0.75, 1, v);
    const ax = this.from.x + (dx * v - (dz / L) * (off + end)) * k;
    const az = this.from.z + (dz * v + (dx / L) * (off + end)) * k;
    const heading = Math.atan2(ax - w.pos.x, -(az - w.pos.z));
    // Far ahead he looks back, lifts his foot, turns a little wide; behind he does what the aircraft can.
    this.slip = lag(this.slip, smooth(120, 650, lead), 0.5, dt);
    const top = this.top(w);
    const cruise = Math.max(top + 45, s.pos.y * 0 + g.y * smooth(0.6, 1, u) + (1 - smooth(0.6, 1, u)) * (top + 70));
    const speed = this.slip > 0.35 ? Math.max(1.05 * w.F.ias.cruise, s.tas * (1 - 0.1 * this.slip)) : 900;
    this.fly(w, s, heading + 0.05 * this.slip * Math.sin(this.clock * 0.7), speed, Number.isFinite(cruise) ? cruise : g.y, 0.5);
    this.lead = lead;
    this.pace = s.tas;
    this.togo = ours;
    const at = g.by + 230;
    const first = his < at ? 'his' : ours < at ? 'ours' : null;
    if (first && !this.first) { this.first = first; this.firstAt = this.clock; this.gap = Math.abs(lead) / Math.max(60, first === 'his' ? s.tas : V); this.end(first === 'ours' ? 'won' : 'lost', s); }
    else if (this.clock > 25 && Math.abs(wrap(Math.atan2(g.x - s.pos.x, -(g.z - s.pos.z)) - s.track)) > 2 && ours > 3000) { this.out = (this.out ?? 0) + dt; if (this.out > 10) this.end(null, s); } else this.out = 0;
    return true;
  }

  runs(w, dt, s) {
    this.clock += dt;
    this.decide -= dt;
    // How we stand to him: behind, near, and the nose on him.
    const { rel } = w;
    const d = Math.max(1, w.dist);
    const V = Math.max(1, Math.hypot(s.vel.x, s.vel.y, s.vel.z));
    const on = (rel.x * s.vel.x + rel.y * s.vel.y + rel.z * s.vel.z) / d / V;
    const cone = Math.acos(clamp(on, -1, 1));
    const good = d > RUN.near * 0.5 && d < RUN.far && cone < RUN.cone + 14 / d;
    this.cone = cone;
    if (good) { this.on_ += dt; this.streak += dt; this.out = 0; this.longest = Math.max(this.longest, this.streak); } else { this.streak = 0; if (this.clock > 5) this.out += dt; }
    // One question a frame: where is it free, and low.
    if (!w.odd) this.question(w, s);
    if (this.decide <= 0) {
      let best = 0;
      for (let i = 1; i < TURNS.length; i++) if (this.score[i] < this.score[best]) best = i;
      const h = Math.atan2(w.core.vel.x, -w.core.vel.z);
      this.turnTo = h + TURNS[best];
      this.took = best;
      // He runs harder from whoever sticks to him.
      this.hard = lag(this.hard ?? 0.3, clamp(0.25 + this.streak / 14, 0.25, 1), 1, 1);
      this.decide = (1.1 + 1.5 * w.rnd()) * (1.35 - 0.5 * this.hard);
    }
    const top = this.top(w, 3);
    // First he shows himself: past us with the burner and up, where nothing but sky is behind him. Then he rolls over and is gone.
    if (this.clock < SHOWS) { this.fly(w, s, this.turnTo, V + 75, Math.max(top + 20, s.pos.y + 14 + 13 * this.clock), 0.4); return true; }
    const speed = clamp(V + (RUN.ahead - d) * 0.2, 1.02 * w.F.ias.cruise * (d > 420 ? 0.8 : 1), 0.86 * w.F.ne);
    this.fly(w, s, this.turnTo, speed, Math.max(top + 8, Number.isFinite(this.ground) ? this.ground + this.level : top + 40), 0.24 + 0.3 * (this.hard ?? 0.3));
    const whole = Math.floor(this.on_);
    if (this.clock > RUN.sec || this.out > RUN.lost || d > 2400) this.end(whole > 2 ? 'chased' : 'gone', s);
    return true;
  }
  question(w, s) {
    const { a, b, c } = this;
    // A way is asked in two pieces, the near one first.
    const far = this.ask % 2;
    const i = (this.ask++ >> 1) % TURNS.length;
    const v = w.core.vel;
    const V = Math.max(60, w.core.speed);
    // Round the bend he can really fly, in two pieces.
    const h = Math.atan2(v.x, -v.z);
    const bends = (0.45 * w.F.nmax * 9.8) / V; // rad/s
    const way = (from, to, sec, at) => {
      const turned = Math.sign(TURNS[i]) * Math.min(Math.abs(TURNS[i]), bends * at);
      to.x = from.x + Math.sin(h + turned) * V * sec * s.k;
      to.z = from.z - Math.cos(h + turned) * V * sec * s.k;
    };
    way(w.pos, a, 0.5, 0.1);
    way(a, b, 1.5, 1.2);
    way(b, c, 1.9, 2.9);
    const here = w.world.ground(b.x, b.z);
    const there = w.world.ground(c.x, c.z);
    if (here == null || there == null) { this.score[i] = 1e6; return; }
    const low = Math.max(here, there);
    if (i === 0) this.ground = Math.max(low, w.world.ground(w.pos.x, w.pos.z) ?? low);
    // The lowest level at which the way is free.
    let level = LEVELS.length - 1;
    a.y = b.y = c.y = low + LEVELS[0];
    if (!far) { this.nearRoof = w.world.roof(a, b, 34); return; }
    const roof = Math.max(this.nearRoof ?? -Infinity, w.world.roof(b, c, 34));
    if (!(roof > a.y - 1e3) || roof < a.y) level = 0;
    else for (let n = 1; n < LEVELS.length; n++) if (roof < low + LEVELS[n] - 12) { level = n; break; }
    this.levels[i] = level;
    // While he still turns he keeps over whatever stands on either way.
    const turning = Math.abs(wrap(this.turnTo - Math.atan2(v.x, -v.z))) > 0.25;
    if (i === 0) this.level = LEVELS[turning ? Math.max(level, this.levels[this.took], 1) : level];
    // A street beats a roof, a valley beats a ridge; always straight on is no chase.
    this.score[i] = 26 * level + 0.35 * (low - (this.ground ?? low)) + (i === 0 ? 24 : 0) + 9 * Math.abs(TURNS[i]) + 34 * w.rnd();
  }

  /** how: 'won' 'lost' 'chased' 'gone' or null, when something else came between. */
  end(how, s) {
    const { man } = this;
    const { kind } = this;
    man.lead = null;
    man.most = null;
    man.F = man.core.F = this.rich;
    man.phase = 'settle';
    man.since = 0;
    man.sit('beside');
    this.state = 'idle';
    this.next = DARE.every;
    this.told = '';
    this.first = null;
    if (!how) { this.tell(null); this.on('end', kind, null); return; }
    let text;
    if (kind === 'race') {
      const by = `${this.gap < 0.95 ? this.gap.toFixed(1) : Math.round(this.gap)} s`;
      const key = `race/${this.goal.name}`;
      const time = this.clock;
      const before = this.best.get(key);
      if (how === 'won' && !(before <= time)) this.best.set(key, time);
      text = how === 'won' ? `First at ${this.goal.name}, ${by} before him` : `He was first, by ${by}`;
      man.rocks = how === 'won' ? 3 : 0;
    } else {
      const n = Math.floor(this.on_);
      const before = this.best.get('chase') ?? 0;
      if (n > before) this.best.set('chase', n);
      text = how === 'gone' ? 'He is gone' : `${plural(n)} behind him${before ? (n > before ? `, ${n - Math.floor(before)} more than before` : `, best ${Math.floor(before)}`) : ''}`;
    }
    this.result = { kind, how, text, on: this.on_, time: this.clock, gap: this.gap };
    this.say(text, { priority: 5, ttlMs: kind === 'race' ? 10500 : 6500 }); // a race is told once its film is over
    this.on('end', kind, how, s);
  }
}
