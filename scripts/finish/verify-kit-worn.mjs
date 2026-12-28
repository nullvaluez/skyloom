/** The parachute and one's own body as they are worn: whole outings with the service, the eye and kit.js as the game has them, on a card that is not there (_kit-outing.mjs). verify-kit.mjs asks the parts, this asks the whole. */
import { readFileSync } from 'node:fs';
import { FIELD, asked, cockpitFrame, jump, worn } from './_kit-outing.mjs';

const imp = (p) => import(`../../lib/fly/${p}`), read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const { PARTS, STANDS, at, TAIL } = await imp('finish/foot/kit/pattern.js'), { HANGS, POINTS, RINGS } = await imp('finish/foot/kit/pose.js'), { TRUNK, bone } = await imp('finish/foot/kit/arms.js'), { town } = await import('./_foot-bed.mjs');
let bad = 0; const only = process.argv[2];
const check = (name, ok, detail = '') => { if (!ok) bad++; process.exitCode = bad ? 1 : 0; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); };
const about = async (name, f) => { if (!only || name.includes(only)) await f(); }, num = (v, n = 2) => (Number.isFinite(v) ? v.toFixed(n) : String(v));
const node = (kit, i) => { const { row } = kit.wing.pose; return [row[i * 4], row[i * 4 + 1], row[i * 4 + 2]]; }, wrist = (kit, side) => kit.self.body.arms.at(side, 'palm', [0, 0, 0]);
/** Where the middle of the cloth is from his shoulders, in the frame of his course: right, up, ahead; and how much of its span lies across that course. */
const cloth = (kit, foot) => { const m = kit.wing.pose.middle(), q = kit.turned, v = turnBy(q, [m.x, m.y, m.z]), t = turnBy(q, [1, 0, 0]), s = Math.sin(foot.yaw), c = Math.cos(foot.yaw); return { right: v[0] * c + v[2] * s, up: v[1], ahead: v[0] * s - v[2] * c, across: t[0] * c + t[2] * s }; };
const turnBy = ({ x, y, z, w }, [a, b, c]) => { const tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a); return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx]; };

await about('flight', async () => {
  // Down on A, then on D, a dive, a breath of brakes: what the hand does, the wing over him does, and his hands do.
  const seen = { a: [], d: [], none: [], late: 0, gaze: 0 }, names = new Set(), bands = new Set(); let after = 0;
  const { rows, held, kit } = await worn({ ...FIELD, at: { agl: 900 }, aspect: 32 / 9, script: jump((o) => { const { foot } = o; if (foot.mode === 'canopy') { o.hold('a', foot.since > 5 && foot.since < 7); o.hold('d', foot.since > 11 && foot.since < 13); } if (foot.mode === 'canopy' && foot.since > 14 && !o.e) { o.e = 1; o.press('escape'); } if (o.e && !foot.on && ++after > 90) o.over = true; }) }, (r, k, o) => {
    const { foot } = o; if (r.mode === 'open' || r.mode === 'canopy') for (const d of r.draws) { names.add(d.name); if (d.name.startsWith('foot')) bands.add(d.band); }
    if (r.mode === 'open' && r.film > 1.2 && r.film < 2.4) { const c = cloth(k, foot); seen.gaze = Math.max(seen.gaze, Math.abs(Math.min(88 / 57.2958, Math.atan2(c.up - 0.2, c.ahead - 0.115)) - foot.kit.gaze)); }
    if (r.mode !== 'canopy') return;
    const e = { ...cloth(k, foot), l: wrist(k, -1)[1], r: wrist(k, 1)[1], tail: node(k, at(4, TAIL))[1] - node(k, at(32, TAIL))[1], fist: k.self.body.arms.state.fist[0], bank: foot.canopy.bank };
    if (foot.since > 6.4 && foot.since < 7) seen.a.push(e); if (foot.since > 12.4 && foot.since < 13) seen.d.push(e); if (foot.since > 4 && foot.since < 5) seen.none.push(e);
  });
  const mean = (l, key) => l.reduce((s, e) => s + e[key], 0) / l.length, { a, d, none } = seen;
  check('A leans the wing to the left, D to the right, and no key leaves it over him', mean(a, 'right') < -1.5 && mean(d, 'right') > 1.5 && Math.abs(mean(none, 'right')) < 0.4 && mean(none, 'up') > 2.5, `${num(mean(a, 'right'))}, ${num(mean(d, 'right'))} and ${num(mean(none, 'right'))} m to the right`);
  check('it is turned the way he flies', mean(none, 'across') > 0.98 && mean(a, 'across') > 0.3, `${num(mean(none, 'across'))} of its span lies across his course`);
  check('the hand of that side goes down, and that side of the tail with it', mean(a, 'l') < mean(a, 'r') - 0.2 && mean(d, 'r') < mean(d, 'l') - 0.2 && mean(a, 'tail') < -0.15 && mean(d, 'tail') > 0.15 && Math.abs(mean(none, 'l') - mean(none, 'r')) < 0.02, `A: the left wrist ${num(mean(a, 'r') - mean(a, 'l'))} m under the right one, D: the right one ${num(mean(d, 'l') - mean(d, 'r'))} under the left`);
  check('the fists are closed round the loops', mean(none, 'fist') > 0.95, num(mean(none, 'fist')));
  check('the eyes are told where the cloth is', seen.gaze < 0.12, `off by ${num(seen.gaze * 57.3, 1)} degrees at most`);
  const thrown = rows.find((r) => r.events.some((e) => e.type === 'throw')), space = rows.find((r) => r.mode === 'fall' && r.t > thrown.t - 3);
  check('the wing is ready when it is thrown, and nobody has waited for it', !!space && rows.filter((r) => r.mode === 'open').every((r) => r.wing), `thrown at ${num(thrown.t)} s`);
  check('wing, body and lines are drawn in the cabin\'s own slice of depth', ['foot-wing-depth', 'foot-wing', 'foot-lines', 'foot-body-depth', 'foot-body'].every((n) => names.has(n)) && bands.size === 1 && bands.has(true), [...names].join(', '));
  check('when he sits again the door of the cabin is free, and nothing of it is drawn', !held && cockpitFrame.current === null && !rows.at(-1).on && rows.at(-1).draws.length === 0);
  void kit;
});

