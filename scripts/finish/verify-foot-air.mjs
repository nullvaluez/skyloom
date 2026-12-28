/** The body in the air and under the parachute (lib/fly/finish/foot/fall.js, canopy.js), in numbers: how fast, how it opens, how one lands, and that 30 and 144 pictures a second fall alike. */
import { check, imp } from './_physics-world.mjs';

const { DEG, G } = await imp('finish/foot/calc.js'), { createFall, hurryAt, stepFall } = await imp('finish/foot/fall.js');
const { CANOPY, OPENS, createCanopy, fast, flareHand, openCanopy, opensAt, rateAt, stepCanopy } = await imp('finish/foot/canopy.js');
const { atmosphere } = await imp('finish/flight/core.js'), { createFrameStep } = await imp('frame-step.js');
const dt = 1 / 120, still = { rho: 1.225, x: 0, y: 0, z: 0 }, num = (v, n = 1) => v.toFixed(n);
const near = (v, to, by) => Math.abs(v - to) <= by;

// ---- how one falls ----
const steady = (hand) => { const b = createFall(); b.vy = -30; for (let i = 0; i < 40 / dt; i++) stepFall(b, dt, { w: 0, s: 0, side: 0, yaw: 0, pitch: 0, ...hand }, still); return b; };
const flat = steady({}), head = steady({ w: 1, pitch: -80 * DEG }), wide = steady({ s: 1 }), track = steady({ w: 1, pitch: -0.2 }), side = steady({ side: 1 });
check('flat 50 m/s, head first 80, spread wide 44', near(-flat.vy, 50, 0.5) && near(-head.vy, 80, 1) && near(-wide.vy, 44, 0.5), [flat, head, wide].map((b) => num(-b.vy)).join(', '));
check('W with the eyes on the horizon goes forward nearly as fast as down', -track.vz > 0.85 * -track.vy && -track.vz > 30, `${num(-track.vz)} on ${num(-track.vy)} m/s`);
check('A and D slide aside', near(side.vx, 11, 2), `${num(side.vx)} m/s`);

/** A whole jump in still or moving air. hand(t, mode, over) -> what both steps want, open and flare. */
const quiet = { w: 0, s: 0, side: 0, yaw: 0, pitch: -0.7, left: 0, right: 0, front: 0 };
export function jump({ agl, v = 90, push = [-2.6, 0.5], ground = 200, wind = [0, 0], rise = null, hand = () => ({}), fps = 60, auto = opensAt, rows = null, most = 900 }) {
  const at = {}, a = {}, air = (p) => { atmosphere(p.y, at); return Object.assign(a, { rho: at.rho, x: wind[0], z: wind[1], y: rise?.(p) ?? 0 }); };
  const b = Object.assign(createFall(), { y: ground + agl, vx: push[0], vy: push[1], vz: -v }), c = createCanopy(), clock = createFrameStep({ hz: 120, maxSubsteps: 12 });
  const r = { fall: 0, sec: 0, top: 0, load: 0, stands: null, touch: null };
  let p = b, flare = false;
  for (let i = 0; i < most * fps; i++) {
    const t = i / fps, over = p.y - ground, h = { ...quiet, ...hand(t, p === b ? 'fall' : 'canopy', over) };
    flare ||= !!h.flare;
    for (let n = clock.advance(1 / fps).steps; n--;) {
      const o = p.y - ground;
      if (p === b) {
        stepFall(b, dt, h, air(b), hurryAt(o, b.t));
        r.top = Math.max(r.top, b.speed);
        if (h.open || o < auto(-b.vy)) { r.fall = t; r.openAt = o; p = openCanopy(c, b, rateAt(o, -b.vy)); }
      } else {
        const f = flare ? flareHand(c, o) : 0;
        stepCanopy(c, dt, { left: Math.max(h.left, f), right: Math.max(h.right, f), front: flare ? 0 : h.front }, air(c));
        r.load = Math.max(r.load, c.load);
        if (c.film > OPENS.full) r.stands ??= { t, over: o };
      }
      if (p.y <= ground) { r.touch = { sink: -p.vy, forward: Math.hypot(p.vx, p.vz), x: p.x, z: p.z, cloth: p === c && c.film > OPENS.full }; r.sec = t; return r; }
    }
    rows?.push([t + 1 / fps, p.x, p.y, p.z]);
  }
  return r;
}

