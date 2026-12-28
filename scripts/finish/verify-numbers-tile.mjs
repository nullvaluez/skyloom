/** FINISH_NUMBERS on its way: the worker of HOMES asks the open shelf beside its map, and builds today's homes when it does not answer; the engine asks again and never changes a house in sight. The invented town of _numbers-town.mjs, no line, no browser. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);
let bad = 0; const check = (name, ok, detail = '') => { if (!ok) bad++; process.exitCode = bad ? 1 : 0; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); };
const town = await import('./_numbers-town.mjs'), { X, Y, T, special } = town, SIDE = 2048, PAD = 32, AT = 256;

// ---- a worker's world: its line, its stores, its canvas ----
const asked = [], stores = new Map(), pictures = [0, 1].map((i) => town.photograph(i, SIDE, PAD)), release = { buildings: town.pack({ [`${X}/${Y}`]: town.buildingTile(0), [`${X + 1}/${Y}`]: town.buildingTile(1) }), addresses: town.pack({ [`${X}/${Y}`]: town.addressTile(0), [`${X + 1}/${Y}`]: town.addressTile(1) }) }, onShelf = town.shelf({ '2026-12-16.0': release }), oddShelf = town.shelf({ '2027-03-17.0': { ...release, buildings: town.pack({ [`${X}/${Y}`]: town.encode({ building: [{ type: 3, props: { id: 'odd' }, geometry: [13], rings: [] }] }) }) } }); // a release with a word in it that nobody knows
let shelf = 'well', clock = 0, hurry = 1; const now = Date.now, real = performance.now.bind(performance); Date.now = () => now() + clock; performance.now = () => real() * hurry;
globalThis.fetch = async (url, how = {}) => {
  asked.push(url);
  if (url.includes('overturemaps')) { if (shelf === 'down') throw new TypeError('Failed to fetch'); if (shelf === 'hangs') return new Promise(() => {}); return (shelf === 'odd' ? oddShelf : onShelf)(url, how); }
  if (url.endsWith('/planet')) return Response.json({ tiles: ['https://map.invalid/{z}/{x}/{y}'] });
  const [, kind, z, a, b] = /https:\/\/(\w+)\.invalid\/(\d+)\/(\d+)\/(\d+)/.exec(url); void z;
  if (kind === 'photo') return new Response(`${b}/${a}`); // {z}/{y}/{x}
  return (+b === Y && (+a === X || +a === X + 1)) ? new Response(town.mapTile(a - X)) : new Response(null, { status: 404 });
};
globalThis.caches = { open: async (name) => { const m = stores.get(name) ?? stores.set(name, new Map()).get(name); return { match: async (k) => { const r = m.get(String(k)); return r && new Response(r.b.slice(0), { headers: r.h }); }, put: async (k, r) => { m.set(String(k), { b: await r.arrayBuffer(), h: Object.fromEntries(r.headers) }); }, keys: async () => [...m.keys()], delete: async (k) => m.delete(String(k)) }; } };
globalThis.createImageBitmap = async (blob) => { const [x, y] = (await blob.text()).split('/').map(Number); return { x: x - X * 8, y: y - Y * 8, close() {} }; };
globalThis.OffscreenCanvas = class { getContext() { let q = null; return { drawImage: (image) => { q = image; }, getImageData: () => { const data = new Uint8ClampedArray(AT * AT * 4), i = q.x > 7 ? 1 : 0, W = SIDE + 2 * PAD; for (let r = 0; r < AT; r++) for (let c = 0; c < AT; c++) { const x = (q.x - 8 * i) * AT + PAD + c, y = q.y * AT + PAD + r; if (x >= 0 && y >= 0 && x < W && y < W) data.set(pictures[i].subarray((y * W + x) * 4, (y * W + x) * 4 + 4), (r * AT + c) * 4); } return { data }; } }; } };
const answers = []; globalThis.self = globalThis; globalThis.postMessage = (data, transfer = []) => { const copy = structuredClone(data, { transfer }); if (!copy.step) answers.shift()?.(copy); }; // a buffer handed over twice throws here as it does there
await import('../../lib/fly/finish/homes/homes.worker.js');
const PATIENCE = 90000; // ms: a worker that never answers is a fault, not a reason to wait for ever
const ask = (i, more = {}) => new Promise((done) => { answers.push(done); setTimeout(() => done({ n: 0, stats: { truth: 'no answer at all' } }), PATIENCE).unref(); asked.length = 0; globalThis.onmessage({ data: { id: `${X + i}/${Y}`, x: X + i, y: Y, photo: 'https://photo.invalid/{z}/{y}/{x}', blocks: 8, first: false, patient: false, ...more } }); }), toShelf = () => asked.filter((u) => u.includes('overturemaps')).length;
const HIDE = [[special.hidden.x / T, special.hidden.y / T]], TRUTH = { signs: true, hide: [], must: false }, same = (a, b) => a.n === b.n && ['rows', 'kept', 'cells', 'lawns'].every((k) => Buffer.compare(Buffer.from(a[k].buffer), Buffer.from(b[k].buffer)) === 0);

const plain = await ask(0);
check('without FINISH_NUMBERS nobody asks the shelf and the answer brings nothing new', plain.n > 60 && !toShelf() && !('truth' in plain.stats) && !plain.signs && !plain.told, `${plain.n} homes, ${toShelf()} questions`);
const first = await ask(0, { truth: { ...TRUTH, hide: HIDE } }), steps = toShelf();
check('with it the true homes come, their numbers and what is written on them', first.stats.truth === 'here' && first.n > plain.n && first.told.n > 100 && first.signs.rows.length === first.signs.from[64] * first.signs.words && first.plates.from[64] > 100 && first.streets.of.length > 5 && !same(first, plain), `${first.n} homes for ${plain.n}, ${first.told.n} numbers, ${first.signs.from[64]} lines, ${steps} questions`);
check('a hidden house is in none of it', !first.told.number.includes(String(special.hidden.nr)) && first.told.number.includes('444'));
{ // the halls are asked with the names of the map's own homes, or each house the map knows is drawn once more as a hall
  const { solid } = first.halls, within = (k, x, y) => { const [cx, cy, w, d, , fx, fy] = first.kept.subarray(k * 8, k * 8 + 7), a = (x - cx) * T, b = (y - cy) * T; return Math.abs(a * fy - b * fx) < w && Math.abs(a * fx + b * fy) < d; }; let twice = 0;
  for (let i = 0; i < solid.length; i += 4) for (let k = 0; k < first.n; k++) if (within(k, solid[i], solid[i + 1])) twice++;
  check('no hall stands on a home', solid.length > 4 && twice === 0, `${solid.length / 4} columns of halls, ${twice} on homes`);
}
const kept = await ask(0, { truth: TRUTH, roofs: true });
check('a tile that came once is not asked for again', toShelf() === 0 && kept.stats.truth === 'here' && kept.told.number.includes(String(special.hidden.nr)));
shelf = 'down'; const away = await ask(1, { truth: TRUTH }), today = await ask(1);
check("when the shelf does not answer today's homes stand, to the byte, and the answer says so", away.stats.truth === 'failed' && same(away, today) && !away.signs && !away.told, `${away.n} homes`);
const again = await ask(1, { patient: true, truth: { ...TRUTH, must: true } });
check('who waits only for the open data hears that they are not there, without building anew', again.error === 'truth' && !again.rows);
shelf = 'hangs'; clock += 61e3; hurry = 40; const late = await ask(1, { first: true, truth: TRUTH }); hurry = 1;
check('the first picture does not wait for a shelf that hangs', late.stats.truth === 'late' && same(late, today), late.stats.truth);
hurry = 40; const flight = await ask(1, { truth: TRUTH }); hurry = 1;
check('nor does a tile in flight, once its photograph is here', flight.stats.truth === 'late' && same(flight, today), flight.stats.truth);
clock += 101 * 86400e3; shelf = 'odd'; const odd = await ask(0, { truth: TRUTH }), oddly = await ask(0, { patient: true, truth: { ...TRUTH, must: true } }); shelf = 'well';
check("when nobody can read what the open data say, today's homes stand, to the byte, and nobody blames the shelf", odd.stats.truth === 'failed' && !odd.stats.away && !!odd.stats.unread && same(odd, plain) && !odd.signs && oddly.error === 'truth' && !oddly.stats.away, `${odd.stats.unread}; ${odd.n} homes`);
check('while the answer of a shelf that is down blames it', away.stats.away === true && again.stats.away === true);

// ---- what the page and the worker load ----
{
  const mounts = fs.readFileSync(new URL('../../components/fly/finish/numbers/mounts.jsx', import.meta.url), 'utf8'), fixed = [...mounts.matchAll(/^import [^\n]*from '([^']+)'/gm)].map((q) => q[1]); check('with the switch off the page loads nothing of the signs', !fixed.some((p) => /numbers|Signs/.test(p)) && /import\('\.\/Signs'\)/.test(mounts), fixed.join(', '));
  const root = new URL('../../lib/fly/finish/', import.meta.url), walk = (url, seen = new Set(), packages = new Set()) => { const u = [url.href, `${url.href}.js`].find((q) => fs.existsSync(new URL(q)) && fs.statSync(new URL(q)).isFile()); if (!u || seen.has(u)) return { seen, packages }; seen.add(u); for (const [, p] of fs.readFileSync(new URL(u), 'utf8').matchAll(/^(?:import\s+|(?:import|export)\s[^'"\n]*\sfrom\s+)['"]([^'"]+)['"]/gm)) if (p.startsWith('.')) walk(new URL(p, u), seen, packages); else packages.add(p); return { seen, packages }; };
  const old = walk(new URL('homes/homes.worker.js', root)), ours = walk(new URL('numbers/tile.js', root));
  check('the code of the open data comes with the first question, not before', ![...old.seen].some((u) => u.includes('/finish/numbers/')) && ours.seen.size > 9, `${[...ours.seen].filter((u) => u.includes('/numbers/')).length} files of its own`);
  check('and it needs neither three nor a store', [...ours.packages].every((p) => ['@mapbox/vector-tile', 'pbf', 'earcut'].includes(p)), [...ours.packages].join(', '));
}

// ---- the engine: asks, keeps, asks again ----
{
  const posted = []; globalThis.Worker = class { postMessage(q) { posted.push([this, structuredClone(q)]); } terminate() {} };
  const { HomesEngine, REACH } = await import('../../lib/fly/finish/homes/homes-engine.js'), S = (2 * Math.PI * 6378137) / 2 ** 14, k = 1.31, own = `${X}/${Y}`, x = (X + 0.5 - 8192) * S, z = (Y + 0.9 - 8192) * S, truth = { signs: true, hidden: (tx, ty) => (`${tx}/${ty}` === own ? HIDE : []) };
  const props = new Map(), renderer = { properties: { get: (o) => props.get(o) ?? props.set(o, {}).get(o) }, initTexture() {}, copyTextureToTexture() {} }, made = (says, missing = 0) => ({ ...structuredClone(says === 'here' ? kept : plain), stats: { asked: 0, pages: 90, missing, truth: says } });
  const fly = (e, now, south = 0, look = 0, more = {}) => { e.update({ x, z: z + south * S, vx: 0, vz: 0, heading: 0, look, k, agl: 60, now, dt: 0.016, photo: 'p', truth, roofs: true, ...more }); e.upload(renderer, true); };
  const answer = (says) => { const list = posted.splice(0); for (const [w, q] of list) w.onmessage({ data: q.id !== own ? { id: q.id, none: true, stats: { asked: 0 } } : says === 'error' || says === 'away' ? { id: q.id, error: 'truth', stats: { asked: 0, away: says === 'away' } } : { ...made(says), id: q.id } }); return list.map(([, q]) => q).filter((q) => q.id === own); };
  const settle = (e, says) => { let mine = []; for (let i = 0; i < 40; i++) { fly(e, 1 + i * 0.01); mine = mine.concat(answer(says)); } return mine; };
  const off = new HomesEngine(); for (let i = 0; i < 30; i++) { fly(off, 1 + i * 0.01, 0, 0, { truth: null }); if (posted.some(([, q]) => q.id === own)) break; answer('here'); }
  const { x: _x, ...rest } = posted.find(([, q]) => q.id === own)[1]; void _x; check('without FINISH_NUMBERS the question is the one of today', Object.keys(rest).join() === 'id,y,photo,blocks,first,patient,near', Object.keys(rest).join()); posted.length = 0;

  { const w = new HomesEngine(), list = [[0.5, 0.5, { storeys: 1 }]], tells = { ...truth, known: (tx, ty) => (`${tx}/${ty}` === own ? list : []) }; let mine = null, others = 0; for (let i = 0; i < 30; i++) { fly(w, 1 + i * 0.01, 0, 0, { truth: tells }); for (const [, v] of posted) if (v.id === own) mine = v; else if ('known' in v.truth) others++; answer('here'); }
    check('what is known of a house goes with the question for its tile and with no other', JSON.stringify(mine?.truth.known) === JSON.stringify(list) && others === 0); }
  const e = new HomesEngine(), [q] = settle(e, 'late'), stands = e.tiles.get(own);
  check('the question says what is hidden in this tile and in no other', JSON.stringify(q.truth) === JSON.stringify({ signs: true, hide: HIDE, must: false }));
  fly(e, 8); const early = posted.length; fly(e, 10); const redo = answer('here')[0];
  check('homes the open data were late for are asked for once more, and only for those', stands.draft === 'truth' && early === 0 && redo?.truth.must === true && redo.patient === true);
  fly(e, 11); const inSight = e.tiles.get(own) === stands; fly(e, 12, -2.5, Math.PI); const behindOnly = e.tiles.get(own) === stands; fly(e, 13, -2.5); const fresh = e.tiles.get(own);
  check('no house changes in sight, nor where the camera looks; behind both the true ones take their place', inSight && behindOnly && fresh !== stands && fresh.state === 'live' && !fresh.draft && !!fresh.told);

  const f = new HomesEngine(); settle(f, 'failed'); fly(f, 20); const soon = posted.length; fly(f, 70); const later = answer('error').length; fly(f, 90); const hammer = posted.length; fly(f, 140); const third = answer('error').length;
  check('a shelf that did not answer is left alone for a minute', f.tiles.get(own).failed === true && soon === 0 && later === 1 && hammer === 0 && third === 1, `${soon} ${later} ${hammer} ${third}`);
  { // A shelf that is silent for a while: one tile asks for all, each time later, and no tile is given up for it.
    const g = new HomesEngine(); posted.length = 0; fly(g, 1); for (const [w, v] of posted.splice(0)) w.onmessage({ data: v.id === own ? { ...made('failed'), id: v.id, stats: { ...made('failed').stats, away: true } } : { id: v.id, none: true, stats: { asked: 0 } } }); settle(g, 'away');
    const stands = g.tiles.get(own), when = [], asks = []; for (let now = 2; now < 1400 && stands.draft; now += 1) { fly(g, now); if (posted.some(([, v]) => v.id === own)) { when.push(now); answer(now < 900 ? 'away' : 'here'); asks.push(stands.asks); } if (stands.redo?.rows) break; }
    const gaps = when.slice(1).map((v, i) => v - when[i]); check('a shelf that is silent for a quarter of an hour is asked again, by one tile and each time later, until it speaks', when.length === 4 && gaps.every((v, i) => !i || v >= gaps[i - 1]) && when[0] > 60 && gaps.at(-1) > 200 && !!stands.redo?.rows && g.shut === null && asks.every((n) => n <= 1), `asked at ${when.join(' ')} s, tries used ${asks.join(' ')}`);
    const h = new HomesEngine(); posted.length = 0; settle(h, 'rests'); const t = h.tiles.get(own); fly(h, 6); const soon = posted.length; fly(h, 11); check('a worker that left the shelf alone is no answer of the shelf: the tile is asked for soon', t.failed === false && h.shut === null && soon === 0 && answer('here').length === 1); }
  const c = new HomesEngine(), behind = (now) => fly(c, now, 0, 0, { curtain: true }); behind(1); answer('late'); behind(1.1); const atOnce = posted.filter(([, v]) => v.id === own).length; answer('here'); behind(1.2); const open = c.tiles.get(own); const d = new HomesEngine(); posted.length = 0; fly(d, 1, 0, 0, { curtain: true }); answer('failed'); fly(d, 1.1, 0, 0, { curtain: true });
  check('behind the curtain the late ones come at once, and nobody runs against a closed shelf', atOnce === 1 && !!open && !open.draft && open.state === 'live' && !posted.some(([, v]) => v.id === own));

  const p = new HomesEngine(); posted.length = 0; fly(p, 1, 0, 0, { curtain: true }); for (const [w, v] of posted.splice(0)) w.onmessage({ data: v.id === own ? { ...made('failed', 40), id: v.id } : { id: v.id, none: true, stats: { asked: 0 } } }); fly(p, 1.1, 0, 0, { curtain: true });
  check('homes by rule, for a photograph that was late, give way at once behind the curtain, whatever the shelf does', p.tiles.get(own).draft === 'photo' && posted.some(([, v]) => v.id === own && !v.truth.must));

  // The list of what is written: whole cells within reach, each row with the slot of its tile.
  const level = { room: (n) => (level.a = new Uint32Array(n * 8)), write: (n) => { level.n = n; } }, wx = (X - 8192) * S, wz = (Y - 8192) * S, px = wx + 0.3 * S, pz = wz + 0.42 * S, slot = e.slots.indexOf(fresh), rows = fresh.signs.rows; e.written('signs', px, pz, k, 200, level);
  const cell = S / 8, within = (list, words, reach, at = (i) => [list[i] - slot, list[i + 1]]) => { let n = 0; for (let i = 0; i < list.length; i += words) { const [u, v] = at(i), cx = (Math.floor(u * 8) + 0.5) * cell, cz = (Math.floor(v * 8) + 0.5) * cell; if (Math.hypot(Math.max(0, Math.abs(px - wx - cx) - cell / 2), Math.max(0, Math.abs(pz - wz - cz) - cell / 2)) < (reach + 45) * k) n++; } return n; }, want = within(rows, 8, 200, (i) => [(rows[i] & 65535) / 65536, (rows[i] >>> 16) / 65536]);
  check('the list of what is written holds the cells within reach, and is written again only when one has moved on', level.n === want && want > 0 && want < rows.length / 8 && (level.a[1] >>> 16 & 255) === slot && (fresh.plates.rows[1] >>> 16 & 255) === slot && (level.n = -1, e.written('signs', px + 20, pz, k, 200, level), level.n === -1) && (e.written('signs', px + 80, pz, k, 200, level), level.n > 0), `${want} of ${rows.length / 8}`);

  const lists = REACH.things.map(() => ({ room: (n) => new Float32Array(n * 4), write(n) { this.n = n; } })); e.things(px, pz, k, lists);
  check('what stands round the homes is listed as far as ever', lists.every((l, i) => l.n > 0 && l.n === within(fresh.things.rows, 4, REACH.things[i])) && lists[0].n < lists[1].n, lists.map((l) => l.n).join(' '));

  // Somebody lands on a roof (finish/foot/surface.js): then a house is what it is made of (homes/solids.js). For everybody else it is the round column it was.
  const { roofOf } = await import('../../lib/fly/finish/foot/surface.js'), round = [], boxed = []; e.collect(round, px, pz, 500, -Infinity, () => 100); e.feet = true; e.collect(boxed, px, pz, 500, -Infinity, () => 100);
  const place = (h) => [wx + (h.x / T) * S, wz + (h.y / T) * S], [hx, hz] = place(special.pair[0]), parts = boxed.filter((q) => Math.hypot(q.x - hx, q.z - hz) < 13 * k), was = round.find((q) => Math.hypot(q.x - hx, q.z - hz) < 3), roof = parts.sort((a, b) => b.topY - a.topY)[0], { box } = roof ?? {};
  check('today every house is a round column', round.length > 20 && round.every((q) => Object.keys(q).join() === 'x,z,topY,r'), `${round.length}`);
  check('for feet it has walls and a roof, floors and wings', parts.length > 1 && Math.abs(roof.topY - was.topY) < 0.4 && Math.abs(Math.abs(box.ux) - 1) < 0.01 && box.hw / k < 7.4 && box.hd / k < 5.4 && box.eave > 102 && box.eave < roof.topY && roofOf(roof, roof.x, roof.z, k) === roof.topY && roofOf(roof, roof.x + roof.r, roof.z, k) === -Infinity, `${parts.length} pieces, the highest ${(2 * box.hw / k).toFixed(1)} x ${(2 * box.hd / k).toFixed(1)} m, eaves ${(box.eave - 100).toFixed(1)}, ridge ${(roof.topY - 100).toFixed(1)}`);
  assert.ok(e.slots.filter(Boolean).length === 1);
}
process.exit(process.exitCode ?? 0); // a shelf that hangs keeps a promise open
