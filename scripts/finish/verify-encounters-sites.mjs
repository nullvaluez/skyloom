/** FINISH_ENCOUNTERS: the waters of lib/fly/finish/encounters/sites.js and what goes on there when (events.js). The boat has open water from end to end, nobody lands or races through the lights, and the clock of the place decides.
 *      node scripts/finish/verify-encounters-sites.mjs            --air=lat,lon says what flies near a place that is not in the list */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);
const { NEAR_KM, SEEN, SITES, meetOf, siteNear } = await import('../../lib/fly/finish/encounters/sites.js'), { EVERY, SHOWS, chance, fadeOf, fitFor, turnAt } = await import('../../lib/fly/finish/encounters/events.js');
const { OPERATIONS_AIRPORTS } = await import('../../lib/fly/operations-airports.js'), { unpackCourse } = await import('../../lib/fly/finish/game/course.js'), { localClockAt, sunElevationDeg } = await import('../../lib/fly/airport-watch-sky.mjs');
let bad = 0; const check = (name, test) => { try { const say = test(); console.log(`PASS  ${name}${say ? `: ${say}` : ''}`); } catch (e) { bad++; console.log(`FAIL  ${name}: ${e.message.split('\n')[0]}`); } };
const RAD = Math.PI / 180, R = 6371008, root = new URL('../../', import.meta.url), json = (f) => JSON.parse(fs.readFileSync(new URL(f, root), 'utf8'));
/** Metres east and north of a place. */
const from = ([lat, lon], a, b) => [(b - lon) * RAD * R * Math.cos(lat * RAD), (a - lat) * RAD * R];

// Water: the track of 1,170 m and what follows on it, the hull and those that swim beside it, and what lies under the lights, on masks of 1,600 m round every place (waters-mask.mjs).
const WATERS = json('scripts/finish/fixtures/waters.json'), LONG = 585;
/** Is there water with nothing over it, so many metres east and south of the middle? Beyond the mask nobody knows, so there is none. */
function waters(site) {
  const kept = WATERS.places[site.id]; assert.ok(kept, `${site.id}: not in waters.json`); const { cell, side } = WATERS, mask = Buffer.from(kept.mask, 'base64'), [e, n] = from(kept.at, ...site.at); assert.equal(mask.length, (side * side) / 8, site.id);
  return (east, south) => { const x = Math.floor((east + e) / cell) + side / 2, y = Math.floor((south - n) / cell) + side / 2, i = y * side + x; return x >= 0 && y >= 0 && x < side && y < side && ((mask[i >> 3] >> (7 - (i & 7))) & 1) === 1; };
}
check('the boat and those beside it have open water from end to end, and nothing over it', () => SITES.filter((s) => s.route).map((site) => {
  const wet = waters(site), h = site.heading * RAD, s = Math.sin(h), c = Math.cos(h); for (let a = -LONG - 160; a <= LONG + 160; a += 5) for (let b = -60; b <= 60; b += 5) assert.ok(wet(s * a + c * b, s * b - c * a), `${site.id}: no open water ${a} m along, ${b} m beside`); // to both sides alike: every other turn it steams the other way
  return `${site.id} on ${site.heading} degrees, next bridge or pier ${WATERS.places[site.id].bridges ?? 'over 800'} m off`;
}).join('; '));
check('under the lights there is water', () => SITES.filter((s) => s.air).map((site) => {
  const wet = waters(site), share = (R) => { let n = 0, w = 0; for (let x = -R; x <= R; x += 5) for (let y = -R; y <= R; y += 5) if (x * x + y * y <= R * R) { n++; if (wet(x, y)) w++; } return w / n; }, near = share(130), wide = share(270);
  assert.ok(near >= 0.98 && wide >= 0.8, `${site.id}: ${near.toFixed(3)} of 130 m and ${wide.toFixed(3)} of 270 m are water`); return `${site.id} ${near.toFixed(2)} ${wide.toFixed(2)}`;
}).join(', '));