// ---- the opening ----
for (const [name, vy, vz, most, rate] of [['flat, 50 m/s', -50, 0, 125, 1], ['head first, 80 m/s', -80, 0, 185, 1], ['tracking', -40, -38, 100, 1], ['1.5 s after the jump', -14, -45, 60, 1], ['.8 s after a jet at 95 m/s, in a hurry', -7, -78, 30, 2]]) {
  const c = openCanopy(createCanopy(), { x: 0, y: 0, z: 0, vx: 0, vy, vz, yaw: 0 }, rate);
  let load = 0, lost = null, over2 = 0, least = 99, sway = 0, off = 0, sec = 0;
  for (let i = 0; i < 16 / dt; i++) {
    stepCanopy(c, dt, { left: 0, right: 0, front: 0 }, still);
    load = Math.max(load, c.load); if (c.load > 2) over2 += dt;
    if (c.film > OPENS.full && lost == null) { lost = -c.y; sec = i * dt; }
    if (vz === 0 && vy === -50 && c.film > 1 && c.film < 2.6) off = Math.max(off, Math.abs(c.speed - 13 - 37 * fast(c.film)));
    if (i * dt < 9) least = Math.min(least, c.sink); if (i * dt > 11) sway = Math.max(sway, Math.abs(c.nod) / DEG);
  }
  check(`it opens: ${name}`, lost < most && load > 2.4 && load < 5.6 && over2 < 3.2 && least > (rate > 1 ? -5 : 0.3) && sway < 4 && off < 2.5, `stands after ${num(sec, 2)} s and ${num(lost, 0)} m, ${num(load)} g at most, over 2 g for ${num(over2)} s, never sinks slower than ${num(least)} m/s, hangs within ${num(sway)} degrees after 11 s${off ? `, ${num(off)} m/s beside the film at most` : ''}`);
}

// ---- under it ----
const flying = () => { const c = openCanopy(createCanopy(), { x: 0, y: 0, z: 0, vx: 0, vy: -4, vz: -11, yaw: 0 }); c.film = 9; return c; };
const flown = (hand) => { const c = flying(); let yaw = 0, y0 = 0; for (let i = 0; i < 30 / dt; i++) { const w = c.yaw; stepCanopy(c, dt, { left: 0, right: 0, front: 0, ...hand }, still); if (i >= 20 / dt) yaw += Math.atan2(Math.sin(c.yaw - w), Math.cos(c.yaw - w)); if (i === Math.round(20 / dt)) y0 = c.y; } return { sink: (y0 - c.y) / 10, forward: c.forward, turn: yaw / DEG / 10 }; };
const up = flown({}), dive = flown({ front: 1 }), best = flown({ left: 0.45, right: 0.45 }), turn = flown({ right: 1 }), soft = flown({ right: 0.5 });
check('hands up it glides 2.6 to 1, S floats, W dives twice as fast', near(up.forward / up.sink, 2.6, 0.25) && best.sink < 0.72 * up.sink && dive.sink > 1.9 * up.sink, `${num(up.sink)}, ${num(best.sink)}, ${num(dive.sink)} m/s down`);
check('half a brake turns, a whole one spirals', near(soft.turn, 30, 8) && turn.turn > 60 && turn.sink > 8, `${num(soft.turn, 0)} and ${num(turn.turn, 0)} degrees a second, ${num(turn.sink)} m/s down`);

// ---- the flare: whoever presses Space anywhere near the ground lands well, whatever he did before ----
const touch = (height, before) => { const c = flying(); c.y = 100; while (c.y > 0) stepCanopy(c, dt, { left: 0, right: 0, front: 0, ...before }, still); c.y = height; while (c.y > 0) { const f = flareHand(c, c.y); stepCanopy(c, dt, { left: f, right: f, front: 0 }, still); } return c; };
for (const [name, before, from] of [['hands up', {}, 1.5], ['out of a dive', { front: 1 }, 2.5]]) { const worst = Math.max(...[from, 3, 4, 5, 6, 7].map((h) => touch(h, before).sink)); check(`Space between ${from} and 7 m: ${name}`, worst < 1.8, `at most ${num(worst, 2)} m/s down at the touch`); }
check('and without it one feels the ground', touch(0, {}).sink > 3.8 && touch(0, { front: 1 }).sink > 7);

