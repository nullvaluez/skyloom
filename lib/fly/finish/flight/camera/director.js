import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { cameraModelSize } from '../../../camera-framing.js';
import { CANVAS } from '../../../fly-constants.js';
import { readReducedMotion } from '../../../immersive.js';
import { hasPilotSeat } from '../../../pilot-seat.js';
import { LANDMARKS } from '../../../poi/landmarks.js';
import { mercatorWorldXZ } from '../../../traffic-engine.js';
import { getTrueScaleK } from '../../../true-scale.js';
import { clamp, smooth } from '../core.js';
import { flightSettings } from '../settings.js';
import { createFlightState } from '../state.js';
import { Backdrop } from './backdrop.js';
import { CHASE } from './chase-rig.js';
import { outlineOf } from './outline.js';
import { frameBoth } from './both.js';
import { Shake, wander } from './shake.js';
import { HAND_PICKED, SHIP_SHOTS, SHOTS, behind, clear, inCloud, judge, keepHorizon, leadOf, lensOf, readStretch, sizeOf, stand } from './shots.js';
import { Spring } from './spring.js';
import { setNear, toScene } from './true-frame.js';

/**
 * Films the flight. V picks one of the shots, C hands the camera over, and in a replay the whole film is planned
 * before it starts, because there the flight is known. Rules: a shot lasts its few seconds and ends on something that
 * happens; the next one looks from at least 30 degrees elsewhere or is 1.6 times nearer or farther; the aircraft
 * keeps its direction across the screen; it is never hidden and the camera never buried (shots.js clear).
 */
const DEG = Math.PI / 180;
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const ORIGIN = new Vector3();
const TAIL = 2.6; // s: a replay ends behind the aircraft, where the pilot takes over
const SHORT = 2.6; // s: less than this before the slow pass is no shot of its own
const QUESTIONS = 4; // to the ground, a frame, while planning in live flight
const TAKE_OVER = 0.4; // s of real stick that bring the chase camera back
const IDLE = 25; // s without a hand on anything before idle flights are filmed
/** What a film chooses from by itself. */
const FREELY = Object.keys(SHOTS).filter((id) => !SHOTS[id].asked);
const EMPTY = 0.27; // a picture with less than this behind the aircraft is not taken (backdrop.js)
const SHIP = 1200; // m from an aircraft carrier within which her own cameras are asked too
/** Behind the aircraft: the chase camera, where every film begins and ends. */
const BEHIND = { id: 'chase', name: 'Chase', hold: 'chase', sec: [3, 6] };

const out = { off: new Vector3(), fwd: new Vector3() };
const old = { off: new Vector3(), fwd: new Vector3() };
const v = new Vector3();
const u = new Vector3();
const m4 = new Matrix4();
const dq = new Quaternion();
const q = new Quaternion();
const beside = new Vector3();
const wish = { x: 0, y: 0, wide: 1 };

export class Director {
  constructor({ runtime, flight, chase, state, around, recording }) {
    Object.assign(this, { runtime, flight, chase, s: state, around, recording });
    this.mode = 'off'; // 'off', 'shot' (the player's pick), 'film', 'replay'
    this.own = null; // the shot the player keeps, in 'shot' and 'replay'
    this.cur = this.job = this.next = null;
    this.first = null; // the shot somebody asked a film to begin with
    this.queue = []; // the film of a replay
    this.shown = []; // the last shots of a live one
    this.cut = false; // true in the frame of a cut
    this.probe = createFlightState();
    this.sway = [new Spring(0, 2.6), new Spring(0, 2.6), new Spring(0, 2.6)];
    this.flex = new Spring(0, 13);
    this.two = { x: new Spring(0, 2.4), y: new Spring(0, 2.4), wide: new Spring(1, 2.4), fresh: true }; // how far the picture has moved toward who flies beside us (both.js)
    this.shake = new Shake();
    this.backdrop = new Backdrop(around);
    this.clock = this.hidden = this.hands = this.idle = this.nudged = this.yaw = this.pitch = 0;
    this.tuck = this.tuckTo = 1;
    this.leaveSeat = null; // what to do in the frame the next shot starts
    this.leftSeat = false; // the coming change of seat is the director's own
    let seed = 11;
    /** What the shots plan with (shots.js). */
    this.w = {
      t: 0, n: 0, k: 1, pace: 1, wideTan: 1, low: 0, dark: 0, sun: new Vector3(0, 1, 0), landmarks: [], around, cloudAt: null, base: Infinity, fog: false, aspect: 1.78, outline: null, size: null, tail: null, pass: null,
      at: (t) => this.moment(t),
      mateAt: (t, m) => this.mateAt(t, m),
      get mateHalf() { return runtime.wing?.half ?? 7; },
      shipAt: (t) => this.shipAt(t),
      aboard: (at, t, into) => this.aboard(at, t, into),
      freeLine: (a, b, t) => this.freeLine(a, b, t),
      random: () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    };
  }
  get id() { return this.cur?.shot.id ?? null; }