await about('ground', async () => {
  // Down, a walk of three metres, and a look back: what has carried him lies.
  let high = 0, cloths = 0, moved = null, was = null, paused = 0, world = true, leap = 0; const went = [];
  const { rows } = await worn({ ...FIELD, aspect: 32 / 9, script: jump((o) => { const { foot } = o; if (foot.mode === 'walk') { o.hold('w', foot.since < 3); o.halted = foot.since > 3.4 && (o.rest = (o.rest ?? 0) + 1) < 60; if (foot.since > 5) o.over = true; } }) }, (r, k, o) => {
    const { foot } = o; if (r.mode !== 'walk' && r.mode !== 'touch') return;
    const { row } = k.wing.pose, S = PARTS.SKIN; for (const d of r.draws) if (d.name === 'foot-wing') world &&= !d.band;
    if (o.halted) { if (was) for (let i = 0; i < POINTS * 4; i++) if (i % 4 < 3) paused = Math.max(paused, Math.abs(row[i] - was[i])); was = Float32Array.from(row); }
    if (foot.mode === 'walk' && foot.since > 3 && !moved) { moved = Math.hypot(foot.pos.x - k.hangs.x, foot.pos.z - k.hangs.z) / o.service.S.k; for (let i = 0; i < POINTS; i++) { const y = row[i * 4 + 1] + STANDS; if (i < S) cloths = Math.max(cloths, y); else high = Math.max(high, y); } }
    const h = [k.hangs.x / o.service.S.k, k.hangs.y, k.hangs.z / o.service.S.k]; if (!o.halted) went.push(h); if (went.length > 4) { const [p, q, s] = went.slice(-3); leap = Math.max(leap, Math.hypot(...p.map((x, i) => x - 2 * q[i] + s[i]))); }
  });
  check('who has landed and walked off leaves nothing standing in the air: lines, links, risers and slider lie', high < 0.45 && cloths < 1.1 && moved > 2, `${num(moved, 1)} m away nothing is higher over the ground than ${num(high)} m, the cloth ${num(cloths)}`);
  check('it lies in the world, where a house may stand before it', world && rows.filter((r) => r.mode === 'walk').every((r) => r.wing));
  check('while the game rests the cloth rests', was && paused === 0, `${num(paused * 1000, 1)} mm in 60 pictures`);
  check('it goes along with him who runs it out and comes to rest without a jerk', leap < 0.008, `its way changes by at most ${num(leap * 1000, 1)} mm from one picture to the next`);
});

await about('gone', async () => {
  // Nothing vanishes from one picture to the next.
  let touch = null; const step = (rows, from) => { let m = 0; for (let i = 1; i < rows.length; i++) if (rows[i].t > from) m = Math.max(m, rows[i - 1].share - rows[i].share); return m; }, share = (r, k) => { r.share = k.shown; };
  const j = await worn({ ...FIELD, aspect: 32 / 9, script: jump((o) => { const { foot } = o; if (foot.mode === 'walk' && foot.since > 3 && !o.j) { o.j = o.t; o.press('j'); } if (o.j && o.t > o.j + 1.5) o.over = true; }) }, share), calls = j.rows.filter((r) => r.mode === 'rise');
  check('J beside the lying cloth: it goes on lying there', calls.length > 30 && calls.every((r) => r.share === 1 && r.wing), `${calls.length} pictures`);
  const e = await worn({ ...FIELD, aspect: 32 / 9, script: jump((o) => { const { foot } = o; if (foot.mode === 'canopy' && foot.since > 5 && !o.j) { o.j = o.t; o.press('escape'); } if (o.j && o.t > o.j + 1) o.over = true; }) }, share);
  check('Escape under the open wing: it goes within a third of a second, not at once', step(e.rows, 0) < 0.1 && e.rows.at(-1).share === 0, `at most ${num(100 * step(e.rows, 0), 0)} % of it from one picture to the next`);
  let far = 0; const w = await worn({ ...FIELD, aspect: 32 / 9, script: jump((o) => { const { foot, service } = o; for (const v of foot.events) if (v.type === 'touch') touch = v; if (foot.mode === 'walk') { o.hold('w'); o.hold('shift'); service.body.x += 0.25 * service.S.k; } if (touch && Math.hypot(foot.pos.x - touch.x, foot.pos.z - touch.z) / service.S.k > 170) o.over = true; }) }, (r, k, o) => { share(r, k); if (r.share === 1 && touch) far = Math.hypot(o.foot.pos.x - touch.x, o.foot.pos.z - touch.z) / o.service.S.k; });
  check('who walks away sees it until it is small, and then it fades', far > 100 && step(w.rows, 0) < 0.1 && w.rows.at(-1).share === 0, `whole up to ${num(far, 0)} m`);
  // The film of the wing comes when the opening has long begun.
  const l = await worn({ ...FIELD, aspect: 32 / 9, script: jump((o) => { if (o.foot.mode === 'canopy' && o.foot.since > 1) o.over = true; }) }, share, { late: 6.2 }), first = l.rows.filter((r) => r.share > 0)[0];
  check('a wing that comes too late for its beginning comes up within half a second, not at once', first && first.film > 0.5 && first.share < 0.1, first ? `first seen at ${num(first.film)} s of the film, ${num(100 * first.share, 0)} % of it` : 'never seen');
});

