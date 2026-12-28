/**
 * Down to a door without a hand on anything (lib/fly/finish/foot/guide.js and what service.js does with it): its picture of the parachute is the parachute; from under the green light every jump, in every
 * wind, ends on the lawn; whole outings from all 27 aircraft; and whoever takes a key, wants something else or has a tower for a house gets what he wants.
 *   node verify-foot-guide.mjs [--all] [--only=words of a line]
 */
import { town } from './_foot-bed.mjs';
import { D, drops, his, land, street, visit } from './_foot-house.mjs';
import { TYPES, check, imp } from './_physics-world.mjs';

const { GUIDE, LOWEST, RESTS, aimAt, guides, lineTo, reachOf, wallOf } = await imp('finish/foot/guide.js'), { createCanopy, flareHand, openCanopy, stepCanopy } = await imp('finish/foot/canopy.js'), { wrap } = await imp('finish/foot/calc.js');
const args = Object.fromEntries(process.argv.slice(2).map((x) => { const [k, v] = x.replace(/^--/, '').split('='); return [k, v ?? true]; })), n = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : String(v)), top = (l) => l.reduce((a, b) => Math.max(a, b), -Infinity), asked = (words) => !args.only || words.includes(args.only);
const dt = 1 / 120, still = { rho: 1.2, x: 0, y: 0, z: 0 };

// ---- its picture of the wing is the wing ----
if (asked('numbers')) {
  const wing = (hand, sec = 40) => { const c = openCanopy(createCanopy(), { x: 0, y: 2000, z: 0, vx: 0, vy: -4, vz: -11, yaw: 0 }); c.film = 9; let far = 0, sunk = 0, turned = 0, last = 0; for (let t = 0; t < sec; t += dt) { stepCanopy(c, dt, { left: 0, right: 0, front: 0, ...hand }, still); if (t > sec / 2) { far += Math.hypot(c.vx, c.vz) * dt; sunk -= c.vy * dt; turned += Math.abs(wrap(c.yaw - last)); } last = c.yaw; } return [far / (sec / 2), sunk / (sec / 2), turned / (sec / 2)]; };
  const { trims, pull, turn, flare } = GUIDE, got = { up: wing({}), brake: wing({ left: 0.45, right: 0.45 }), front: wing({ front: 1 }) }, bad = Object.entries(trims).filter(([k, [on, down]]) => Math.abs(got[k][0] / on - 1) > 0.03 || Math.abs(got[k][1] / down - 1) > 0.04);
  check('the numbers it plans with: glide and sink with hands up, a little brake and the front risers', !bad.length && trims.up[0] === GUIDE.glide && trims.up[1] === GUIDE.sink, Object.entries(got).map(([k, v]) => `${k} ${n(v[0], 2)} on ${n(v[1], 2)}`).join(', '));
  const [, , rate] = wing({ right: pull[1] }); check('and how fast it turns', Math.abs(rate / turn - 1) < 0.06, `${n(rate * D)} degrees a second with ${pull[1]} of a brake`);
  const end = (wind) => { const c = openCanopy(createCanopy(), { x: 0, y: 60, z: 0, vx: 0, vy: -4.15, vz: -10.8, yaw: 0 }); c.film = 9; let t = 0; while (c.y > 0) { const f = flareHand(c, c.y); stepCanopy(c, dt, { left: f, right: f, front: 0 }, { ...still, z: -wind }); t += dt; } return [-c.z - wind * t - (GUIDE.glide * 60) / GUIDE.sink, t - 60 / GUIDE.sink]; };
  const calm = end(0); check('and what the flare gives it', Math.abs(calm[0] - flare[0]) < 2.5 && Math.abs(calm[1] - flare[1]) < 0.4, `${n(calm[0])} m and ${n(calm[1], 2)} s more`);
}

// ---- from everywhere under the light ----
if (asked('jumps')) {
  const all = [...drops(args.all ? 1 : 5)], lit = all.filter((r) => r.reach < 1.5), far = lit.filter((r) => r.off > 5), askew = lit.filter((r) => Math.abs(r.askew) > 36), hard = lit.filter((r) => r.sink > 2.2 || r.speed > 11);
  check('jumps from under the light, in every wind: within 5 m of the place', lit.length > 0.6 * all.length && !far.length, far.length ? far.slice(0, 6).map((r) => `${r.n}: ${n(r.off, 0)} m`).join(', ') : `${lit.length} of ${all.length}, worst ${n(top(lit.map((r) => r.off)))} m`);
  check('jumps end with the face to the door, or nearly', !askew.length, askew.length ? askew.slice(0, 6).map((r) => `${r.n}: ${n(r.askew, 0)}`).join(', ') : `worst ${n(top(lit.map((r) => Math.abs(r.askew))), 0)} degrees`);
  check('jumps end softly, and no slower than one likes to wait', !hard.length && top(lit.map((r) => r.sec)) < 110, `worst ${n(top(lit.map((r) => r.sink)))} m/s down, ${n(top(lit.map((r) => r.speed)))} along, ${n(top(lit.map((r) => r.sec)), 0)} s`);
}