// ---- whole jumps ----
const FT = 0.3048, land = (hand = () => ({})) => (t, mode, over) => ({ ...hand(t, mode, over), flare: mode === 'canopy' && over < 5 });
const lazy = [1000, 2000, 3000, 10000, 35000].map((ft) => [ft, jump({ agl: ft * FT, v: ft > 9000 ? 140 : 90, hand: land() })]);
check('no key but the last: down on one\'s feet from every height', lazy.every(([, r]) => r.touch?.cloth && r.touch.sink < 1.8 && r.load < 5.6 && r.stands.over > 90), lazy.map(([ft, r]) => `${ft} ft: ${num(r.fall, 0)} s of falling, stands ${num(r.stands.over, 0)} m up, ${num(r.sec, 0)} s in all`).join('; '));
check('from cruise height nobody falls for two minutes', lazy[4][1].fall < 80, `${num(lazy[4][1].fall, 0)} s`);
const dives = [1000, 2000, 3000].map((ft) => jump({ agl: ft * FT, hand: land((t, mode) => ({ w: 1, pitch: -80 * DEG, front: mode === 'canopy' ? 1 : 0 })) }));
check('whoever dives is down in half a minute', dives.every((r) => r.sec < 37 && r.touch.sink < 1.8), dives.map((r) => `${num(r.sec, 0)} s`).join(', '));
const low = jump({ agl: 90, v: 95, hand: (t, mode, over) => ({ open: t > 0.45, flare: mode === 'canopy' && over < 5 }) });
check('from 300 ft it stands in time', low.touch.cloth && low.stands.over > 30 && low.load < 6 && low.touch.sink < 1.8, `${num(low.stands.over, 0)} m over the ground`);
const slow = jump({ agl: 90, v: 95, auto: () => 0, hand: (t) => ({ open: t > 3.2 }) });
check('(the check sees one that opens too late)', !(slow.stands?.over > 30), slow.stands ? `${num(slow.stands.over, 0)} m` : 'never stood');
const lift = jump({ agl: 600, rise: () => 4.5, hand: (t, mode) => ({ open: t > 1.5, left: mode === 'canopy' ? 0.45 : 0, right: mode === 'canopy' ? 0.45 : 0 }), most: 120 });
check('rising air carries', !lift.touch);

// ---- 30, 60 and 144 pictures a second ----
const hands = (t, mode) => { const q = Math.floor(t * 6 + 1e-6) / 6; return mode === 'fall' ? { w: q > 2 && q < 6 ? 1 : 0, side: q > 6 && q < 7.5 ? 1 : 0, yaw: q > 3 ? 1.2 : 0, pitch: q > 4 ? -1.1 : -0.4, open: q > 9 } : { right: q > 16 && q < 20 ? 1 : 0, left: q > 24 && q < 27 ? 0.5 : 0, front: q > 30 && q < 34 ? 1 : 0, flare: q > 84 }; };
const runs = [30, 60, 144].map((fps) => { const rows = []; jump({ agl: 1400, v: 95, wind: [4, 2], hand: hands, fps, rows, most: 100 }); return new Map(rows.map((r) => [Math.round(r[0] * 6 * 1e4) / 1e4, r])); });
let apart = 0;
for (const [key, row] of runs[0]) if (Number.isInteger(key)) for (const other of runs.slice(1)) { const o = other.get(key); if (o) apart = Math.max(apart, Math.hypot(o[1] - row[1], o[2] - row[2], o[3] - row[3])); }
check('the same hands fall alike at 30, 60 and 144 pictures a second', apart < 0.9, `${(apart * 100).toFixed(1)} cm apart at most in 100 s`); // one step of a 120th at 80 m/s is 67 cm: the last one may not be due yet
check('the pull is felt and nobody is hurt', G * CANOPY.most < 50);