  // ---- what the player asks ----
  /** V: from the chase camera into the seat, on through the hand-picked shots, and home. store: the game's, for the seat. */
  step(store) {
    if (this.mode !== 'shot' && !store.f35PilotSeat && hasPilotSeat(store)) {
      this.stop();
      store.selectF35View(true);
      return;
    }
    const id = HAND_PICKED[(this.mode === 'shot' ? HAND_PICKED.indexOf(this.own) : -1) + 1];
    if (!id) return this.stop();
    if (store.f35PilotSeat) this.leaveSeat = () => store.selectF35View(false); // once the shot is there
    this.mode = 'shot';
    this.own = id;
    this.plan(0.05);
  }
  /** C: the director takes the camera, or gives it back. */
  toggle() {
    if (this.mode === 'film') return this.stop();
    this.mode = 'film';
    this.until = Infinity;
    this.own = null;
    this.shown = this.cur ? [this.cur] : [];
    this.nudged = this.hands = 0;
    this.plan(0.25);
  }
  /** Film the next seconds and give the picture back. first: a shot of the caller's own to begin with, if nothing hides it. A hand on the stick ends it early, and so does show(0). */
  show(sec, first = null) {
    if (this.mode === 'replay') return;
    if (!sec) return void (this.mode === 'film' && this.stop());
    this.first = first;
    if (this.mode === 'off') this.toggle();
    this.until = this.s.t + sec;
  }
  /** Look for the next shot, for a cut in `sec`. The picture stays as it is until one is found. */
  plan(sec) {
    this.next = null;
    this.hidden = 0;
    this.job = this.best(this.s.t + sec, this.shown);
  }
  /** Back to the player's own camera. */
  stop() {
    if (this.mode === 'off') return;
    this.mode = 'off';
    this.job = this.next = this.own = this.leaveSeat = null;
    if (!this.cur) return;
    this.cur = null;
    this.cut = true;
    this.chase.snap();
    setNear(this.runtime.camera, CANVAS.near);
  }
  /** The aircraft is somewhere else: nothing planned holds. */
  moved() {
    if (this.mode === 'off') return;
    this.cur = null;
    this.plan(0.6);
  }

  // ---- a replay ----
  compose(t0, t1) {
    this.mode = 'replay';
    this.own = this.cur = this.next = null;
    this.piece = null;
    this.span = [t0, t1];
    this.queue = [{ shot: BEHIND, from: t0, sec: Infinity }];
    this.job = this.edit(t0, t1);
  }
  /** A film of pieces of the flight, one shot each (reel.js). `piece` is the one on the screen. */
  join(parts) {
    this.mode = 'replay';
    this.own = this.cur = this.next = null;
    this.piece = 0;
    this.queue = parts.map((p) => ({ shot: BEHIND, from: p.at, sec: p.span }));
    this.job = this.fill(parts);
  }
  * fill(parts) {
    const queue = [];
    for (const { at, span: sec, ids, pass, curve } of parts) {
      const p = yield* this.best(at, queue, { ids, pass, sec, joined: true });
      queue.push({ ...(p ?? { shot: BEHIND }), from: at, sec, hero: !!curve });
    }
    return queue;
  }
  /** Plan for up to `ms`. True when the film is ready. */
  prepare(ms) {
    const until = performance.now() + ms;
    while (this.job && performance.now() < until) this.advance();
    return !this.job;
  }
  /** One of SHOTS for the whole replay, or null: the director's film. */
  setShot(id) {
    if (this.mode !== 'replay' || this.piece != null) return;
    this.own = SHOTS[id] ? id : null;
    this.job = this.edit(...this.span);
  }
  nextShot() {
    const all = [null, 'flyby', ...HAND_PICKED, 'nose', 'ship', 'high', ...(this.nearShip(this.s.t) ? SHIP_SHOTS : [])];
    this.setShot(all[(all.indexOf(this.own) + 1) % all.length]);
  }
  /** The rate of time: the pass everybody waits for is seen slowly. */
  tempo(t) {
    const p = this.cur;
    return p?.hero ? 1 - 0.68 * Math.exp(-(((t - p.pass + 0.06) / 0.4) ** 2)) : 1;
  }
  /** The replay is closed. seamless: its last shot stood behind the aircraft and just goes on. */
  home(seamless) {
    if (seamless && this.cur?.shot === BEHIND) this.mode = 'off';
    else this.stop();
    this.cur = this.job = this.next = this.own = null;
  }

