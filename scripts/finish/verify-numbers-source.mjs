/** Where the open data of FINISH_NUMBERS come from (lib/fly/finish/numbers/source.js, archive.js): the shelf in good and in bad times, on a small one made here. Nothing goes over a line. */
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);
const { pack, shelf } = await import('./_numbers-town.mjs'), { KNOWN, SHELF, STORE, createSource, trim } = await import('../../lib/fly/finish/numbers/source.js'), { openArchive, readDirectory, tileId } = await import('../../lib/fly/finish/numbers/archive.js');
let bad = 0; const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); };
const awake = setInterval(() => {}, 1000), DAY = 86400e3; // AbortSignal.timeout() keeps nobody awake

const file = (words) => pack(Object.fromEntries(Object.entries(words).map(([k, v]) => [k, Buffer.from(v)]))), text = (r) => (r?.bytes ? Buffer.from(r.bytes).toString() : null), more = { '3413/5192': 'c', '3414/5192': 'd', '3415/5192': 'e', '3416/5192': 'f' };
const NOV = '2026-11-18.0', DEC = '2026-12-16.0', JAN = '2027-01-20.0', MAY = '2027-05-19.0', nov = { addresses: file({ '3410/5192': 'old', '3411/5192': 'old east', ...more }) }, dec = { addresses: file({ '3410/5192': 'new', '3411/5192': 'new east', ...more }) }, jan = { addresses: file({ '3412/5192': 'january', '9000/6000': 'somebody' }) };
let releases = { [NOV]: nov, [DEC]: dec }, mode = 'well', clock = 1.8e12; const log = [];
let broken = 0; const hows = []; // how many answers come garbled, at their right length
const line = async (url, how = {}) => {
  log.push(url); hows.push(how); const silent = () => new Promise((_, no) => how.signal.addEventListener('abort', () => no(how.signal.reason))); if (how.signal?.aborted) throw how.signal.reason; if (mode === 'slow') await Promise.race([silent(), new Promise((q) => setTimeout(q, 150))]);
  if (mode === 'down') throw new TypeError('Failed to fetch'); if (mode === 'hangs' || (mode === 'list hangs' && url.includes('?prefix'))) return silent(); const res = shelf(releases)(url, how); if (!broken || !how.headers) return res;
  broken--; const b = new Uint8Array(await res.arrayBuffer()); for (let i = 0; i < b.length; i += 3) b[i] ^= 90; return new Response(b, { status: 206 });
};
/** The store of a browser: name -> answer. */
const box = () => { const m = new Map(); return { m, match: async (k) => { const r = m.get(String(k)); return r && new Response(r.b.slice(0), { headers: r.h }); }, put: async (k, r) => { const b = await r.arrayBuffer(), h = Object.fromEntries(r.headers); m.delete(String(k)); m.set(String(k), { b, h }); }, keys: async () => [...m.keys()], delete: async (k) => m.delete(String(k)) }; };
const store = box(), visit = (of = store, patience = 90) => createSource({ fetch: line, store: of, now: () => clock, patience }), asks = async (f) => { log.length = 0; const r = await f().then((v) => ({ v }), (e) => ({ e })); await new Promise((q) => setTimeout(q, 5)); return { ...r, n: log.length }; };