await about('roof', async () => {
  // Off a tower with the second parachute: the wing of the last flight stays where it is.
  const battery = town('battery', { land: () => 8 }), tower = battery.blocks.filter((b) => b.high > 150 && battery.inside(b.p, b.x, b.z))[0]; let again = null;
  const { rows } = await worn({ place: { x: tower.x, z: tower.z }, town: battery, land: () => 8, at: { alt: tower.topY + 900, speed: 90 }, sec: 150, script: jump((o) => { const { foot, service } = o, { S } = service; if (foot.mode === 'canopy' && !o.set) { o.set = true; Object.assign(service.c, { x: (tower.x - S.base.x) / S.k, z: (tower.z - S.base.z) / S.k, y: tower.topY + 12, vx: 0, vz: 0, vy: -2 }); } if (foot.mode === 'walk' && !again) o.hold('w'); if (foot.events.some((e) => e.again)) again = o.t; if (again && foot.mode === 'canopy' && foot.since > 0.5) o.over = true; }) }, (r, k) => { r.where = k.place; });
  const falls = rows.filter((r) => again && r.t > again && r.mode === 'fall'), opens = rows.filter((r) => again && r.t > again && r.mode === 'open');
  check('off a high roof nobody has the finished wing of his last flight over him', falls.length > 10 && falls.every((r) => !r.wing || r.where === 'ground') && opens[0]?.film < 0.1 && opens.every((r) => r.where === 'air'), `${falls.length} pictures of falling, the wing ${[...new Set(falls.map((r) => (r.wing ? r.where : 'packed')))]}, then the film from ${num(opens[0]?.film)} s`);
});

await about('file', async () => {
  asked.fails = true; asked.wing = 0; let space = null, thrown = null;
  await worn({ ...FIELD, at: { agl: 1500 }, sec: 60, script: jump((o) => { if (o.c && space == null) space = o.t; if (o.foot.mode === 'canopy' && o.foot.since > 6) o.over = true; }) }, (r) => { if (r.events.some((e) => e.type === 'throw')) thrown ??= r.t; }); asked.fails = false;
  check('a file that does not come is asked for again, and nobody waits six seconds for a wing there will not be', asked.wing >= 2 && thrown - space < 0.6, `asked for ${asked.wing} times, thrown ${num(thrown - space)} s after Space`);
});

await about('who pays', async () => {
  const seat = read('components/fly/finish/cockpit/mounts.jsx').match(/}, (-49\.\d+)\)/)?.[1] ?? read('components/fly/finish/cockpit/mounts.jsx').match(/-49\.\d+/)?.[0], mine = read('components/fly/finish/foot/Kit.jsx').match(/}, (-\d+\.\d+)\)/)?.[1];
  check('the kit asks for the door of the cabin after the seat has emptied it, and before anything is drawn', Number(mine) > Number(seat) && Number(mine) < -40, `${seat}, then ${mine}`);
  const seen = new Set(), walk = (f) => { if (seen.has(f)) return; seen.add(f); for (const [, p] of read(f).matchAll(/^import[^'\n]*'(\.[^']+)'/gm)) { const q = new URL(p, `file:///${f}`).pathname.slice(1); try { read(q); walk(q); } catch { /* not a file of ours */ } } };
  walk('lib/fly/finish/foot/service.js'); walk('lib/fly/finish/foot/hands.js'); const kit = [...seen].filter((f) => /finish\/foot\/kit\//.test(f));
  check('what everybody loads after twelve seconds of flight brings nothing of the kit', seen.size > 10 && kit.length === 0, `${seen.size} files${kit.length ? `, with ${kit}` : ''}`);
});
void HANGS; void RINGS; void TRUNK; void bone;
process.exit(process.exitCode ?? 0);