  // ---- planning ----
  look() {
    const { w, s, flight, runtime } = this;
    const { F } = flight.dynamics;
    w.k = s.k;
    w.pace = this.mode === 'replay' ? 1 : 1.5;
    w.aspect = runtime.camera?.aspect ?? 1.78;
    w.wideTan = MathUtils.lerp(1, CHASE.wideTan, smooth(1.78, 3.4, w.aspect));
    w.outline = outlineOf(flight.cfg.aircraftId);
    w.size = cameraModelSize(flight) ?? { width: F.b, height: flight.cfg.lengthM * 0.25, length: flight.cfg.lengthM };
    w.tail = flight.aircraftVisual?.lights?.tail ?? [0, 0.6 * w.size.height, 0.45 * w.size.length];
    const light = runtime.sky?.light;
    w.cloudAt = runtime.sky?.cloudAt;
    w.base = runtime.sky?.cloudBaseM ?? Infinity;
    if (light) w.sun.fromArray(light.sunDir[1] > -0.12 ? light.sunDir : light.moonDir);
    w.dark = light ? smooth(-0.03, -0.14, light.sunDir[1]) : 0;
    w.low = smooth(0.3, 0.12, w.sun.y) * smooth(-0.08, 0, w.sun.y);
    if (!this.listed || Math.hypot(s.pos.x - this.listed.x, s.pos.z - this.listed.z) > 3000 * s.k) {
      this.listed = { x: s.pos.x, z: s.pos.z };
      w.landmarks = LANDMARKS.filter(([, , , kind, height]) => kind == null || height > 60).map(([, lat, lon]) => mercatorWorldXZ(lon, lat))
        .filter((l) => Math.hypot(l.x - s.pos.x, l.z - s.pos.z) < 14000 * s.k);
    }
  }
  /** The aircraft at the time t: from the recording, or the present turn carried on. */
  moment(t) {
    const { probe: m, s } = this;
    if (this.mode === 'replay') {
      this.recording.read(t, m);
      return m;
    }
    const ahead = t - s.t;
    const rate = s.pathRate.length();
    const angle = clamp(rate * ahead, -1, 1); // nobody holds a hard turn for long
    for (const key of ['n', 'agl', 'near', 'tas', 'reheat', 'k']) m[key] = s[key];
    m.pathRate.copy(s.pathRate);
    m.q.copy(s.q);
    m.vel.copy(s.vel);
    v.copy(s.vel);
    if (rate > 1e-4) {
      u.copy(s.pathRate).divideScalar(rate);
      m.vel.applyAxisAngle(u, angle);
      m.q.premultiply(dq.setFromAxisAngle(u, angle));
      v.applyAxisAngle(u, angle / 2);
    }
    m.pos.set(s.pos.x + v.x * ahead * s.k, s.pos.y + v.y * ahead, s.pos.z + v.z * ahead * s.k);
    return m;
  }
  /** Who flies beside us at the time t, true metres from us, or null (FINISH_WING). m: we ourselves at that time. */
  mateAt(t, m) { return this.runtime.wing?.placeAt?.(t, m, this.mode === 'replay', beside) ?? null; }
  /** Turns the view in q toward him and returns the lens that has both. dt: null for a plan, which has no past. */
  both(t, m, off, fov, aspect, dt) {
    const tan = Math.tan((fov * DEG) / 2);
    const { two, w } = this;
    frameBoth(q, off, this.mateAt(t, m), sizeOf(w.size) / 2, w.mateHalf, tan, aspect, wish);
    if (dt != null) {
      for (const key of ['x', 'y', 'wide']) {
        if (two.fresh) Object.assign(two[key], { x: wish[key], v: 0 });
        else two[key].step(wish[key], dt);
        wish[key] = two[key].x;
      }
      two.fresh = false;
    }
    const { x, y, wide } = wish;
    if (Math.abs(x) + Math.abs(y) + wide - 1 < 1e-5) return fov;
    q.multiply(dq.setFromAxisAngle(Y, -Math.atan(x * tan))).multiply(dq.setFromAxisAngle(X, Math.atan(y * tan)));
    return (2 * Math.atan(tan * wide)) / DEG;
  }
  /** The ship at sea as it lies at the time t, or null. One object, moved about: the one that is drawn stays where it is, at the moment on the screen. */
  shipAt(t) {
    const { deck } = this.runtime;
    if (!deck) return null;
    if (this.twin?.of !== deck) this.twin = Object.assign(deck.twin(), { of: deck });
    Object.assign(this.twin.home, deck.home);
    this.twin.speed = deck.speed;
    this.twin.update(deck.t + t - this.s.t);
    return this.twin;
  }
  nearShip(t) {
    const ship = this.shipAt(t);
    const { pos } = this.moment(t);
    return !!ship && Math.hypot(ship.pos.x - pos.x, ship.pos.z - pos.z) < SHIP * ship.k;
  }
  /** The scene position a place on the ship (deck axes) has at the time t. */
  aboard(at, t, into) {
    const { pos, q: lies, k } = this.shipAt(t);
    v.copy(at).applyQuaternion(lies);
    return into.set(pos.x + v.x * k, pos.y + v.y, pos.z + v.z * k);
  }
  /** Whether something stands between two places at the time t (surroundings.js). The ship is asked where it will be. */
  freeLine(a, b, t) {
    const { around, runtime: { deck } } = this;
    if (!deck || Math.hypot(a.x - deck.pos.x, a.z - deck.pos.z) > 2 * SHIP * deck.k) return around.freeLine(a, b);
    const now = deck.t;
    deck.update(this.shipAt(t).t);
    const free = around.freeLine(a, b);
    deck.update(now);
    return free;
  }
  /** One step of the planning: up to the next question to the ground. */
  advance() {
    const { done, value } = this.job.next();
    if (!done) return;
    this.job = null;
    if (this.mode === 'replay') this.queue = value;
    else this.next = value;
  }