{ // ---- a day with a line ----
  const s = visit(), a = await asks(() => s.tile('addresses', 3410, 5192)), b = await asks(() => s.tile('addresses', 3411, 5192)), c = await asks(() => s.tile('addresses', 9000, 6000)), both = await asks(() => Promise.all([s.tile('addresses', 3413, 5192), s.tile('addresses', 3413, 5192)]));
  check('the newest release is looked up, and the first tile comes with four questions', text(a.v) === 'new' && a.v.from === DEC && a.n === 4, `${a.n} questions, release ${a.v?.from}`);
  check('its neighbour with one, a place nobody lives in with none', text(b.v) === 'new east' && b.n === 1 && c.v.bytes === null && c.n === 0);
  check('two who want one tile ask once', both.n === 1 && both.v.every((r) => text(r) === 'c'));
  const packed = store.m.get('https://open-homes.invalid/addresses/14/3410/5192'); check('it is kept as it lies on the shelf, packed', packed?.h['x-way'] === '2' && new Uint8Array(packed.b)[0] === 31 && packed.h['x-from'] === DEC);
  check('its directories are kept too: the next day a new tile costs one question', (await asks(() => visit().tile('addresses', 3416, 5192))).n === 1);
  const next = visit(), d = await asks(() => next.tile('addresses', 3410, 5192)), e = await asks(() => next.tile('addresses', 9000, 6000));
  check('the next day nothing is asked for again, not even what is not there', text(d.v) === 'new' && d.n === 0 && e.v.bytes === null && e.n === 0);
}
{ // ---- a line that is down, one that hangs ----
  mode = 'down'; const s = visit(), a = await asks(() => s.tile('addresses', 3410, 5192)), b = await asks(() => s.tile('addresses', 3414, 5192)), c = await asks(() => s.tile('addresses', 3415, 5192)); clock += 61e3; const d = await asks(() => s.tile('addresses', 3415, 5192));
  check('without a line one has what one had; the rest is asked for again after a minute, not sooner', text(a.v) === 'new' && !!b.e && b.n > 0 && !!c.e && c.n === 0 && !!d.e && d.n > 0, `${b.n} ${c.n} ${d.n}`);
  clock += 200 * DAY; const old = await asks(() => visit().tile('addresses', 3410, 5192)); check('and what one had is good at any age then', text(old.v) === 'new' && old.n > 0); clock -= 200 * DAY;
  mode = 'hangs'; clock += 61e3; const h = visit(box(), 400), e = await asks(() => h.tile('addresses', 3415, 5192)); clock += 61e3; await asks(() => h.tile('addresses', 3415, 5192)); clock += 61e3; const soon = await asks(() => h.tile('addresses', 3415, 5192)); clock += 61e3; const then = await asks(() => h.tile('addresses', 3415, 5192));
  mode = 'well'; const known_ = box(); await asks(() => visit(known_).newest()); mode = 'slow'; const drips = await asks(() => visit(known_, 400).tile('addresses', 3415, 5192)); check('all questions of a tile share one patience: a line that hangs is given up once, and so is one that drips', !!e.e && drips.n > 1 && drips.e?.name === 'TimeoutError', `${drips.n} questions, ${drips.e?.name ?? 'an answer'}`); mode = 'hangs';
  check('and is left alone for longer each time', soon.n === 0 && then.n > 0, `${soon.n} ${then.n}`);
  mode = 'list hangs'; const k = await asks(() => visit(box()).tile('addresses', 3410, 5192)); check('a list that hangs is no reason to go without: the release one knows may still be there', KNOWN !== DEC || text(k.v) === 'new', String(k.e ?? text(k.v)));
  mode = 'well'; clock += 61e3;
  { mode = 'down'; const s = visit(box()), a = await asks(() => s.tile('addresses', 3410, 5192)), b = await asks(() => s.tile('addresses', 3410, 5192)); mode = 'well'; const c = await asks(() => s.tile('addresses', 3410, 5192, 'low', true)), d = await asks(() => s.tile('addresses', 3411, 5192));
    check('who asks for it hears whether the shelf was silent or was left alone, may ask all the same, and one answer opens it for all', a.e?.away === true && !a.e.resting && b.e?.resting === true && !b.e.away && b.n === 0 && text(c.v) === 'new' && text(d.v) === 'new east', `${a.e} | ${b.e} | ${c.e ?? 'answered'} | ${d.e ?? 'answered'}`); }
}
{ // ---- an answer nobody can read ----
  releases = { [DEC]: dec }; const mine = box(), first = visit(mine); await asks(() => first.tile('addresses', 3411, 5192)); broken = 1; const a = await asks(() => first.tile('addresses', 3410, 5192)), stays = mine.m.has('https://open-homes.invalid/addresses/14/3410/5192'), b = await asks(() => first.tile('addresses', 3410, 5192)), c = await asks(() => visit(mine).tile('addresses', 3410, 5192));
  check('a garbled tile is an error and is not kept: asked again it is there, and nobody else has to wait', !!a.e && !a.e.away && !stays && text(b.v) === 'new' && b.n === 1 && text(c.v) === 'new' && c.n === 0, `${a.e}`);
  for (const nth of [1, 2]) { const own = box(), s = visit(own); await asks(() => s.newest()); let left = nth; const g = createSource({ fetch: async (u, how) => { if (how?.headers && --left === 0) broken = 1; return line(u, how); }, store: own, now: () => clock, patience: 90 }), x = await asks(() => g.tile('addresses', 3410, 5192)), y = await asks(() => g.tile('addresses', 3410, 5192)), z = await asks(() => visit(own).tile('addresses', 3410, 5192)); check(`nor is a garbled ${nth === 1 ? 'head' : 'directory'}`, !!x.e && !x.e.away && text(y.v) === 'new' && text(z.v) === 'new' && z.n === 0, `${x.e ?? 'no error'}; ${y.e ?? 'then well'}`); }
  const k = 'https://open-homes.invalid/addresses/14/3411/5192'; mine.m.set(k, { b: new Uint8Array([31, 139, 8, 0, 1, 2, 3]).buffer, h: { 'x-at': String(clock), 'x-from': DEC, 'x-way': '2' } }); const d = await asks(() => visit(mine).tile('addresses', 3411, 5192)); check('what lies broken in the store is asked for anew', text(d.v) === 'new east' && d.n === 1, String(d.e ?? text(d.v)));
  const dir = [...mine.m.keys()].find((q) => q.includes('/dir/')), again = visit(mine); mine.m.set(dir, { ...mine.m.get(dir), b: new ArrayBuffer(200) }); const e1 = await asks(() => again.tile('addresses', 3413, 5192)), e2 = await asks(() => again.tile('addresses', 3413, 5192)); check('and so is a directory that does: the second time all is well', !!e1.e && !e1.e.away && text(e2.v) === 'c', `${e1.e ?? 'no error'}; ${e2.e ?? 'then well'}`);
}
{ // ---- short evenings ----
  const mine = box(); for (let i = 0; i < 700; i++) mine.m.set(`old-${i}`, { b: new ArrayBuffer(1), h: {} }); await asks(() => visit(mine).tile('addresses', 3410, 5192)); await new Promise((q) => setTimeout(q, 30)); check('who flies ten tiles an evening keeps no more than anybody else', mine.m.size <= STORE.most + 5 && mine.m.has('https://open-homes.invalid/addresses/14/3410/5192'), `${mine.m.size} kept`);
}
{ // ---- time goes by ----
  releases = { [DEC]: dec, [JAN]: jan }; const s = visit(), a = await asks(() => s.tile('addresses', 3411, 5192)); clock += 8 * DAY; const b = await asks(() => visit().tile('addresses', 3412, 5192));
  check('a new release is noticed within a week, and what is kept stays good', a.n === 0 && text(a.v) === 'new east' && text(b.v) === 'january' && b.v.from === JAN, `${b.v?.from}`);
  const still = await asks(() => visit().tile('addresses', 9000, 6000)); clock += 31 * DAY; const c = await asks(() => visit().tile('addresses', 9000, 6000)); check('where nobody lived somebody may have moved in: asked again after a month', still.v.bytes === null && still.n === 0 && text(c.v) === 'somebody');
  const other = box(); other.m.set('https://open-homes.invalid/release', { b: new TextEncoder().encode(NOV).buffer, h: { 'x-at': String(clock) } }); releases = { [JAN]: jan }; const d = await asks(() => visit(other).tile('addresses', 3412, 5192));
  check('a release that has been taken off the shelf is noticed, and the newest found', text(d.v) === 'january' && d.v.from === JAN, `${d.n} questions, ${d.e ?? 'found'}`);
  releases = { [DEC]: { ...dec, buildings: file({ '3410/5192': 'houses' }) }, [JAN]: jan }; const half = visit(box()), h1 = await asks(() => half.tile('buildings', 3410, 5192)), h2 = await asks(() => half.tile('buildings', 3410, 5192)), h3 = await asks(() => half.tile('addresses', 3412, 5192));
  check('a new release that has only one of its two files yet: the other comes from the one before', text(h1.v) === 'houses' && h1.v.from === DEC && text(h3.v) === 'january' && h3.v.from === JAN && h2.n === 0, `${h1.e ?? h1.v.from}, ${h1.n} questions`); releases = { [JAN]: jan };
  clock += 101 * DAY; releases = { [MAY]: { addresses: file({ '3410/5192': 'rebuilt' }) } }; const e = await asks(() => visit().tile('addresses', 3410, 5192)); check('after a hundred days a tile is asked for anew', text(e.v) === 'rebuilt' && e.v.from === MAY);
}
{ // ---- what else can come ----
  const none = createSource({ fetch: async () => { throw new TypeError('no'); }, store: box(), now: () => clock }); check('who never had a line knows one release by heart', (await none.newest()) === KNOWN, KNOWN);
  const junk = createSource({ fetch: async (u) => (u.includes('?prefix') ? new Response(`<Prefix>tiles/${JAN}/</Prefix>`) : new Response(new Uint8Array(400), { status: 206 })), store: box(), now: () => clock }), a = await asks(() => junk.tile('addresses', 1, 1)); check('a file that is none is an error, no empty land', /pmtiles/.test(String(a.e)), String(a.e));
  const shy = visit({ match: () => Promise.reject(new Error('no store')), put: () => Promise.reject(new Error('no store')), keys: async () => [], delete: async () => false }); releases = { [DEC]: dec }; const b = await asks(() => shy.tile('addresses', 3410, 5192)); check('a browser that keeps nothing asks every time', text(b.v) === 'new');
  const many = box(); for (let i = 0; i < 9; i++) await many.put(`k${i}`, new Response('x')); await trim(many, 4); check('of what is kept the oldest goes first', [...many.m.keys()].join() === 'k5,k6,k7,k8');
  // The same numbers as in the file's own description: tiles along the curve, a directory whose entries follow each other.
  check('tiles lie along the curve', tileId(0, 0, 0) === 0 && tileId(1, 0, 0) === 1 && tileId(1, 0, 1) === 2 && tileId(1, 1, 1) === 3 && tileId(1, 1, 0) === 4 && tileId(2, 0, 0) === 5 && tileId(12, 3423, 1763) === 19078479);
  const d = readDirectory(Uint8Array.from([2, 5, 2, 1, 1, 100, 50, 1, 0]).buffer); check('a directory is read as it is written', d.n === 2 && [...d.id].join() === '5,7' && [...d.at].join() === '0,100' && [...d.long].join() === '100,50');
  let cut = null; try { await openArchive({ range: async (from, to) => dec.addresses.buffer.slice(dec.addresses.byteOffset + from, dec.addresses.byteOffset + Math.min(to + 1, from + (from ? 5 : 1e9))) }).tile(14, 3410, 5192); } catch (e) { cut = e; } check('an answer that is cut off is an error', /cut off/.test(String(cut)));
  check('nobody is told anything but which square is wanted', log.every((u) => u.startsWith(SHELF) && !/lat|lon|key|token/i.test(u.slice(SHELF.length))) && hows.length > 40 && hows.every((h) => h.credentials === 'omit' && !h.body && !h.method && Object.entries(h.headers ?? {}).every(([k, v]) => k === 'range' && /^bytes=\d+-\d+$/.test(v))), `${hows.length} questions`);
}
clearInterval(awake); process.exitCode = bad ? 1 : 0;