// ---- where, and which way in ----
if (asked('place')) {
  const flat = { land: () => 0, tops: () => 0 }, calm = { x: 0, z: 0 }, house = { x: 0, z: 0, front: Math.PI, half: 9, ring: [[-7, -5], [7, -5], [7, 5], [-7, 5]], top: 7 }, box = (x0, z0, x1, z1, h) => (x, z) => (x > x0 && x < x1 && z > z0 && z < z1 ? h : 0);
  const a = aimAt(house, flat, calm, 1);
  check('place: on the lawn before the front door, and in towards it', Math.abs(a.x) < 0.1 && Math.abs(a.z - (5 + GUIDE.lawn + GUIDE.runs)) < 0.1 && Math.abs(wrap(a.course)) < 1e-6 && Math.abs(a.door.z - 5) < 1e-6 && !a.roof, `${n(a.x)}, ${n(a.z)}, course ${n(a.course * D, 0)}`);
  const full = aimAt(house, { ...flat, tops: box(-30, 9, 30, 14, 4) }, calm, 1), wet = aimAt(house, { ...flat, water: (x, z) => z > 8 && z < 15 }, calm, 1), shade = aimAt(house, { ...flat, trees: box(-4, 8, 4, 14, 9) }, calm, 1);
  check('place: a shed, a pond or a tree where he wants to stand: farther out', [full, wet, shade].every((q) => q.z > a.z + 3), [full, wet, shade].map((q) => n(q.z)).join(', '));
  const wall = aimAt(house, { ...flat, tops: box(-12, 30, 12, 44, 12) }, calm, 1), wood = aimAt(house, { ...flat, trees: box(-12, 30, 12, 44, 12) }, calm, 1), gale = aimAt(house, flat, { x: 0, z: -9 }, 1);
  check('place: a high house or high trees in the way, or a wind from behind: in from another side', [wall, wood].every((q) => Math.abs(wrap(q.course)) > 0.2) && Math.abs(wrap(gale.course)) > 1, [wall, wood, gale].map((q) => n(q.course * D, 0)).join(', '));
  const blind = aimAt({ ...house, front: null, ring: null }, flat, calm, 0.5), tower = aimAt({ x: 0, z: 0, front: 0, half: 20, ring: null, top: 180 }, { ...flat, tops: (x, z) => (Math.hypot(x, z) < 2 ? 200 : Math.hypot(x, z) < 20 ? 180 : 0) }, calm, 0);
  check('place: no front known: before the side he sees first; a tower: its roof, beside the mast', blind.door && Math.hypot(blind.x, blind.z) < 30 && blind.x * Math.sin(0.5) - blind.z * Math.cos(0.5) < 0 && tower.roof && tower.y === 180 && tower.door === null && Math.hypot(tower.x, tower.z) > 3, `${n(blind.x)}, ${n(blind.z)}; roof at ${tower.y} m`);
  check('place: the wall of an odd outline is its foremost corner that way', Math.abs(wallOf({ ring: [[-7, -5], [7, -5], [7, 9], [-7, 5]] }, Math.PI) - 9) < 1e-9 && wallOf({ ring: null, half: 10 }, 0) > 6);
  check('place: every way in is a number', [0, 1, 2, 3, 4, 5, 6].every((i) => Number.isFinite(lineTo({ x: 0, z: 0 }, i ? i - 3 : null, { x: i - 3, z: 2 - i }, () => (i % 2 ? 60 : 0)))) && Number.isFinite(reachOf({ x: 0, z: 0, speed: 80, heading: 0 }, 0, a, still)));
}

// ---- whose hand it is ----
if (asked('hand')) {
  const g = { rests: 0, own: false }; const out = [guides(g, 0.1, false, 200), guides(g, 0.1, true, 200)]; let back = 0; while (!guides(g, 0.1, false, 200)) back += 0.1; guides(g, 0.1, true, 200); let low = false; for (let i = 0; i < 100; i++) low ||= guides(g, 0.1, false, LOWEST - 5);
  check('hand: a key takes it over, rest gives it back, but not near the ground', out[0] === true && out[1] === false && Math.abs(back - RESTS) < 0.25 && !low, `back after ${n(back)} s`);
}