  /** The best shot for a cut at `from`, after the shots in `before`. A generator: see clear(). */
  * best(from, before, { ids = this.own ? [this.own] : FREELY, pass = null, sec = null, joined = false } = {}) {
    const { w } = this;
    this.look();
    const atSea = this.nearShip(from + 1);
    ids = atSea && ids === FREELY ? [...FREELY, ...SHIP_SHOTS] : ids.filter((id) => atSea || !SHIP_SHOTS.includes(id));
    w.sec = sec;
    const stretch = readStretch(w, from, from + (sec ?? 5));
    const { pos } = w.at(from + 2);
    w.fog = !!w.cloudAt && w.cloudAt(pos.x, pos.y, pos.z) > 0.25; // the aircraft itself is in a cloud: there is no picture behind it to look for
    const round = yield* this.backdrop.survey(pos, w.k, this.runtime.sky);
    const last = joined ? null : before.at(-1); // pieces from different moments have no direction in common
    const film = !this.own;
    const found = [];
    const first = film && this.mode === 'film' ? this.first : null;
    this.first = null;
    for (const shot of [...(first ? [first] : []), ...ids.map((id) => SHOTS[id])]) {
      const tries = shot.hold === 'mount' ? 1 : pass || !film ? 8 : 4;
      for (let i = 0; i < tries; i++) {
        w.t = from;
        w.pass = pass;
        w.n = i;
        const p = shot.plan(w);
        yield;
        if (!p) continue;
        p.shot = shot;
        p.from = from;
        if (sec) p.sec = sec;
        p.sec ??= film || this.mode === 'replay' ? w.pace * MathUtils.lerp(shot.sec[0], shot.sec[1], w.random()) : shot.hold === 'stand' ? w.pace * shot.sec[1] : Infinity;
        if (film && last && !this.differs(last, p)) continue;
        const seen = judge(w, p);
        if (!seen) continue;
        const back = shot.hold === 'mount' ? 0.5 : behind(w, p, round);
        const plain = !p.pass && !w.fog && !shot.sure;
        if (film && plain && back < (shot.needs ?? EMPTY)) continue;
        p.score = shot.fit(stretch) + seen + 1.4 * (back - 0.5) - 1.5 * inCloud(w, p) + 0.25 * w.random() - (plain && back < EMPTY ? 9 : 0); // the player's own pick is shown all the same
        // Not the same shot again soon; a film opens wide.
        before.slice(joined ? 0 : -4).reverse().forEach((o, age) => { if (o.shot === shot) p.score -= [9, 1.5, 0.9, 0.5][age] ?? 0 + (joined ? 1 : 0); });
        if (!before.length) p.score += shot.hold === 'mount' ? -0.5 : 0.3;
        else if (last && this.crossing(last, from) * this.crossing(p, from) < 0) p.score -= 0.4;
        found.push(p);
      }
    }
    for (const p of found.sort((a, b) => b.score - a.score)) if (yield* clear(w, p)) return p;
    if (!film) return null;
    w.t = from;
    return { ...SHOTS.wing.plan(w), shot: SHOTS.wing, from, sec: 4 }; // always there, never hidden
  }
  /** Which way the aircraft crosses the picture: 1 right, -1 left, 0 toward or away from the camera. */
  crossing(p, t) {
    if (p.shot === BEHIND) return 0;
    const m = this.moment(t);
    stand(p, m, t - p.from, this.w.k, out);
    const x = u.crossVectors(out.fwd, Y).normalize().dot(m.vel) / Math.max(1, m.vel.length());
    return Math.abs(x) < 0.35 ? 0 : Math.sign(x);
  }
  /** Another place, or another size: a cut between two shots that are nearly the same looks like a mistake. */
  differs(last, p) {
    if (last.shot === BEHIND) return true;
    const m = this.moment(p.from);
    const { k, size, wideTan } = this.w;
    stand(last, m, p.from - last.from, k, old);
    stand(p, m, 0, k, out);
    const share = (o, far) => sizeOf(size) / (far * Math.tan((lensOf(o, far, size, wideTan) * DEG) / 2));
    const ratio = share(last, old.off.length()) / share(p, out.off.length());
    return old.fwd.dot(out.fwd) < Math.cos(30 * DEG) || ratio > 1.6 || ratio < 1 / 1.6;
  }

