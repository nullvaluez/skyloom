/**
 * Where the sleigh flies. He travels round the world and is always near: a golden light four to nine miles from the player,
 * that follows him in wide curves and lets himself be reached. To whoever comes near he crosses over, settles ahead at his
 * height, lets himself be caught, waves to whoever flies alongside, climbs away into a star, and falls out of the sky again
 * a minute later. He never takes the controls: all he knows of the player is where he is. Pure; x and z in scene units,
 * everything else in true metres, seconds, radians.
 */
const RAD = Math.PI / 180;
const G = 9.81;
export const NM = 1852;
export const SLEIGH = {
  share: 1, slowest: 0.4, // beside somebody: the speed his aircraft likes to fly, so that one stays with him hands off; and so slow he waits for one who follows
  farM: [4.4 * NM, 8.4 * NM], nearM: 3 * NM, lostM: 9.6 * NM, // he keeps between these; nearer than the second only to one who flies at him; further than the last he hurries
  fallSec: 6, fallM: 5200, // a star that falls from so high
  againSec: 24, // after he has gone up into his star
  meetSec: 27, crossDeg: 74, // he crosses in front at this angle, in so many seconds
  aheadSec: 240, lastSec: 26, passedSec: 5, // how long he stays with one, how long after he has waved, and after he has been left behind
  besideM: 30, aheadM: 30, waveM: 150, waveSec: 3, // where he flies off a wing, a little ahead so that he stands in the picture; how near and how long one flies there before he waves
  jumpM: 250, // who jumps to him comes out so far behind
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lag = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export class SleighFlight {
  constructor(random = Math.random) {
    this.random = random;
    this.expect(Infinity);
  }

  /** Not there; he comes after so many seconds of free flight. */
  expect(sec) {
    this.state = 'away';
    Object.assign(this, { x: 0, y: 0, z: 0, k: 1, heading: 0, speed: 0, climb: 0, turn: 0, bank: 0, pitch: 0, age: 0, beside: 0, waved: null, passed: 0, star: 0, fade: 1, away: Infinity, side: 1, gap: 0, off: 0, up: 0, at: 0, sought: 0, met: false, wait: sec });
  }
  get here() { return this.state !== 'away'; }

  /** A line begins, a runway is ahead: he keeps his distance, or takes it again. */
  leave() { if (this.state === 'comes' || this.state === 'ahead') { this.state = this.waved === null ? 'far' : 'leaves'; this.age = 0; this.up = 0; } }

  /** Somebody has just come out behind him: level, at a speed one can fly with him. */
  joined(p) {
    this.state = 'ahead';
    Object.assign(this, { age: 0, beside: 0, waved: null, passed: 0, met: true, turn: 0, bank: 0, climb: 0, pitch: 0, star: 0, speed: Math.min(this.speed, SLEIGH.share * p.likes) });
  }

  /**
   * p: { x, y, z, k, vx, vy, vz, heading, wide (span, m), likes (the speed it cruises at, m/s) }; free: nothing else is going on.
   * world: { floor(x, z, him, y) -> the lowest height he may fly there, or null; lid, m; side: 1 or -1, where the picture has room }.
   * Returns what happened: 'falls', 'far', 'comes', 'wave', 'gone' or null.
   */
  step(dt, p, free, world) {
    if (!(dt > 0)) return null;
    if (this.state === 'away') {
      if (free) this.wait -= dt;
      if (this.wait > 0 || !free) return null;
      this.#fall(p, world);
      return 'falls';
    }
    this.age += dt;
    const { k } = p, fast = Math.hypot(p.vx, p.vz), way = fast > 20 ? Math.atan2(p.vx, -p.vz) : p.heading, fx = Math.sin(way), fz = -Math.cos(way);
    const dx = (this.x - p.x) / k, dz = (this.z - p.z) / k, gap = (this.gap = dx * fx + dz * fz), off = (this.off = dx * -fz + dz * fx), flatM = Math.hypot(dx, dz);
    this.away = Math.hypot(dx, this.y - p.y, dz);
    const most = SLEIGH.share * p.likes, least = SLEIGH.slowest * most, toHim = Math.abs(wrap(Math.atan2(dx, -dz) - way));
    let want = this.heading, speed = this.speed, height = p.y + 2 + 2.2 * Math.sin(this.age * 0.47), quick = 6.5 * RAD, hurry = 9, news = null;

    if (this.state === 'falls') {
      const t = clamp(this.age / SLEIGH.fallSec, 0, 1);
      if (t >= 1) { this.state = 'far'; this.age = 0; news = 'far'; }
      this.star = 1;
    }
    if (this.state === 'far' || this.state === 'falls') {
      // Who flies at him gets to him. Everybody else has him at a distance, in front and to one side, and he takes his time to get there.
      this.sought = toHim < (this.sought > 1.5 ? 32 : 9) * RAD ? this.sought + dt : 0;
      const sought = this.sought > 1.5;
      if (sought && this.away < SLEIGH.nearM && free && this.state === 'far') { this.#meet(world); news = 'comes'; }
      const [close, far] = SLEIGH.farM, R = (close + far) / 2 + ((far - close) / 2) * 0.8 * Math.sin(this.age * 0.021 + this.at), wish = wrap(way + this.side * (34 + 16 * Math.sin(this.age * 0.017)) * RAD - this.at);
      const slew = (sought ? 0 : 190 * smooth(16 * RAD, 75 * RAD, Math.abs(wish))) / R;
      this.at = wrap(this.at + clamp(wish, -slew * dt, slew * dt));
      // too near: straight away from him, wherever he meant to go
      const flee = flatM < close && !sought ? smooth(0, 0.35, 1 - flatM / close) : 0, ax = Math.sin(this.at) * (1 - flee) + (dx / flatM) * flee, az = -Math.cos(this.at) * (1 - flee) + (dz / flatM) * flee;
      const ex = ax * R - dx, ez = az * R - dz, e = Math.hypot(ex, ez), pull = clamp(0.035 * e, 0, 60 + 0.055 * Math.max(0, flatM - far) + (flatM < close ? 120 + 0.25 * (close - flatM) : 0)) / Math.max(1, e);
      const own = 0.55 * Math.min(fast, 200), vx = sought ? Math.sin(this.heading) * own : p.vx + ex * pull, vz = sought ? -Math.cos(this.heading) * own : p.vz + ez * pull;
      want = Math.atan2(vx, -vz);
      speed = clamp(Math.hypot(vx, vz), 55, Math.max(260, fast + 420));
      quick = 7 * RAD; hurry = 40;
      height = Math.max(p.y + 40, 0) + 90 * Math.sin(this.age * 0.05);
      this.star = lag(this.star, 1, 2, dt);
    } else if (this.state === 'comes' || this.state === 'ahead') {
      const near = this.away < 260;
      // Beside the wing on the side he is on; until one is there he wanders out and back, a wide easy curve to follow.
      const besideM = SLEIGH.besideM + 0.5 * p.wide, wander = 130 * smooth(300, 900, this.away) * (0.5 - 0.5 * Math.cos(this.age * 0.16));
      if (this.state === 'comes' && (off * this.side > -52 || this.age > SLEIGH.meetSec * 1.7)) { this.state = 'ahead'; this.age = 0; }
      const lane = this.side * (besideM + wander), aside = lane - off, most1 = this.speed * Math.sin(SLEIGH.crossDeg * RAD);
      // As fast to the side as he can still stop: he arrives there and does not swing about it.
      const across = clamp(Math.sign(aside) * Math.min(Math.abs(aside) * (near ? 0.22 : 0.30), Math.sqrt(9 * Math.abs(aside))), -most1, most1);
      want = way + Math.asin(across / Math.max(20, this.speed));
      if (this.away > 700) quick = 9 * RAD;
      // Ahead he is a little slower than whoever follows, so that he catches up; level with him he keeps to him.
      speed = clamp(fast - clamp((gap - SLEIGH.aheadM) * 0.06, -12, 130), least, Math.max(most, near ? fast : 0));
      this.beside = this.state === 'ahead' && this.away < (this.met ? SLEIGH.jumpM + 90 : SLEIGH.waveM) + 0.5 * p.wide ? this.beside + dt : Math.max(0, this.beside - 0.5 * dt);
      if (this.state === 'ahead') {
        if (this.waved === null && this.beside > SLEIGH.waveSec) { this.waved = 0; news = 'wave'; }
        this.passed = gap < -160 ? this.passed + dt : 0;
        if ((this.waved !== null && (this.waved += dt) > SLEIGH.lastSec) || this.passed > SLEIGH.passedSec || this.age > SLEIGH.aheadSec) { this.state = 'leaves'; this.age = this.up = 0; }
        else if (this.away > 1.15 * SLEIGH.nearM && this.age > 20) { this.state = 'far'; this.age = this.sought = 0; this.at = Math.atan2(dx, -dz); }
      }
      this.star = lag(this.star, smooth(500, 2600, this.away), 1.5, dt);
    } else { // past him, and then up and away where he looks
      const by = Math.sign(off || this.side), clear = gap < 60 ? by * Math.max(0, 45 + 0.5 * p.wide - Math.abs(off)) * 0.02 : 0;
      want = way + clamp(off / 1600, -0.12, 0.12) + clamp(clear, -0.3, 0.3);
      speed = Math.min(560, this.speed + 55 * dt); quick = 6 * RAD; hurry = Infinity;
      if (gap > 60) this.up += dt;
      height = this.up ? null : p.y + 6;
      this.star = lag(this.star, smooth(1300, 3600, this.away), 2, dt);
      if (this.away > 6200 || this.age > 26) { this.fade -= dt / 2.4; this.star *= clamp(this.fade, 0, 1); if (this.fade <= 0) { this.expect(SLEIGH.againSec); return 'gone'; } }
    }

    // The way there: never hard.
    this.turn = lag(this.turn, clamp(wrap(want - this.heading) * 1.1, -quick, quick), 1.6, dt);
    this.heading = wrap(this.heading + this.turn * dt);
    this.speed += clamp(speed - this.speed, -Math.max(7, hurry) * dt, hurry * dt);
    const low = world.floor(this.x, this.z, this, this.y);
    let rise = height === null ? this.speed * Math.sin(17 * RAD) * smooth(0, 5, this.up) : clamp((Math.min(height, world.lid ?? Infinity) - this.y) * (this.state === 'far' ? 0.12 : 0.5), -16, 16) + p.vy * (this.away < 400 ? 0.8 : 0);
    if (this.state === 'falls') rise = -(this.y - Math.max(height, low ?? 0)) * (0.35 + 1.1 * smooth(0, SLEIGH.fallSec, this.age)); // fast at first, and slower the nearer he is to the horizon
    if (low !== null && this.y < low + 60) rise = Math.max(rise, clamp((low + 25 - this.y) * 0.7, 0, this.away > 4000 ? 150 : 60)); // seconds before it, over what stands in his way
    this.climb = lag(this.climb, rise, this.state === 'falls' ? 6 : 1.3, dt);
    const flat = this.state === 'falls' ? this.speed : Math.sqrt(Math.max(1, this.speed ** 2 - this.climb ** 2));
    this.x += Math.sin(this.heading) * flat * dt * k; this.z -= Math.cos(this.heading) * flat * dt * k; this.y += this.climb * dt;
    this.k = k;
    this.bank = lag(this.bank, clamp(Math.atan((this.speed * this.turn) / G) * 0.62, -0.6, 0.6), 1.8, dt);
    this.pitch = Math.atan2(this.climb, Math.max(30, flat));
    return news;
  }

  /** Out of the sky, in front of the player and to one side. */
  #fall(p, world) {
    const fast = Math.hypot(p.vx, p.vz), way = fast > 20 ? Math.atan2(p.vx, -p.vz) : p.heading, R = SLEIGH.farM[0] + (0.35 + 0.4 * this.random()) * (SLEIGH.farM[1] - SLEIGH.farM[0]);
    this.expect(Infinity);
    this.state = 'falls';
    this.side = world.side ?? (this.random() < 0.5 ? -1 : 1);
    this.at = wrap(way + this.side * (20 + 16 * this.random()) * RAD);
    this.x = p.x + Math.sin(this.at) * R * p.k; this.z = p.z - Math.cos(this.at) * R * p.k; this.y = p.y + SLEIGH.fallM; this.k = p.k;
    this.heading = wrap(way - this.side * 0.5); this.speed = Math.max(120, 0.9 * fast); this.star = 1; this.away = R;
  }

  /** From where he is over to the player. */
  #meet(world) {
    this.side = world.side ?? this.side;
    Object.assign(this, { state: 'comes', age: 0, beside: 0, waved: null, passed: 0, met: false, sought: 0 });
  }
}

/** From the 24th to the 26th of December, by the player's own clock. */
export function sleighDay(now = new Date()) {
  return now.getMonth() === 11 && now.getDate() >= 24 && now.getDate() <= 26;
}

/** How one says where he is: "6 nm away, ahead to the right". turn: his bearing from one's own heading, radians. */
export function whereabouts(m, turn) {
  const d = wrap(turn) / RAD, a = Math.abs(d), hand = d < 0 ? 'left' : 'right';
  return `${Math.max(1, Math.round(m / NM))} nm away, ${a < 8 ? 'straight ahead' : a < 60 ? `ahead to the ${hand}` : a < 120 ? `to the ${hand}` : a < 165 ? `behind you to the ${hand}` : 'behind you'}`;
}