// ---- whole outings ----
const fine = (v, { off = 3.5, askew = 20 } = {}) => v.over && v.off < off && Math.abs(v.askew) < askew && v.sink < 2.4 && v.touch.level === 'step' && v.smooth.eye < 900 && v.smooth.look < 3.3 && v.smooth.jet < 160;
const told = (v) => (v.error ? v.error.slice(0, 260) : `${v.id}: ${n(v.off)} m off, ${n(v.askew, 0)} degrees askew, ${v.touch?.level} ${n(v.sink)} m/s, eye ${n(v.smooth.eye, 0)}, look ${n(v.smooth.look)}, aircraft ${n(v.smooth.jet, 0)}${v.over ? '' : `, not over: ${v.o.foot.mode}`}`);
if (asked('whole')) {
  const all = TYPES.map((id, i) => visit(id, { bearing: i })), wrong = all.filter((v) => !fine(v));
  check('whole: out of every aircraft and down before the door', all.length === 27 && !wrong.length, wrong.length ? wrong.slice(0, 5).map(told).join('; ') : `${n(Math.min(...all.map((v) => v.door)))} to ${n(top(all.map((v) => v.door)))} m from it, ${n(Math.min(...all.map((v) => v.sec)), 0)} to ${n(top(all.map((v) => v.sec)), 0)} s after the leap`);
  const late = all.filter((v) => !(v.leap < 6)); check('whole: the light is green when one stands at the edge', !late.length, late.length ? late.map((v) => `${v.id} ${n(v.leap)}`).join(', ') : `the leap ${n(Math.min(...all.map((v) => v.leap)))} to ${n(top(all.map((v) => v.leap)))} s after the blink`);
  const plain = ['fighter', 'prop', 'b777'].map((id) => visit(id, { more: { ways: false } })); check('whole: without a way out of its own just so', plain.every((v) => fine(v)), plain.map(told).join('; '));
  // 24 knots are more than the parachute flies itself. Since every aircraft has a leap of its own he comes down 1.4 to 4.0 m from his place there (28 December; 3.5 is still the limit in every other wind).
  const hard = { off: 4.5, askew: 46 }, windy = [[24, 0], [-24, 0], [0, 24], [0, -24], [15, 15]].map((wind) => visit('a320', { more: { wind } })); check('whole: in a wind of 24 knots from every side', windy.every((v) => fine(v, hard)), windy.map((v) => `${n(v.off)} m`).join(', ') + (windy.every((v) => fine(v, hard)) ? '' : `; ${told(windy.find((v) => !fine(v, hard)))}`));
  const slow = visit('fighter', { more: { fps: 24 } }); check('whole: at 24 pictures a second too', fine(slow), told(slow));
}
if (asked('waits')) {
  const v = visit('a320', { plays(o) { o.waits = true; if (o.foot.mode !== 'sill') return; o.red ??= 0; if (o.foot.run && !o.foot.run.green && o.t - o.jed > 1.2 && !o.early) { o.early = true; o.press('j'); } if (o.early && o.foot.run && !o.foot.run.green) o.red++; } });
  check('waits: J before the light: he goes when it turns green, not before', fine(v) && v.o.red > 20, `${v.o.red} pictures of red; ${told(v)}`);
  let seen = 0, reds = 0; const late = visit('fighter', { sec: 120, plays(o) { o.waits = true; if (o.foot.mode === 'sill' && o.foot.run) { if (o.foot.run.green) { seen ||= o.t; if (o.gone) o.press('j'); } else if (seen && !o.gone) { reds++; o.gone = true; } } } });
  check('waits: whoever lets the light go by gets another, on the way back', fine(late) && reds > 0, `red again and green once more; ${told(late)}`);
}
if (asked('key')) {
  const turns = (from, sec) => (o) => { const { foot } = o; if (foot.mode === 'canopy' && foot.agl < from && !o.took) { o.took = o.t; } if (o.took) o.hold('d', o.t - o.took < sec); if (o.took && foot.mode === 'canopy') (o.g ??= []).push([o.t - o.took, o.service.S.guided]); };
  const high = visit('a320', { plays: turns(135, 1.2) }); check('key: D under the parachute is his turn, and at rest it goes on to the door', high.over && high.o.g.some(([t, g]) => t > 0.1 && t < 1 && !g) && high.o.g.some(([t, g]) => t > 4 && g) && high.off < 6 && high.sink < 2.6, `${told(high)}`);
  const low = visit('a320', { plays: turns(30, 1.5) }); check('key: D near the ground stays his: he comes down where he steers', low.over && low.o.g.filter(([t]) => t > 0.2).every(([, g]) => !g), told(low));
}
if (asked('Escape')) {
  const at = (mode, when = 0.6) => visit('fighter', { sec: 120, plays(o) { if (o.foot.mode === mode && o.foot.since > when && !o.esc) { o.esc = o.t; o.press('escape'); } if (o.esc && !o.foot.on) o.home = (o.home ?? 0) + 1; }, ends: (o) => o.home > 60 });
  const back = ['sill', 'fall', 'canopy', 'walk'].map((m) => at(m)); check('Escape: from everywhere back into the seat, and nothing is left of the run', back.every((v) => v.over && !v.o.foot.run && !v.o.service.S.run && !v.o.flight.away && !v.o.runtime.simHold.list().length), back.map((v) => v.error ?? `${n(v.o.home ? v.o.t - v.o.esc - 1 : NaN)} s`).join(', '));
}
if (asked('tower')) {
  const ny = town('battery', { land: () => 8 }), b = ny.blocks.filter((q) => q.high > 150 && q.r / ny.k < 45 && ny.inside(q.p, q.x, q.z))[0], x0 = b.x;
  const v = visit('fighter', { town: ny, house: { x: x0, z: b.z }, high: b.high, target: { front: null, ring: null, half: b.r / ny.k }, more: { land: () => 8 } });
  check('tower: he comes down on its roof', v.over && v.touch.roof && Math.abs(v.touch.y - b.topY) < 1 && v.off < 8, `${n(v.touch?.y ?? NaN, 0)} of ${n(b.topY, 0)} m, ${told(v)}`);
}
if (asked('odd')) {
  const none = visit('prop', { target: { front: null, ring: null } }); check('odd: a house nobody knows the front of', none.over && none.door < 16 && none.sink < 2.4, told(none));
  const far = visit('fighter', { target: { runs: false, x: his.x + 4200 * street.k, z: his.z }, sec: 200, ends: (o) => o.foot.mode === 'canopy' }); check('odd: too far away, no run: he flies himself', far.o.over && !far.o.service.S.run && far.leap < 6, `guided ${far.o.service.S.guided}, ${far.error ?? ''}`);
  const near = visit('fighter', { target: { runs: false }, past: 640 }); check('odd: a pin he flies past himself: no light, straight out, and he gets there', near.over && near.o.ran === undefined && near.off < 5, told(near));
  const other = street.blocks[2]; const mark = visit('a320', { plays(o) { const { foot, service } = o; if (foot.mode === 'fall' && foot.since > 3 && !o.marks) { o.marks = true; const { S, E } = service, dx = other.x - foot.eye.x, dz = other.z - foot.eye.z, dy = land(other.x, other.z) + 6 - foot.eye.y; E.yaw = Math.atan2(dx, -dz); E.pitch = Math.atan2(dy, Math.hypot(dx, dz) / S.k); o.press('mark'); } } });
  check('odd: he marks another house while he falls, and comes down there', mark.over && Math.hypot((mark.o.service.body.x - other.x) / street.k, (mark.o.service.body.z - other.z) / street.k) < 30 && !mark.touch.own, `${n(Math.hypot((mark.o.service.body.x - other.x) / street.k, (mark.o.service.body.z - other.z) / street.k))} m from it; ${told(mark)}`);
}
if (asked('words')) {
  const said = new Set(), h = { alpha: 1, group() {}, width: (t, size) => t.length * size * 0.5, text(t) { if (h.alpha > 0.5) said.add(t); return 10; }, phrase(t) { h.text(t); }, line() {}, ring() { h.rings = (h.rings ?? 0) + 1; }, box() {}, tri() {} }, v = { w: 2560, h: 720, u: 0.66, cx: 1280, cy: 360, half: 640 }, kept = globalThis.localStorage.getItem('fly-foot-v1');
  let ring = 0; const o = visit('a320', { more: { on(q) { h.alpha = 1; h.rings = 0; q.foot.words(h, v, { scale: 1, dt: 1 / 60, now: q.t * 1000, project: () => ({ x: 900, y: 300, behind: false }) }); ring = Math.max(ring, h.rings); } }, ends: (q) => q.foot.mode === 'walk' && q.foot.since > 4 }), feet = [...said].filter((t) => /door/.test(t));
  check('words: how many feet it is to his door, once he stands there; no second ring; and no best of all jumps out of it', o.over && feet.length === 1 && /^\d+ feet from your door$/.test(feet[0]) && Math.abs(parseInt(feet[0], 10) * 0.3048 - o.door) < 0.5 && ring === 0 && JSON.parse(globalThis.localStorage.getItem('fly-foot-v1')).best === (kept ? JSON.parse(kept).best : null), feet.join(' | ') || [...said].join(' | '));
}