  /** The whole film of a replay: shots end on what happens, and the lowest, fastest moment gets its fly-by. */
  * edit(t0, t1) {
    const end = t1 - TAIL;
    this.look();
    const { beats, peak } = this.read(t0, end);
    const queue = [];
    const add = (p, to) => {
      queue.push({ ...p, sec: to - p.from });
      return to;
    };
    let from = t0;
    let hero = this.own ? null : peak; // { t, lead, ids }
    while (end - from > 2) {
      const free = hero ? hero.t - hero.lead - from : Infinity; // s until the picture of the pass begins
      if (free < SHORT) {
        if (free > 1) {
          from = add({ shot: BEHIND, from }, from + free);
          continue;
        }
        const p = yield* this.best(from, queue, { ids: hero.ids, pass: hero.t });
        hero = null;
        if (p?.pass) {
          from = add({ ...p, hero: true }, Math.min(end, from + p.sec));
          continue;
        }
      }
      // Another fly-by just before it would take the surprise away.
      const p = yield* this.best(from, queue, { ids: free < 9 ? FREELY.filter((id) => id !== 'flyby') : undefined });
      if (!p) {
        from = add({ shot: BEHIND, from }, Math.min(end, from + 3));
        continue;
      }
      const [lo, hi] = p.shot.sec;
      let to = from + clamp(p.sec, lo, 9);
      if (!p.pass) {
        const beat = beats.filter((b) => b - from > 0.8 * lo && b - from < 1.2 * hi).sort((a, b) => Math.abs(a - to) - Math.abs(b - to))[0];
        if (free < Math.max(1.25 * hi, lo + SHORT)) to = from + free;
        else to = Math.min(beat ? beat - 0.2 : to, from + free - SHORT); // the cut comes just before what it shows
        if (end - to < 2) to = end;
      }
      from = add(p, Math.min(to, end));
    }
    queue.push({ shot: BEHIND, from, sec: Infinity });
    return queue;
  }
  /** What happens in a recording: the moments a cut can land on, and the one worth slowing down for. */
  read(t0, end) {
    const { recording, probe: m } = this;
    const beats = recording.marks.filter((e) => ['burner-on', 'high-g', 'sonic-up', 'touchdown', 'trap', 'shot', 'ring'].includes(e.type)).map((e) => e.t);
    const trap = recording.marks.findLast((e) => e.type === 'trap' && e.t > t0 + 2 && e.t < end - 1);
    if (trap) return { beats, peak: { t: trap.t, lead: Math.min(trap.t - t0, 2.6), ids: ['wire', 'island'] } };
    let peak = null;
    let most = 1.15; // below this nothing is worth a slow pass
    let side = 0;
    let load = 1;
    for (let t = t0; t < end; t += 0.2) {
      recording.read(t, m);
      const bend = Math.abs(m.pathRate.y) > 0.12 ? -Math.sign(m.pathRate.y) : 0;
      if (bend && side && bend !== side) beats.push(t);
      side = bend || side;
      if (load < 4 && m.n >= 4) beats.push(t);
      load = m.n;
      const ship = this.shipAt(t);
      const buzz = ship ? smooth(260, 60, Math.hypot(ship.pos.x - m.pos.x, ship.pos.z - m.pos.z) / ship.k) : 0;
      const drama = 1.3 * smooth(420, 40, m.agl) + 0.6 * smooth(140, 300, m.tas) + 0.5 * m.reheat + 0.4 * smooth(2, 6, m.n) + 0.8 * buzz;
      if (t > t0 + 2 && t < end - 1 && drama > most) {
        most = drama;
        peak = { t, lead: Math.min(t - t0, leadOf(this.w.size, m.tas)), ids: ['flyby'] };
      }
    }
    return { beats, peak };
  }