// Air: the lights stand up to 351 m high and 375 m to every side (verify-encounters-lights.mjs).
const HIGH = 351, WIDE = 375, runways = () => { const list = [], dir = new URL('public/data/runways/v1/regions/', root); for (const f of fs.readdirSync(dir)) if (f.endsWith('.json')) list.push(...JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8')).airports); return [...list, ...OPERATIONS_AIRPORTS]; };
/** Who comes nearest: on an approach of three degrees or a climb as steep, and on a course. */
function flies(at, all) {
  const near = []; for (const a of all) for (const [p, q] of [[a.a, a.b], [a.b, a.a]]) {
    if (Math.abs(p.lat - at[0]) > 0.35 || Math.abs(p.lon - at[1]) > 0.6) continue; const [x, y] = from([p.lat, p.lon], q.lat, q.lon), l = Math.hypot(x, y) || 1, [dx, dy] = from([p.lat, p.lon], ...at), out = -(dx * x + dy * y) / l, beside = Math.abs(dx * y - dy * x) / l; // out: metres before the threshold
    if (out < -l - 500) continue; const s = Math.max(0, out), high = s * Math.tan(3 * RAD), clear = beside > WIDE + 650 + 0.15 * s || high > HIGH + 300; near.push({ what: `${a.id} ${Math.round(s)} m out, ${Math.round(beside)} m beside`, clear, by: beside + high });
  }
  for (const f of fs.readdirSync(new URL('lib/fly/finish/game/courses/', root))) { const c = unpackCourse(json(`lib/fly/finish/game/courses/${f}`)), [ox, oy] = from(at, ...c.origin); let d = Infinity; for (let i = 0; i < c.line.count; i++) d = Math.min(d, Math.hypot(ox + c.line.points[i * 3], oy - c.line.points[i * 3 + 2])); if (d < 9000) near.push({ what: `course ${c.id} ${Math.round(d)} m`, clear: d > WIDE + 500, by: d }); }
  return near.sort((a, b) => a.by - b.by);
}
const every = runways(), ask = process.argv.find((a) => a.startsWith('--air=')); if (ask) { for (const at of ask.slice(6).split('|')) { const n = flies(at.split(',').map(Number), every), no = n.filter((v) => !v.clear); console.log(at, no.length ? 'NOT FREE' : 'free', (no.length ? no : n).slice(0, 3).map((v) => v.what).join('; ')); } process.exit(0); }
check('nobody lands, takes off or races through the lights', () => { assert.ok(every.length > 5000, `${every.length} runways`); return SITES.filter((s) => s.air).map((site) => { const n = flies(site.at, every), no = n.find((v) => !v.clear); assert.ok(!no, `${site.id}: ${no?.what}`); return `${site.id}: ${n.slice(0, 2).map((v) => v.what).join(', ')}`; }).join('; '); });
check('and a place where that is not so is seen as such', () => { assert.ok(flies([40.706, -74.0225], every).some((v) => !v.clear)); assert.ok(flies([40.077, -83.115], every).some((v) => !v.clear), 'before the runway of KOSU'); });

// When: by the clock, the calendar and the sun of the place.
const site = SITES[0], clock = (s, at = site) => { const [lat, lon] = at.at; return { ahead: localClockAt(lat, lon, s).offsetH, sunAt: (ms) => sunElevationDeg(lat, lon, ms) }; }, local = (text, at = site) => { const guess = Date.parse(`${text}Z`); return guess - localClockAt(...at.at, guess - localClockAt(...at.at, guess).offsetH * 3600e3).offsetH * 3600e3; }, on = (text, more = {}, at = site) => { const ms = local(text, at); return turnAt({ ...at, ...more.site }, ms, { ...clock(ms, at), ...more }); };
const held = (day, hours, kind, more) => { let n = 0; for (const h of hours) for (let m = 0; m < 60; m += 20) if (on(`${day}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:30`, more)?.kind === kind) n++; return n; };
check('the lights fly on Fridays, Saturdays and feast days after dark, all year, and in June not before the sun has gone', () => {
  let friday = 0, monday = 0, june = 0, light = 0; for (let w = 0; w < 26; w++) { const d = new Date(Date.UTC(2026, 9, 2 + 7 * w)).toISOString().slice(0, 10), m = new Date(Date.UTC(2026, 9, 5 + 7 * w)).toISOString().slice(0, 10); friday += held(d, [20, 21, 22], 'lights'); if (m !== '2026-12-28') monday += held(m, [20, 21, 22], 'lights'); }
  for (const d of ['2027-06-04', '2027-06-11', '2027-06-18', '2027-06-25']) { june += held(d, [22], 'lights'); light += held(d, [20], 'lights'); } assert.equal(monday, 0); assert.equal(light, 0); for (const d of ['2026-12-26', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01']) assert.equal(held(d, [20, 21, 22], 'lights'), 9, d); assert.equal(held('2028-07-04', [21, 22], 'lights'), 4); for (const d of ['2026-12-24', '2027-01-04', '2027-07-05']) assert.equal(held(d, [20, 21, 22], 'lights'), 0, d); assert.ok(june > 4, `${june} in June`); assert.ok(friday > 0.6 * 26 * 9 && friday < 0.9 * 26 * 9, `${friday}`); return `${Math.round((100 * friday) / (26 * 9))} % of the turns, some evenings are quiet`; });
check('the salute at weekends and on feast days round noon, the parade on evenings from the 6th to the 30th of December', () => { let s = 0, p = 0; for (const d of ['2026-12-05', '2026-12-06', '2026-12-12', '2027-07-03']) s += held(d, [11, 12, 13, 14, 15], 'salute'); assert.ok(s > 20, `${s}`); assert.equal(held('2026-12-09', [11, 12, 13, 14, 15], 'salute'), 0); for (const d of ['2026-12-29', '2026-12-31', '2027-01-01']) assert.equal(held(d, [11, 12, 13, 14, 15], 'salute'), 15, d); for (const d of ['2026-12-07', '2026-12-16', '2026-12-29']) p += held(d, [18, 19, 20], 'parade'); assert.ok(p > 10, `${p}`); assert.equal(held('2026-12-31', [18, 19, 20], 'parade'), 0); assert.equal(held('2026-11-30', [18, 19, 20], 'parade'), 0); });
check('the lights go before the parade, fireworks before both, and what is switched off does not come', () => { const day = '2026-12-11'; const slot = Array.from({ length: 9 }, (_, i) => `${day}T${20 + Math.floor(i / 3)}:${['00', '20', '40'][i % 3]}:40`).find((t) => on(t)?.kind === 'lights'); assert.ok(slot); assert.notEqual(on(slot, { can: { lights: false } })?.kind, 'lights'); assert.equal(on(slot, { fires: true }), null); assert.notEqual(on(slot, { site: { air: false } })?.kind, 'lights'); });
check('one turn lasts as long as it says, and its second one is the same wherever one comes from', () => { const day = '2026-12-12'; let t = null; for (let m = 0; m < 180 && !t; m += 20) { const ms = local(`${day}T20:00:01`) + m * 60e3, turn = turnAt(site, ms, clock(ms)); if (turn) t = turn; } assert.ok(t); for (const s of [0, 30, SHOWS.lights.lasts - 1]) assert.deepEqual(turnAt(site, t.at + s * 1000, clock(t.at)), t); assert.equal(turnAt(site, t.at + (SHOWS.lights.lasts + 1) * 1000, clock(t.at)), null); assert.ok(SHOWS.lights.lasts < EVERY && SHOWS.parade.lasts < EVERY); });
check('of a sky nobody knows, in rain, in mist or in a gale nothing goes on', () => { const good = { wind: 3, sees: 16000, wet: false }; assert.ok(fitFor('lights', good)); for (const no of [null, { ...good, wet: undefined }, { ...good, wet: true }, { ...good, sees: 3000 }, { ...good, sees: NaN }, { ...good, wind: 12 }, { ...good, wind: NaN }]) assert.ok(!fitFor('lights', no)); });
check('it comes and goes within seconds, and with the distance, without a jump', () => { let last = 0; for (let t = 0; t <= 168; t += 0.05) { const f = fadeOf(t, 168, 1, SEEN.lights); assert.ok(Math.abs(f - last) < 0.03); last = f; } assert.ok(last < 1e-3, `${last}`); assert.equal(fadeOf(60, 168, SEEN.lights[1], SEEN.lights), 0); assert.equal(fadeOf(60, 168, 2, SEEN.lights), 1); assert.ok(Math.max(...Object.values(SEEN).map((r) => r[1])) < NEAR_KM); });
check('a site is found from where it can be seen, and a page under review can ask for a second of a show', () => { assert.equal(siteNear(40.17, -83.0)?.id, 'oshaughnessy'); assert.equal(siteNear(39.9, -83.0), null); assert.deepEqual(meetOf('?meet=lights:92'), { kind: 'lights', t: 92 }); assert.deepEqual(meetOf('?meet=salute:run'), { kind: 'salute', t: null }); assert.equal(meetOf('?meet=storm:3'), null); assert.ok(chance('a') !== chance('b')); });
check('what the shows hang on the runtime nobody else uses', () => {
  const list = []; const walk = (dir) => { for (const e of fs.readdirSync(new URL(dir, root), { withFileTypes: true })) { const f = `${dir}${e.name}`; if (e.isDirectory()) walk(`${f}/`); else if (/\.(js|jsx|mjs)$/.test(e.name)) list.push(f); } }; for (const d of ['lib/fly/', 'components/fly/']) walk(d);
  const ours = (f) => /finish\/encounters\//.test(f), text = (f) => fs.readFileSync(new URL(f, root), 'utf8'), names = new Set(list.filter(ours).flatMap((f) => [...text(f).matchAll(/runtime\.(\w+) = /g)].map((m) => m[1]))); assert.ok(names.size, 'none is set');
  for (const f of list) if (!ours(f)) for (const n of names) assert.ok(!new RegExp(`runtime\\??\\.${n} = |delete runtime\\.${n}\\b`).test(text(f)), `${f} sets runtime.${n} too`); return [...names].join(', '); });
process.exitCode = bad ? 1 : 0;
