/** ROOF: our own reader of packed laser scans (lib/fly/finish/numbers/laser/laz.js) against laspy, on points nobody has measured (fixtures/roof-scans.py): every kind of point the open store
 *  holds, every case the clock, the colours and the steps of the format know. And what is cut off or damaged: an error of its own, in no time, never a loop, never other points. */
import assert from 'node:assert/strict'; import crypto from 'node:crypto'; import fs from 'node:fs'; import zlib from 'node:zlib';
import { readLaz } from '../../lib/fly/finish/numbers/laser/laz.js';
let passed = 0; const ok = (s) => { passed++; console.log(`PASS  ${s}`); };
const { files } = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('./fixtures/roof-scans.json.gz', import.meta.url)))), bytesOf = (name) => new Uint8Array(Buffer.from(files[name].laz, 'base64'));

/** The points as LAS lays them down, byte by byte. */
function laid({ n, x, y, z, light, back, kind, angle, user, line, time, rgb, more, wide }) {
  const long = 20 + (time ? 8 : 0) + (rgb ? 6 : 0) + wide, out = Buffer.alloc(long * n), clock = time && Buffer.from(time.buffer);
  for (let i = 0, o = 0; i < n; i++) {
    [x, y, z].forEach((a, k) => out.writeInt32LE(a[i], o + 4 * k)); out.writeUInt16LE(light[i], o + 12); out[o + 14] = back[i]; out[o + 15] = kind[i]; out.writeInt8(angle[i], o + 16); out[o + 17] = user[i]; out.writeUInt16LE(line[i], o + 18); o += 20;
    if (time) o += clock.copy(out, o, 8 * i, 8 * i + 8); if (rgb) for (let k = 0; k < 3; k++) o = out.writeUInt16LE(rgb[3 * i + k], o); for (let k = 0; k < wide; k++) out[o++] = more[wide * i + k];
  }
  return out;
}
let points = 0;
for (const [name, f] of Object.entries(files)) {
  const p = readLaz(bytesOf(name)), raw = laid(p); assert.deepEqual([p.n, raw.length], [f.n, f.n * f.long], name);
  assert.equal(crypto.createHash('sha256').update(raw).digest('hex'), f.sha, `${name}: other points than laspy reads`); points += p.n;
}
assert.deepEqual(Object.values(files).map((f) => f.long).sort(), [20, 24, 26, 28, 28, 33, 33, 33, 35], 'with and without clock, colours and added bytes');
ok(`${Object.keys(files).length} files, ${points} points: every byte of every point is the one laspy reads`);
{ const shifted = new Uint8Array(4000); shifted.set(bytesOf('plain'), 7); assert.deepEqual(readLaz(shifted.subarray(7, 7 + bytesOf('plain').length)).x, readLaz(bytesOf('plain')).x); ok('a file may lie anywhere in a buffer'); }

// ---- cut and damaged
const same = (a, b) => ['x', 'y', 'z', 'kind', 'back'].every((k) => Buffer.from(a[k].buffer).equals(Buffer.from(b[k].buffer))); let seed = 11; const dice = (m) => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return (seed >> 8) % m; };
for (const name of ['clock', 'both']) {
  const whole = bytesOf(name), good = readLaz(whole), said = { error: 0, same: 0, other: 0 }; let slowest = 0;
  const read = (b) => { const t = process.cpuUsage(); let what; try { what = same(readLaz(b), good) ? 'same' : 'other'; } catch (e) { assert.match(e.message, /^laz: /, `an error of its own, not ${e.stack}`); what = 'error'; } slowest = Math.max(slowest, process.cpuUsage(t).user / 1000); said[what]++; return what; };
  let cuts = 0; for (let n = 0; n < whole.length - 8; n += n < 1300 ? 9 : 97, cuts++) assert.equal(read(whole.slice(0, n)), 'error', `${name} cut off after ${n} of ${whole.length} bytes is read as if it were whole`);
  const before = { ...said }; for (let k = 0; k < 700; k++) { const b = whole.slice(), o = dice(b.length); if (k % 7) b[o] ^= 1 << dice(8); else b.fill(dice(256), o, o + 1 + dice(200)); read(b); }
  // What a wrong bit in the last bytes of a chunk does is not to be seen by anybody: the coder ends where it should. There are four or two such places in these short files, one in 300,000 bytes of a real one.
  assert.ok(said.other <= 4, `${said.other} damaged files give other points and nobody hears of it`); assert.ok(slowest < 2000, `${slowest} ms of work for one of them`);
  ok(`${name}: ${cuts} cuts, each an error; 700 wrong bits and holes: ${said.error - before.error} errors, ${said.same} where nothing hangs on them, ${said.other} unnoticed`);
}
{ const b = bytesOf('dull'), at = new DataView(b.buffer).getUint32(96, true) + 8; for (const o of [0, 4]) for (let k = 2; k < 28; k++) { const c = b.slice(); c[at + o + (k >> 3)] ^= 1 << (k & 7); assert.throws(() => readLaz(c), /damaged/, `bit ${k}`); } ok('a wrong bit in the point that lies there plain moves all the others: the box in the head tells'); }
{ const b = bytesOf('one'), page = new TextEncoder().encode(`<?xml version="1.0"?><Error><Code>AccessDenied</Code>${' '.repeat(400)}</Error>`); assert.throws(() => readLaz(page), /no packed points/); assert.throws(() => readLaz(new Uint8Array(0)), /cut off/);
  const v = new DataView(b.buffer), at = v.getUint32(96, true), way = at - 34 - 6 * 3; v.setUint16(way, 3, true); assert.throws(() => readLaz(b), /packed in way 3/); v.setUint16(way, 2, true); v.setUint32(107, 4e9, true); assert.throws(() => readLaz(b), /damaged head/); ok('a page of words, another way of packing and four billion points are refused before anything is made ready'); }
console.log(`${passed} passed`);
