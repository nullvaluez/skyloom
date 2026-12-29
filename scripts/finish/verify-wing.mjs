/**
 * WING: the one who flies with the player (lib/fly/finish/wing/), flown in node by the real core against a wild pilot.
 * node --no-warnings scripts/finish/verify-wing.mjs [--say] [--min=10] [--only=NAME]
 */
import { FlightCore, G, clamp } from '../../lib/fly/finish/flight/core.js';
import { AIRFRAMES } from '../../lib/fly/finish/flight/airframes.js';
import { airframeOf, mateOf } from '../../lib/fly/finish/wing/mates.js';
import { Wingman } from '../../lib/fly/finish/wing/wingman.js';
import { Games } from '../../lib/fly/finish/wing/games.js';
import { handle } from '../../lib/fly/finish/wing/hand.js';
import { Vector3 } from 'three';

const arg = (n, d) => { const a = process.argv.find((x) => x.startsWith(`--${n}=`)); return a ? a.split('=')[1] : d; };
const say = process.argv.includes('--say');
const only = arg('only', '');
let failed = 0;
const ok = (good, text) => { if (!good) failed++; console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`); };
const seeded = (n) => () => { n = (n * 48271) % 2147483647; return n / 2147483647; };
const K = 1.32; // scene units a metre, as over New York

/** Hills, a sea, and towers beside the way the player takes. */
export function land(seed, { towers = true, hills = 1 } = {}) {
  const ground = (x, z) => { const X = x / K, Z = z / K; return Math.max(0, hills * (260 * Math.sin(X / 2100 + seed) * Math.cos(Z / 1700) + 190 * Math.sin(X / 900 + Z / 1300))); };
  const cell = 210 * K;
  // Nobody flies through a house in the game: what stands in the player's own way was never there.
  const gone = new Set();
  const clear = (x, z, r) => { for (let i = Math.floor((x - r) / cell); i <= Math.floor((x + r) / cell); i++) for (let j = Math.floor((z - r) / cell); j <= Math.floor((z + r) / cell); j++) gone.add(i * 1e5 + j); };
  const tower = (i, j) => { if (gone.has(i * 1e5 + j)) return null; const h = Math.abs(Math.sin(i * 127.1 + j * 311.7 + seed) * 43758.5453) % 1; return towers && h > 0.62 ? { x: (i + 0.5) * cell, z: (j + 0.5) * cell, r: (14 + 22 * (h - 0.62)) * K, h: 40 + 620 * (h - 0.62) ** 1.4 * 2.2 } : null; };
  const near = (x, z, r, each) => { for (let i = Math.floor((x - r) / cell) - 1; i <= Math.floor((x + r) / cell) + 1; i++) for (let j = Math.floor((z - r) / cell) - 1; j <= Math.floor((z + r) / cell) + 1; j++) { const t = tower(i, j); if (t) each(t, ground(t.x, t.z) + t.h); } };
  const roof = (a, b, half) => {
    let top = -Infinity;
    const dx = b.x - a.x, dz = b.z - a.z, L2 = Math.max(1e-6, dx * dx + dz * dz);
    near((a.x + b.x) / 2, (a.z + b.z) / 2, 0.5 * Math.sqrt(L2) + half * K, (t, y) => { const u = clamp(((t.x - a.x) * dx + (t.z - a.z) * dz) / L2, 0, 1); if (Math.hypot(a.x + u * dx - t.x, a.z + u * dz - t.z) < t.r + half * K && y > a.y) top = Math.max(top, y); });
    return top;
  };
  const inside = (x, y, z) => { let hit = false; near(x, z, 60 * K, (t, top) => { if (y < top && Math.hypot(x - t.x, z - t.z) < t.r) hit = true; }); return hit; };
  return { ground, roof, inside, clear };
}

/** A state as the game has it, filled from a core. */
export function stateOf(core, pos, dt, t) {
  return { t, dt, k: K, pos, vel: core.vel, q: core.q, pathRate: core.pathRate, wind: core.wind, bank: core.bank, track: Math.atan2(core.vel.x, -core.vel.z), gamma: core.gamma, n: core.n, turb: 0, ride: { lively: 0 }, reheat: core.reheat, tas: core.speed };
}

/** How a person flies: calm, wild (all of the stick, all the time), or low. Returns the stick. */
function pilotOf(kind, rnd) {
  const c = { turn: 0, pitch: 0, brake: 0, preset: 'cruise' };
  let left = 0;
  let clock = 0;
  return (dt, core, agl, high) => {
    left -= dt;
    clock += dt;
    // Ten seconds of anything, then hands off for thirty-two, at whatever speed he has come to.
    if (kind === 'breaks' && clock % 42 > 10) { left = 0; return { turn: 0, pitch: agl < 90 ? 0.5 : 0, brake: 0, preset: c.preset === 'boost' ? 'cruise' : c.preset }; }
    if (left < 0) {
      left = kind === 'calm' ? 8 + 14 * rnd() : 0.5 + 4.5 * rnd();
      const r = rnd();
      const much = kind === 'calm' ? 0.35 : 1;
      c.turn = r < (kind === 'calm' ? 0.6 : 0.3) ? 0 : (rnd() * 2 - 1) * much;
      c.pitch = rnd() < 0.55 ? 0 : (rnd() * 2 - 0.9) * much * 0.8;
      c.brake = kind !== 'calm' && rnd() < 0.18 ? 1 : 0;
      const p = rnd();
      c.preset = kind === 'calm' ? (p < 0.8 ? 'cruise' : 'boost') : p < 0.2 ? 'slow' : p < 0.5 ? 'cruise' : 'boost';
    }
    const out = { ...c };
    if (agl < 90) { out.pitch = Math.max(out.pitch, 0.5); }
    if (core.pos.y > high) out.pitch = Math.min(out.pitch, -0.3);
    return out;
  };
}

export function flown(type, kind, { hz = 60, min = 10, y0 = 700, v0 = 180, high = 6200, seed = 7, world = land(seed), watch = null } = {}) {
  const rnd = seeded(1000 + seed);
  const F = AIRFRAMES[type];
  const mate = mateOf(type);
  const W = new Wingman(airframeOf(mate, type), AIRFRAMES[mate].b, F.b, seed);
  const core = new FlightCore(F);
  core.set(v0, 0.4, 0, y0);
  const pos = new Vector3(4e6, y0, -5e6);
  pos.y = Math.max(y0, world.ground(pos.x, pos.z) + 150);
  const stick = pilotOf(kind, rnd);
  const r = { near: Infinity, meant: Infinity, ground: Infinity, inside: 0, lost: 0, back: 0, away: 0, breaks: 0, n: 0, sum: 0, homeFor: 0, longest: 0, maxG: 0, minV: Infinity, roll: 0, home: 0, joinedAt: 0, burn: 0, brake: 0, trail: 0 };
  let calm = 0;
  let quiet = 0;
  let lastBank = 0;
  let lastRate = 0;
  for (let i = 0; i < min * 60 * hz; i++) {
    const dt = 1 / hz;
    const t = i * dt;
    const g = world.ground(pos.x, pos.z);
    core.pos.y = pos.y;
    const cmd = stick(dt, core, pos.y - g, high);
    const steps = Math.max(1, Math.ceil(120 / hz));
    for (let j = 0; j < steps; j++) {
      core.step(dt / steps, cmd);
      core.bend(pos.y < g + 45 ? 20 : -Math.sqrt(100 * (pos.y - g - 45)), 300);
      pos.x += (core.vel.x * K * dt) / steps; pos.y += (core.vel.y * dt) / steps; pos.z += (core.vel.z * K * dt) / steps;
      core.pos.y = pos.y;
    }
    const s = stateOf(core, pos, dt, t);
    if (i % 6 === 0) for (let q = 0; q < 4.5; q += 0.45) world.clear?.(pos.x + core.vel.x * K * q, pos.z + core.vel.z * K * q, 45 * K);
    if (W.away && t > 1) { W.join(s, rnd() < 0.5 ? -1 : 1, { world }); r.away++; }
    W.step(dt, s, world, { side: 0 });
    if (W.away) { r.lost++; continue; }
    const meant = W.seat === 'close' || W.phase === 'join' || W.phase === 'settle';
    if (meant) r.meant = Math.min(r.meant, W.dist); else if (W.dist < r.near) { r.near = W.dist; r.nearAt = t; }
    const mg = world.ground(W.pos.x, W.pos.z);
    if (W.pos.y - mg < r.ground) { r.ground = W.pos.y - mg; r.groundAt = t; }
    if (world.inside(W.pos.x, W.pos.y, W.pos.z)) { r.inside++; r.insideAt ??= t; }
    calm = s.n < 1.7 && Math.abs(s.bank) < 0.6 && Math.abs(s.gamma) < 0.35 ? calm + dt : 0;
    r.n++;
    if (kind === 'breaks') { quiet = t % 42; if (t > 60 && quiet > 34.9 && quiet - dt <= 34.9) { r.breaks++; r.off = Math.max(r.off ?? 0, W.error); if (W.error > (F.b > 30 ? 5 : 2.4) * W.unit) { r.late = (r.late ?? 0) + 1; r.lateAt ??= t; } } }
    if (W.phase === 'hold') { r.joinedAt ||= t; if (calm > 25) { r.home++; r.sum += W.error; r.worst = Math.max(r.worst ?? 0, W.error); if (W.error === r.worst) r.worstAt = t; } }
    r.maxG = Math.max(r.maxG, W.core.n);
    r.minV = Math.min(r.minV, W.core.speed);
    // How a hand flies: the roll rate may not jump about while he only holds his place.
    if (calm > 25 && W.home && !W.rolls && !W.rocks) { const rate = W.core.p; r.roll += Math.abs(rate - lastRate); r.rollN = (r.rollN ?? 0) + dt; }
    lastRate = W.core.p;
    r.burn += W.cmd.lit ? dt : 0; r.brake += W.cmd.brake > 0.2 ? dt : 0; r.trail += W.seat === 'trail' ? dt : 0;
    watch?.(t, s, W, core, pos);
  }
  return r;
}

/** We rock our wings with the turn keys (0.6 s a side is seven g to either side, and he has to come back first), `sec` to one side, twice that to the other and back. Where is he when he rocks his? */
export function rocked(type, sec, { v0 = 180, hz = 60, seed = 7 } = {}) {
  const world = land(seed, { towers: false });
  const F = AIRFRAMES[type];
  const mate = mateOf(type);
  const W = new Wingman(airframeOf(mate, type), AIRFRAMES[mate].b, F.b, seed);
  const core = new FlightCore(F);
  core.set(v0, 0.4, 0, 1100);
  const pos = new Vector3(4e6, 1100, -5e6);
  const r = { after: Infinity, ahead: Infinity, wide: 0, high: 0 };
  let begin = 0;
  for (let i = 0; i < 100 * hz; i++) {
    const dt = 1 / hz;
    if (!begin && W.phase === 'hold' && W.home && W.since > 8) begin = i * dt;
    const u = begin ? i * dt - begin : -1;
    const turn = u < 0 || u >= 4 * sec ? 0 : u < sec || u >= 3 * sec ? -1 : 1;
    core.pos.y = pos.y;
    for (let j = 0; j < 2; j++) { core.step(dt / 2, { turn, pitch: 0, brake: 0, preset: 'cruise' }); pos.x += (core.vel.x * K * dt) / 2; pos.y += (core.vel.y * dt) / 2; pos.z += (core.vel.z * K * dt) / 2; core.pos.y = pos.y; }
    const s = stateOf(core, pos, dt, i * dt);
    if (W.away && i > hz) W.join(s, 1);
    W.told = null;
    W.step(dt, s, world, { side: 0 });
    if (W.told === 'answers') r.after = Math.min(r.after, u - 4 * sec);
    if (u > 4 * sec + r.after && u < 4 * sec + r.after + 3) {
      const ahead = (W.rel.x * W.ways.x + W.rel.y * W.ways.y + W.rel.z * W.ways.z) / W.unit;
      r.ahead = Math.min(r.ahead, ahead);
      r.wide = Math.max(r.wide, W.dist / W.unit);
      r.high = Math.max(r.high, (W.rel.y / W.unit) / (ahead + 1.7)); // as the camera behind us sees it; in the film rock5 the upper edge of the picture is at .5
    }
    if (u > 4 * sec + 9) break;
  }
  return r;
}

/** He dares us, and somebody answers with the key: a pilot who flies straight for the goal, or after him. skill 0..1: how quickly and how hard he answers. */
export function played(kind, { type = 'fighter', skill = 0.7, seed = 7, hz = 60, y0 = 420, world = land(seed), watch = null, sec = 215 } = {}) {
  const F = AIRFRAMES[type];
  const mate = mateOf(type);
  const man = new Wingman(airframeOf(mate, type), AIRFRAMES[mate].b, F.b, seed);
  const core = new FlightCore(F);
  core.set(190, 0.4, 0, y0);
  const pos = new Vector3(4e6, 0, -5e6);
  pos.y = world.ground(pos.x, pos.z) + y0;
  const said = [];
  const goal = kind === 'race' ? { name: 'the tower', x: pos.x + Math.sin(0.5) * 19000 * K, z: pos.z - Math.cos(0.5) * 19000 * K, y: 300, by: 150 } : null;
  const games = new Games({ man, plain: AIRFRAMES[mate], goals: () => goal, tell: (p) => p && said.push(p.text) });
  const r = { near: Infinity, ground: Infinity, inside: 0, maxN: 0, said, asked: 0 };
  const cmd = {};
  const want = { x: 0, y: 0, z: 0 };
  const his = { x: 0, y: 0, z: 0 };
  let since = 0;
  let played_ = 0;
  for (let i = 0; i < sec * hz; i++) {
    const dt = 1 / hz;
    const t = i * dt;
    const g = world.ground(pos.x, pos.z);
    core.pos.y = pos.y;
    let stick = { turn: 0, pitch: pos.y - g < 120 ? 0.4 : 0, preset: 'cruise' };
    if (games.playing) {
      played_ += dt;
      // He sees him a moment late.
      const late = 1 - Math.exp(-dt / (0.9 - 0.6 * skill));
      const to = kind === 'race' ? { x: (goal.x - pos.x) / K, y: 260 - pos.y, z: (goal.z - pos.z) / K } : man.rel;
      for (const a of ['x', 'y', 'z']) his[a] += (to[a] - his[a]) * late;
      const d = Math.max(1, Math.hypot(his.x, his.y, his.z));
      const V = core.speed;
      for (const a of ['x', 'y', 'z']) want[a] = 1.3 * ((his[a] / d) * V - core.vel[a]);
      const most = (3 + 4.5 * skill) * G;
      const much = Math.hypot(want.x, want.y, want.z);
      if (much > most) for (const a of ['x', 'y', 'z']) want[a] *= most / much;
      if (pos.y - g < 90) want.y = Math.max(want.y, 12);
      handle(core, F, want, cmd);
      const close = kind === 'race' ? 1 : clamp((d - 230) / 120, -1, 1);
      stick = { fly: cmd.fly, preset: 'boost', lever: close > 0.3 ? 1 : close > -0.2 ? 0.7 : 0.05, brake: close < -0.5 ? 1 : 0 };
    }
    const steps = Math.ceil(120 / hz);
    for (let j = 0; j < steps; j++) {
      core.step(dt / steps, stick);
      core.bend(pos.y < g + 45 ? 20 : -Math.sqrt(100 * (pos.y - g - 45)), 300);
      pos.x += (core.vel.x * K * dt) / steps; pos.y += (core.vel.y * dt) / steps; pos.z += (core.vel.z * K * dt) / steps;
      core.pos.y = pos.y;
    }
    const s = stateOf(core, pos, dt, t);
    if (i % 6 === 0) for (let q = 0; q < 4.5; q += 0.45) world.clear?.(pos.x + core.vel.x * K * q, pos.z + core.vel.z * K * q, 45 * K);
    if (man.away && t > 1) man.join(s, 1);
    const asks = games.state === 'asks';
    since = asks ? since + dt : 0;
    if (since > 0 && since <= dt) r.asked++;
    games.kind = games.state === 'asks' ? kind : games.kind;
    games.frame(dt, s, asks && since > 1.5);
    man.step(dt, s, world, { side: 0 });
    if (man.away) continue;
    r.near = Math.min(r.near, man.phase === 'join' ? Infinity : man.dist);
    r.ground = Math.min(r.ground, man.pos.y - world.ground(man.pos.x, man.pos.z));
    if (world.inside(man.pos.x, man.pos.y, man.pos.z)) r.inside++;
    if (games.playing) r.maxN = Math.max(r.maxN, man.core.n);
    watch?.(t, s, man, games);
    if (games.result && !r.result) { r.result = { ...games.result }; r.endAt = t; }
  }
  r.back = man.phase === 'hold' && man.error < 40;
  r.played = played_;
  return r;
}

const main = process.argv[1]?.endsWith('verify-wing.mjs');
if (main) {
  const min = +arg('min', 10);
  const least = (type) => 2 * Math.min(AIRFRAMES[mateOf(type)].b, 0.5 * (AIRFRAMES[type].b + AIRFRAMES[mateOf(type)].b));
  const runs = [
    ['calm cruise', 'fighter', 'calm', { hz: 60 }], ['wild', 'fighter', 'wild', { hz: 60 }], ['wild, 30 pictures', 'fighter', 'wild', { hz: 30, seed: 11 }], ['wild, 144 pictures', 'military', 'wild', { hz: 144, seed: 5 }],
    ['shrike, wild and high', 'shrike', 'wild', { y0: 5000, high: 6200, seed: 3 }], ['low among towers', 'fighter', 'wild', { y0: 160, high: 340, seed: 9 }], ['low and calm', 'f35', 'calm', { y0: 200, high: 420, seed: 21 }],
    ['airliner', 'airliner', 'wild', { y0: 1500, seed: 4 }], ['Mustang', 'warbird-prop', 'wild', { v0: 120, seed: 6, high: 3000 }], ['breaks', 'fighter', 'breaks', { seed: 31 }], ['breaks, 144 pictures', 'shrike', 'breaks', { seed: 32, hz: 144, y0: 2500 }], ['breaks, low', 'military', 'breaks', { seed: 33, y0: 260, high: 700 }], ['breaks, Mustang', 'warbird-prop', 'breaks', { seed: 34, v0: 120, high: 2500 }], ['breaks, airliner', 'airliner', 'breaks', { seed: 35, y0: 1500 }],
    ['Skylark', 'prop', 'wild', { v0: 60, seed: 8, high: 2500 }], ['Skylark, a slow pilot by the ground', 'prop', 'wild', { v0: 60, seed: 9, high: 2500 }], ['Skylark, a slow pilot before a tower', 'prop', 'wild', { v0: 60, seed: 81, high: 2500 }], /* he lost his speed there and hung in the air for good, in the second one inside the tower */ ['bomber', 'bane', 'wild', { v0: 170, seed: 12 }],
  ];
  for (const [name, type, kind, o] of runs) {
    if (only && !name.includes(only)) continue;
    const r = flown(type, kind, { min, ...o });
    if (say) console.log('    ', JSON.stringify(r, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)));
    ok(r.near > 0.9 * least(type), `${name}: never nearer than two spans unless he means to (${r.near.toFixed(1)} m, two are ${least(type).toFixed(0)})`);
    ok(r.ground > 6 && r.inside === 0, `${name}: never in the ground, never in a tower (${r.ground.toFixed(0)} m, ${r.inside} pictures inside)`);
    if (kind === 'breaks') { ok(!(r.late > 0) && r.breaks > 5, `${name}: back in his place 25 s after every one of ${r.breaks} breaks (${(r.off ?? 0).toFixed(0)} m off at worst, late ${r.late ?? 0} times${r.lateAt ? `, first at ${r.lateAt.toFixed(0)} s` : ''})`); continue; }
    ok(!r.home || r.sum / r.home < (type === 'prop' ? 75 : 18), // a Skylark has little to spare for catching up: over twelve flights with other pilots 73 m at worst before 27 December, 65 since
      `${name}: in his place after 25 s of quiet flight (${(r.sum / Math.max(1, r.home)).toFixed(1)} m off, at worst ${(r.worst ?? 0).toFixed(0)}, ${(r.home / 60).toFixed(0)} s of it), joined at ${r.joinedAt.toFixed(0)} s, lost him ${r.away - 1} times`);
  }
  for (const [type, sec, v0] of [['fighter', 0.35], ['fighter', 0.6], ['f35', 0.35], ['f35', 0.6], ['shrike', 0.35], ['warbird-prop', 0.35, 110], ['bizjet', 0.6, 140], ['airliner', 1, 140]]) {
    if (only && !'rock'.includes(only)) continue;
    const r = rocked(type, sec, { v0 });
    ok(r.after < (sec === 0.6 ? 4 : 2.2) && r.ahead > 0 && r.wide < 4.5 && r.high < 0.45, `we rock our wings in ${type}, ${sec} s a side: he rocks his where we see him (${r.after.toFixed(1)} s after ours are level, ${r.ahead.toFixed(1)} spans ahead of us at least, ${r.wide.toFixed(1)} away and ${r.high.toFixed(2)} up at most)`);
  }
  for (const [kind, skill, seed, type] of [['race', 0.9, 7, 'fighter'], ['race', 0.9, 8, 'f35'], ['chase', 0.95, 7, 'fighter'], ['chase', 0.6, 9, 'military'], ['chase', 0.2, 12, 'fighter'], ['chase', 0.8, 14, 'warbird-prop']]) {
    if (only && !kind.includes(only)) continue;
    const r = played(kind, { skill, seed, type });
    if (say) console.log('    ', JSON.stringify(r, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)));
    ok(r.asked === 1 && r.result, `${kind} with a pilot of ${skill} in ${type}: he asks once and it is played to its end (${r.result?.text ?? 'none'})`);
    ok(r.near > 14 && r.ground > 6 && r.inside === 0, `  nobody touched, no ground, no tower (${r.near.toFixed(0)} m, ${r.ground.toFixed(0)} m, ${r.inside}), up to ${r.maxN.toFixed(1)} g`);
    ok(r.back, '  and he is back beside us afterwards');
  }
  console.log(failed ? `${failed} failed` : 'all green');
  process.exit(failed ? 1 : 0);
}