  // ---- every frame of a live flight ----
  /** Watch the shot, plan the next one, cut. cmd: the frame's stick, input: its controller. */
  frame(dt, cmd, input) {
    const { s } = this;
    const real = Math.max(Math.abs(cmd?.turn || 0), Math.abs(cmd?.pitch || 0), Math.abs(cmd?.roll || 0));
    this.idle = real > 0.05 || input.keys.size || input.freeLook.active ? 0 : this.idle + dt;
    if (this.mode === 'off') {
      if (flightSettings().filmIdle && this.idle > IDLE && s.mode === 'free') this.toggle();
      return;
    }
    if (this.mode === 'film') {
      if (s.t > this.until) return this.stop();
      this.hands = real > 0.3 ? this.hands + dt : Math.max(0, this.hands - dt);
      if (this.hands > TAKE_OVER) return this.stop();
    }
    for (let i = 0; i < QUESTIONS && this.job; i++) this.advance();
    const { cur, next } = this;
    if (next) {
      if (s.t > next.from + 0.5 && next.shot.hold === 'stand') this.plan(0.3); // the aircraft is no longer where the plan had it
      else if (s.t >= next.from) this.start(next);
      return;
    }
    if (this.job) return;
    if (!cur) return this.plan(0.3);
    const spent = s.t - cur.from;
    const beat = this.mode === 'film' && spent > 3 && !cur.pass && s.events.some((e) => ['burner-on', 'high-g', 'cloud-out', 'ring'].includes(e.type));
    if (this.hidden > 0.25 && this.mode === 'film') this.start({ ...SHOTS.wing.plan(this.w), shot: SHOTS.wing, from: s.t, sec: 3.5 });
    else if (cur.sec - spent < 0.6 || beat || this.hidden > 0.25) this.plan(clamp(cur.sec - spent, 0.3, 0.6));
  }
  /** While the director films, a nudge of the mouse is not a hand on the stick. */
  steady(cmd, input) {
    if (this.mode !== 'film' || !input.mouseActive) return;
    const { x, y } = input.mouse;
    if (this.mouse) this.nudged += Math.hypot(x - this.mouse.x, y - this.mouse.y);
    this.mouse = { x, y };
    if (this.nudged > 0.3) return;
    input.mouseActive = false;
    cmd.turn = cmd.pitch = 0;
  }

  // ---- the picture ----
  start(p) {
    this.cur = p;
    if (this.mode !== 'replay') this.shown = [...this.shown.slice(-3), p];
    this.next = null;
    this.cut = true;
    this.hidden = this.yaw = this.pitch = 0;
    this.tuck = this.tuckTo = 1;
    for (const x of [...this.sway, this.flex]) x.x = x.v = 0;
    this.two.fresh = true;
    this.shake.kick = this.shake.felt = 0;
    p.passed = false;
    if (p.shot === BEHIND) this.chase.snap();
    this.leaveSeat?.();
    this.leftSeat = !!this.leaveSeat;
    this.leaveSeat = null;
  }

