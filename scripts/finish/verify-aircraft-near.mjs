/** FINISH_AIRCRAFT: the one aircraft beside us gets a finer net and a coat of its own, comes in without a jump, and is only ever one. No GPU. */
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
register('../_node-resolve.mjs', import.meta.url);

globalThis.location = { href: 'http://here/' };
globalThis.window = { __flyTrafficShadowsOverride: { enabled: false } };
const disk = (path) => { const file = readFileSync(new URL(`../../public${path}`, import.meta.url)); return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength); };
globalThis.fetch = async (url) => ({ ok: true, status: 200, arrayBuffer: async () => disk(new URL(url).pathname) });
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `: ${detail}`}`); };

const { PerspectiveCamera } = await import('three');
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
const { NEAR_FAMILIES } = await import('../../lib/fly/finish/aircraft/near/near.js');
const { unpackNear } = await import('../../lib/fly/finish/aircraft/unpack.js');
const { frameOf, letters, paintCoat } = await import('../../lib/fly/finish/aircraft/near/coat.js');
const { EDGE, HIGH, Sheet, Tile, TILES, WIDE } = await import('../../lib/fly/finish/aircraft/near/brush.js');
const { DetailedTraffic } = await import('../../lib/fly/detailed-traffic.js');
await MeshoptDecoder.ready;

// The nets.
for (const id of NEAR_FAMILIES) {
  const m = unpackNear(disk(`/finish/aircraft/traffic/near/${id}.bin`)), tri = m.hull.index.length / 3, sheet = [0, 1, 2, 3, 15, 16];
  check(`${id}: at most 90,000 triangles, a flight deck behind panes, thirty parts`, tri <= 90000 && m.panes.index.length > 900 && m.parts.A.length === 120, `${tri} ${m.panes.index.length / 3} ${m.parts.A.length}`);
  const tile = (i) => { const x = (m.hull.uv[i * 2] / 65535) * WIDE, y = (m.hull.uv[i * 2 + 1] / 65535) * HIGH; return Object.keys(TILES).find((k) => { const [a, b, w, h] = TILES[k]; return x >= a && x <= a + w && y >= b && y <= b + h; }); };
  let torn = 0; for (let t = 0; t < m.hull.index.length; t += 3) { const v = [0, 1, 2].map((k) => m.hull.index[t + k]); if (sheet.includes(m.hull.part[v[0] * 4]) && (tile(v[0]) !== tile(v[1]) || tile(v[0]) !== tile(v[2]))) torn++; }
  check(`${id}: no triangle runs across the sheet from one tile into another`, torn === 0, torn);
}

// The fleet: who is near, and what stands in for whom.
const none = () => {}, gl = new Proxy({}, { get: (_, k) => (k === 'getContext' ? undefined : none) });
const renderer = { getContext: () => gl, state: { bindTexture: none, unbindTexture: none, pixelStorei: none }, properties: { get: () => ({}) }, initTexture: none, compileAsync: async () => {} };
const fleet = new DetailedTraffic(), jobs = [];
fleet.atlas.slot = () => 3;
fleet.near.paint = async (job) => { jobs.push(job); return { coat: new Uint8Array(WIDE * HIGH * 4), skin: new Uint8Array(WIDE * HIGH * 4) }; };
const camera = new PerspectiveCamera(58, 16 / 9, 1, 500000); camera.updateProjectionMatrix();
const track = (hex, t, distM) => ({ hex, meta: { t, flight: 'FFT100', r: 'N717FR' }, archetype: 0, opacity: 1, distM, flags: 0, rx: distM, rz: 0, ry: 2500, ryd: 2500, scaleK: 1, yaw: 0, bank: 0, fix1: { vE: 170, vN: 0, vUp: 0, latRad: 0 } });
const frame = (items, n = 1) => { for (let i = 0; i < n; i++) fleet.update(items, { pos: { x: 0, y: 100, z: 0 } }, { anchor: { x: 0, z: 0 } }, 'high', null, true, 10, { camera, heightPx: 1440, modelRangeM: 25000, dt: 1 / 60, now: 10, renderer, scene: {} }); };
const settle = async (items, n = 60) => { for (let i = 0; i < n; i++) { fleet.prepare(); frame(items); await new Promise((r) => setTimeout(r, 1)); } };
const shown = () => ({ fleet: [...fleet.families.flatMap((x) => [x.mid, x.hero]), ...fleet.far.map((x) => x.mesh)].reduce((s, m) => s + (m?.count ?? 0), 0), near: fleet.near.mesh?.count ?? 0, share: +fleet.near.show.toFixed(2) });
const a = track('a00001', 'A21N', 9000), b = track('a00002', 'B738', 9000);
await settle([a, b]);
check('nobody is painted while nobody is close', jobs.length === 0 && !fleet.near.mesh, JSON.stringify(shown()));
a.distM = 200; await settle([a, b], 150);
check('who comes close is painted once', jobs.length === 1 && jobs[0].reg === 'N717FR' && jobs[0].add[0] > 0, jobs.length);
fleet.near.show = 0; frame([a, b], 3);
const mid = shown();
check('while it comes in both stand in each other', mid.near === 1 && mid.fleet === 2 && mid.share > 0 && mid.share < 1, JSON.stringify(mid));
frame([a, b], 60);
check('then only the near one', shown().near === 1 && shown().fleet === 1 && shown().share === 1, JSON.stringify(shown()));
b.distM = 190; await settle([a, b], 20);
check('another of the same size does not push it out', fleet.near.hex === 'a00001', fleet.near.hex);
b.distM = 120; await settle([a, b], 200);
check('one clearly larger does, after the first has gone', fleet.near.hex === 'a00002' && jobs.length === 2 && shown().near === 1, JSON.stringify([fleet.near.hex, jobs.length, shown()]));
a.distM = b.distM = 3000; frame([a, b], 60);
check('far away the fleet draws both again', shown().near === 0 && shown().fleet === 2, JSON.stringify(shown()));

// The coat of the first one.
const t0 = performance.now(), job = { ...jobs[0], title: null, art: null }, { coat, skin } = paintCoat(job), [, top, , high] = TILES.hull, F = frameOf(job), h = high - 2 * EDGE;
console.log(`      painted in ${Math.round(performance.now() - t0)} ms`);
const row = (side) => Math.round(top + EDGE + F.vOf(12, job.win.y, side) * h), tube = F.there(job.length - job.tail), panes = (side) => { let n = 0, was = false; for (let x = 0; x < (tube / F.whole) * WIDE; x++) { const glass = coat[(row(side) * WIDE + x) * 4 + 3] < 90; if (glass && !was) n++; was = glass; } return n; };
let due = job.doors.filter(([at]) => F.there(at) < tube).length; for (let s = job.win.from + job.win.pitch / 2; s < tube; s += job.win.pitch) if (!job.doors.some(([at, w]) => Math.abs(F.there(at) - s) < w / 2 + job.win.pitch * 0.45 + job.win.w * 0.1)) due++;
check('every window of the cabin and one in every door, on both sides', due > 40 && Math.abs(panes(1) - due) < 2 && Math.abs(panes(-1) - due) < 2, `${panes(1)} and ${panes(-1)}, due ${due}`);
// Letters: an L has its foot low and behind the stem, for whoever stands on the left (nose to his left) as on the right.
const page = new Sheet(), T = new Tile(page, 'hull', 0, F.whole, F.girth), foot = (side) => { const hit = { 'low behind': 0, 'high behind': 0, 'low before': 0, 'high before': 0 }, { x, v } = { x: 12, v: F.vOf(12, 1, side) }, dark = new Set(); letters(T, 'L', x, v, 1, 0.12, side, side, (t, k) => { if (k > 0.5) dark.add(t); }); T.round(x, v, 0.6, 0.6, (t, dx, dy) => { if (dark.has(t) && Math.abs(dx) > 0.15) hit[`${dy * side < 0 ? 'low' : 'high'} ${dx * side < 0 ? 'behind' : 'before'}`]++; }); return hit; };
for (const side of [1, -1]) { const h = foot(side); check(`what is written on its ${side > 0 ? 'right' : 'left'} side reads as it should`, h['low behind'] > 100 && h['high behind'] < 10 && h['high before'] > 200, JSON.stringify(h)); }
const dark = (side) => { const s1 = F.there(job.length - job.tail - 1.9), y0 = top + EDGE + F.vOf(s1, job.win.y + job.win.h / 2 + 0.36, side) * h, k = WIDE / F.whole; let n = 0; for (let y = Math.round(y0 - 16); y < y0 + 16; y++) for (let x = Math.round((s1 - 1.3) * k); x < (s1 + 1.3) * k; x++) if (coat[(y * WIDE + x) * 4 + 1] < 90) n++; return n; };
check('its registration stands on both sides', dark(1) > 1200 && Math.abs(dark(1) - dark(-1)) < 60, [dark(1), dark(-1)].join());
let flat = 0, steep = 0; for (let i = 0; i < skin.length; i += 4) { if (skin[i] === 128 && skin[i + 1] === 128) flat++; if (skin[i] < 20 || skin[i] > 235) steep++; }
check('the skin is never quite flat, and seldom steep', flat / (skin.length / 4) < 0.1 && steep / (skin.length / 4) < 0.02, `${(flat / (skin.length / 4)).toFixed(3)} ${(steep / (skin.length / 4)).toFixed(3)}`);
console.log(bad ? `${bad} FAILED` : 'the aircraft beside us: all checks pass');
process.exit(bad ? 1 : 0);