  /** ctx: { view, k, freeLook, ground } as the chase camera wants them. dt: real seconds, also while the recording runs slowly. */
  update(dt, camera, { view, k, freeLook, ground }) {
    const { s, w } = this;
    if (this.mode === 'replay') {
      const p = this.queue[this.piece ?? Math.max(0, this.queue.findLastIndex((o) => o.from <= s.t + 1e-6))];
      if (p !== this.cur) this.start(p);
    }
    const p = this.cur;
    const { hold } = p.shot;
    if (hold !== 'chase') setNear(camera, hold === 'mount' ? 0.7 : CANVAS.near);
    else {
      this.chase.update(dt, view, camera, freeLook, k, ground);
      return;
    }
    if (!w.size) this.look();
    this.clock += dt;
    const t = s.t - p.from;
    const { off } = stand(p, s, t, k, out);
    let fov = lensOf(p, off.length(), w.size, w.wideTan);
    if (hold === 'mount') {
      if (p.flex) off.addScaledVector(v.set(0, 1, 0).applyQuaternion(s.q), p.flex * this.flex.step(0.0022 * w.size.width * (s.n - 1), dt));
      this.lookRound(dt, freeLook);
      q.multiplyQuaternions(s.q, p.turn).multiply(dq.setFromAxisAngle(Y, -this.yaw)).multiply(dq.setFromAxisAngle(X, this.pitch));
      if (!readReducedMotion()) this.shake.apply(s, q, dt, fov, w.size.length > 40, 1.5);
    } else {
      if (hold === 'ride') this.accompany(dt, off, k);
      this.aim(p, s, off, fov, camera.aspect);
      if (this.runtime.wing) fov = this.both(s.t, s, off, fov, camera.aspect, dt);
      wander(q, this.clock, fov * (hold === 'stand' ? 0.013 : 0.007));
      if (p.pass && t > p.pass - p.from && !p.passed) {
        p.passed = true;
        this.shake.kick = 0.8 * smooth(60, 250, s.tas) * Math.min(1.3, 32 / p.near); // the air it pushes
      }
      if (p.sails && s.events.some((e) => e.type === 'touchdown' || e.type === 'trap')) this.shake.kick = 0.5; // the deck shudders
      this.shake.jolt(q, dt, fov, 9);
      if (hold === 'ride') fov *= 1 - 0.012 * Math.min(8, t); // a slow push in
    }
    camera.position.set(s.pos.x + off.x * k, s.pos.y + off.y, s.pos.z + off.z * k);
    toScene(q, getTrueScaleK(), camera.quaternion);
    if (Math.abs(camera.fov - fov) > 1e-3) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if (this.mode !== 'replay' && hold === 'stand' && !p.sails && s.frame % 3 === 0) this.watch(off, k);
  }
  /** The view of a camera that is not on the aircraft, from `off` (true metres from it) to it: into q. */
  aim(p, s, off, fov, aspect) {
    const stands = p.shot.hold === 'stand';
    const tan = Math.tan((fov * DEG) / 2);
    v.copy(off).negate();
    // The operator is a moment late: a fast pass runs ahead of him, and he catches up. Never so far that the nose
    // leaves the picture, nor the middle 16:9 of a wide one: that is what a saved film shows.
    const half = tan * Math.min(aspect, 1.78) * off.length();
    if (stands) v.addScaledVector(s.vel, -Math.min(0.045, Math.max(0, Math.min(0.55 * half, 0.94 * half - 0.62 * sizeOf(this.w.size))) / Math.max(1, s.tas)));
    q.setFromRotationMatrix(m4.lookAt(ORIGIN, v, p.up ?? Y));
    if (stands) q.multiply(dq.setFromAxisAngle(X, -Math.atan(keepHorizon(v.y / Math.max(1, Math.hypot(v.x, v.z)) / tan) * tan)));
    if (p.foot) q.multiply(dq.setFromAxisAngle(X, Math.atan(p.foot * tan))); // half heights it stands under the middle: less deck, more sky
    if (!p.room && !p.aim) return;
    // Room ahead: the aircraft flies into the picture, not out of it. aim: half heights it stands to the right instead.
    const right = u.set(1, 0, 0).applyQuaternion(q).dot(s.vel) / Math.max(1, s.tas);
    const most = Math.max(0, (0.94 * half - 0.62 * sizeOf(this.w.size)) / (tan * off.length())); // all of it in a saved film again
    q.multiply(dq.setFromAxisAngle(Y, Math.atan((p.aim ?? clamp(-right * p.room * aspect, -most, most)) * tan))).multiply(dq.setFromAxisAngle(X, Math.atan(0.12 * tan)));
  }
  /** Where the aircraft stands in the picture of a planned piece at the moment t of the flight: [left, bottom, right, top] in half heights from the middle, or null outside it. For the words of a film (film-words.js). */
  boxAt(i, t) {
    const p = this.queue[i];
    if (!p || p.shot === BEHIND) return [-0.9, -0.9, 0.3, 0.2]; // the chase camera: low and left of the way ahead, or its mirror image
    const m = this.moment(t);
    const { off } = stand(p, m, t - p.from, this.w.k, out);
    let fov = lensOf(p, off.length(), this.w.size, this.w.wideTan);
    if (p.shot.hold === 'mount') q.multiplyQuaternions(m.q, p.turn);
    else {
      this.aim(p, m, off, fov, this.w.aspect);
      if (this.runtime.wing) fov = this.both(t, m, off, fov, this.w.aspect, null);
    }
    q.invert();
    const tan = Math.tan((fov * DEG) / 2);
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const end of this.w.outline) {
      v.fromArray(end).applyQuaternion(m.q).sub(off).applyQuaternion(q);
      if (v.z > -0.5) continue;
      const x = v.x / -v.z / tan;
      const y = v.y / -v.z / tan;
      box[0] = Math.min(box[0], x);
      box[1] = Math.min(box[1], y);
      box[2] = Math.max(box[2], x);
      box[3] = Math.max(box[3], y);
    }
    return box[0] < box[2] ? box : null;
  }
  /** Another aircraft has weight: it answers a pull of ours late, and it keeps clear of land and towers. */
  accompany(dt, off, k) {
    const { s, around } = this;
    const limit = 0.16 * off.length();
    v.crossVectors(s.pathRate, s.vel).addScaledVector(u.copy(s.vel).normalize(), 9.8 * s.ax);
    ['x', 'y', 'z'].forEach((axis, i) => { off[axis] += clamp(this.sway[i].step(-v[axis] / 6.76, dt), -limit, limit); });
    if (s.agl > 900) return;
    if (s.frame % 3 === 0) {
      const free = around.freeLine(s.pos, u.set(s.pos.x + off.x * 1.05 * k, s.pos.y + off.y * 1.05, s.pos.z + off.z * 1.05 * k));
      this.tuckTo = free < 1 ? Math.max(0.3, 0.9 * free) : 1;
    }
    this.tuck += (this.tuckTo - this.tuck) * (1 - Math.exp(-(this.tuckTo < this.tuck ? 14 : 1.2) * dt));
    off.multiplyScalar(this.tuck);
    off.y = Math.max(off.y, (around.groundAt(s.pos.x + off.x * k, s.pos.z + off.z * k) ?? -Infinity) + 3 - s.pos.y);
  }
  /** Has something come between the tripod and the aircraft? */
  watch(off, k) {
    const { s, around } = this;
    const at = 0.15 + 0.7 * this.w.random();
    const land = around.groundAt(s.pos.x + off.x * k * at, s.pos.z + off.z * k * at) ?? -Infinity;
    const blocked = land > s.pos.y + off.y * at || around.freeLine(u.set(s.pos.x + off.x * k, s.pos.y + off.y, s.pos.z + off.z * k), s.pos) < 1;
    this.hidden = blocked ? this.hidden + 0.05 : 0;
  }
  /** Right drag turns a mounted camera; it comes back when let go. */
  lookRound(dt, freeLook) {
    if (freeLook.active) {
      this.yaw = clamp(this.yaw + freeLook.dx * 3, -2.4, 2.4);
      this.pitch = clamp(this.pitch - freeLook.dy * 2, -0.9, 0.9);
    } else {
      const back = Math.exp(-5 * dt);
      this.yaw *= back;
      this.pitch *= back;
    }
    freeLook.dx = freeLook.dy = 0;
  }
}
