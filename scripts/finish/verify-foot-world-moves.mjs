/** People, birds and leaves round somebody on the ground (lib/fly/finish/foot/world/), run for minutes without a card: nobody walks through him, nobody comes out of nothing, nothing sinks into the ground or jumps. */
import fs from 'node:fs';
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { check, imp } from './_physics-world.mjs';

const { createFolk } = await imp('finish/foot/world/folk.js'), { BIRDS, createBirds } = await imp('finish/foot/world/birds.js'), { createLitter } = await imp('finish/foot/world/litter.js'), { stripsNear, waysOf } = await imp('finish/foot/world/ways.js'), { createWind, stepWind } = await imp('finish/foot/world/wind.js'), { TILE_UNITS } = await imp('finish/land/kit-format.js'), { KIND } = await imp('finish/land/kit-format.js');
globalThis.fetch = async (url) => { const b = fs.readFileSync(new URL(`../../public${url}`, import.meta.url)); return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; };
const HALF = Math.PI * 6378137, SPAN = (2 * HALF) / 2 ** 14, K = 1.31, X = -9249000, Z = -4891500, num = (v) => +v.toFixed(3), hill = (x, z) => 280 + 0.03 * ((x - X) / K) + 0.4 * Math.sin((z - Z) / 60);
/** A walk that bends past him, and a street, as a kit has them. */
const tx = Math.floor((X + HALF) / SPAN), tz = Math.floor((Z + HALF) / SPAN), rows = [], put = (a, b, wide, kind) => rows.push(((a[0] + HALF) / SPAN - tx) * TILE_UNITS, ((a[1] + HALF) / SPAN - tz) * TILE_UNITS, ((b[0] + HALF) / SPAN - tx) * TILE_UNITS, ((b[1] + HALF) / SPAN - tz) * TILE_UNITS, wide * 100, 0, kind, 1, 0, 0);
const bend = (i) => [X + (i - 10) * 14 * K, Z + (2 + 9 * Math.sin(i / 4)) * K]; for (let i = 0; i < 20; i++) put(bend(i), bend(i + 1), 1.5, KIND.walk); put([X - 150 * K, Z + 30 * K], [X + 150 * K, Z + 30 * K], 8, KIND.road);
const land = { kits: { best: (a, b) => (a === tx && b === tz ? { full: false, strips: [{ attributes: { aLine: { data: { array: Float32Array.from(rows), stride: 10 }, offset: 0 } }, instanceCount: rows.length / 10 }] } : null) }, canvas: { guests: () => null } };
const ways = waysOf(stripsNear(land, X, Z, 95, K), K); check('the walk is found, and the street that has none', ways.length === 2 && ways[0].long > 250 && ways.some((w) => w.edge), ways.map((w) => num(w.long)).join(' '));

const foot = { on: true, pos: new Vector3(X, hill(X, Z), Z), vel: new Vector3(), k: K, stands: (x, z) => ({ y: hill(x, z), kind: 'grass', over: false }) }, gl = {}, scene = new Scene(), camera = new PerspectiveCamera(), runtime = { origin: { anchor: { x: X, z: Z } }, land, landKindAt: () => 'grass' };
const place = { lat: 40.1, lon: -83, day: 1, hour: 16.4, date: 362, weekday: 6, airC: 4, wind: 5, gust: 0, rain: 0, snows: 0, snow: 0, wet: 0, wood: 0.1, field: 0.2, town: 0.9, dense: 0.4, shore: 0, high: 280, trees: 0.6, roof: 0, walls: 0.5, known: true };
let seed = 5; const dice = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
{ // ---- six minutes on the walk itself, half of it strolling up and down
  const folk = createFolk({ gl, runtime, scene, foot, dice }); folk.update({ camera, place, down: 1, now: 0, dt: 1 / 30 }); await new Promise((ok) => setTimeout(ok, 60));
  let near = 9, born = 1e9, fast = 0, sunk = 0, most = 0, kinds = new Set(), looked = 0, slowest = 9; const last = new Map(), dt = 1 / 30; const mid = Z + (2 + 9 * Math.sin(2.5)) * K; foot.pos.set(X, hill(X, mid), mid); // in the middle of the walk
  for (let i = 0; i < 360 * 30; i++) {
    const t = i * dt; if (t > 180) { const s = 6 * Math.sin((t - 180) / 9); foot.pos.set(X + s * K, hill(X + s * K, foot.pos.z), foot.pos.z); }
    folk.update({ camera, place, down: 1, now: t, dt }); most = Math.max(most, folk.stats.people);
    for (const p of folk.parties) { kinds.add(p.kind); for (const w of p.who) { if (!w.last) continue; const far = Math.hypot(w.last.x - foot.pos.x, w.last.z - foot.pos.z) / K, was = last.get(w); if (p.there > 0.5) near = Math.min(near, far); if (!was) born = Math.min(born, far); else { const v = Math.hypot(w.last.x - was.x, w.last.z - was.z) / K / dt; fast = Math.max(fast, v); if (was.v !== undefined) slowest = Math.min(slowest, v); last.set(w, { ...w.last, v }); } if (!was) last.set(w, { ...w.last }); sunk = Math.max(sunk, Math.abs(w.y - hill(w.last.x, w.last.z))); if (far < 5) looked = Math.max(looked, Math.abs(w.look)); } }
  }
  check('several kinds of people come by', kinds.size >= 3 && most >= 3, `${[...kinds].join(' ')}; ${most} at once at most, ${last.size} in six minutes`);
  check('nobody walks through him who stands on their walk', near > 0.55, `${num(near)} m at the nearest`);
  check('nobody comes out of nothing beside him', born > 30, `${num(born)} m at the nearest`);
  check('nobody runs faster than people run, nobody leaps', fast < 5, `${num(fast)} m/s`);
  check('their feet stay on a hill', sunk < 0.09, `${num(sunk * 100)} cm`);
  check('who comes near looks at him', looked > 0.3, `${num(looked)} rad`);
  folk.update({ camera, place, down: 0, now: 999, dt }); check('all of them are gone when he is', folk.parties.length === 0 && folk.mesh === null); folk.dispose(); check('and nothing is left in the scene', scene.children.length === 0);
}
{ // ---- the same in other clothes: every kind of company, in the cold, on a mild day and in the heat (not every figure has every clip)
  const met = {}; let fell = null; foot.pos.set(X, hill(X, Z), Z);
  for (const airC of [-8, 14, 28]) { const folk = createFolk({ gl, runtime, scene, foot, dice }), kinds = met[airC] = new Set(), weather = { ...place, airC }; folk.update({ camera, place: weather, down: 1, now: 0, dt: 0.05 }); await new Promise((ok) => setTimeout(ok, 60)); try { for (let i = 0; i < 12000; i++) { folk.update({ camera, place: weather, down: 1, now: i * 0.05, dt: 0.05 }); for (const p of folk.parties) kinds.add(`${p.kind} ${p.who[0].name}`); } } catch (e) { fell ??= `${airC} degrees: ${e.message}`; } folk.dispose(); }
  check('whatever the weather and whoever walks: nobody stops the world', !fell && Object.values(met).every((k) => k.size >= 4) && [...met[28]].some((k) => /^dog summer/.test(k)), fell ?? Object.entries(met).map(([c, k]) => `${c}: ${[...k].join(', ')}`).join('; '));
}
{ // ---- birds: they sit, go up when he comes, and others come
  const birds = createBirds({ gl, runtime, scene, foot, dice }), heard = []; foot.pos.set(X, hill(X, Z), Z); foot.vel.set(0, 0, 0); let kind = null, under = 0, near = 9, up = 0, flocks = 0, was = 0, leap = 0; const at = new Map(), dt = 1 / 30;
  for (let i = 0; i < 300 * 30; i++) {
    if (birds.flock.length && birds.flock.every((b) => b.does === 'sits') && i % 900 > 450) { const b = birds.flock[0], d = Math.hypot(b.x - foot.pos.x, b.z - foot.pos.z); foot.vel.set(1.5, 0, 0); foot.pos.x += ((b.x - foot.pos.x) / d) * 1.5 * dt * K; foot.pos.z += ((b.z - foot.pos.z) / d) * 1.5 * dt * K; } else foot.vel.set(0, 0, 0);
    birds.update({ camera, place, down: 1, dt, says: (n) => heard.push(n) }); if (birds.flock.length && !was) flocks++; was = birds.flock.length; kind = birds.kind ?? kind;
    for (const b of birds.flock) { under = Math.max(under, hill(b.x, b.z) - b.y); if (b.does === 'sits') near = Math.min(near, Math.hypot(b.x - foot.pos.x, b.z - foot.pos.z) / K / BIRDS[birds.kind].near); if (b.does === 'leaves') up++; const q = at.get(b); if (q) leap = Math.max(leap, Math.hypot((b.x - q[0]) / K, b.y - q[1], (b.z - q[2]) / K) / dt); at.set(b, [b.x, b.y, b.z]); }
  }
  check('flocks come again and again, and go up when he comes near', flocks >= 3 && up > 0 && heard.length >= 2, `${flocks} flocks, ${heard.length} times up`); check('none waits till he could touch it', near > 0.6, `${num(near)} of the way its kind allows`); check('none sinks into the ground, none leaps', under < 0.02 && leap < 14, `${num(under)} m, ${num(leap)} m/s`); birds.dispose();
}
{ // ---- leaves
  const litter = createLitter({ gl, runtime, scene, foot, dice }), wind = createWind(), dt = 1 / 30, mesh = () => scene.children.find((c) => c.name === 'foot-litter-life'); foot.pos.set(X, hill(X, Z), Z); let still = 0, moved = 0, low = 0; const at = new Map(); let shader = null;
  for (let i = 0; i < 60 * 30; i++) { stepWind(wind, { x: 8, z: 3 }, 0.3, i * dt, dt); litter.update({ camera, place, wind, down: 1, dt }); if (!shader && mesh()) { shader = { uniforms: {}, vertexShader: '', fragmentShader: '' }; mesh().material.onBeforeCompile(shader); } if (!shader) continue; const u = shader.uniforms.uLeaf.value; let n = 0, m = 0; for (let j = 0; j < u.length; j += 2) { if (!(u[j + 1].z > 0)) continue; const p = u[j], q = at.get(j); if (q) { n++; if (Math.hypot(p.x - q[0], p.z - q[2]) > 1e-4) m++; } const lies = q && Math.hypot(p.x - q[0], p.z - q[2]) < 1e-5 ? q[3] + 1 : 0; at.set(j, [p.x, p.y, p.z, lies]); if (lies > 30) low = Math.max(low, Math.abs(p.y - 0.012 - hill(p.x + X, p.z + Z))); } if (n > 20) { if (wind.gust > 0.9) moved = Math.max(moved, m / n); if (wind.gust < 0.05) still = Math.max(still, m / n); } }
  check('a gust takes leaves along, in a lull they lie', moved > 0.4 && still < 0.35, `${num(moved)} of them in a gust, ${num(still)} in a lull`); check('who has come to rest lies on the ground, not in it and not over it', low < 0.012, `${num(low * 100)} cm`); litter.dispose(); check('nothing is left', scene.children.length === 0);
}
{ // ---- the first seconds: he comes down under the cloth, twenty times; what waits for him is there, and answers. BLIND=1: nobody is told where he will stand (red)
  const { ARRIVE, comesDown } = await imp('finish/foot/world/arrive.js'), dt = 1 / 30, there = {}; seed = Number(process.env.SEED ?? 77); let half = 0, halfMost = 0; const halves = new Map(); let met = 0, stopped = 0, looks = 0, goesOn = 0, sat = 0, before = 0, gone = 0, late = 0, ran = 0, runs = 0, popped = 0; const TIMES = 40;
  for (let n = 0; n < TIMES; n++) {
    const folk = createFolk({ gl, runtime, scene, foot, dice }), birds = createBirds({ gl, runtime, scene, foot, dice }), litter = createLitter({ gl, runtime, scene, foot, dice }), wind = createWind(), way = (n / TIMES) * 6.283, sink = 3.4, speed = 5 + (n % 4); foot.mode = 'canopy'; foot.agl = 120; foot.yaw = way; foot.vel.set(speed * Math.sin(way), -sink, -speed * Math.cos(way));
    const t0 = 120 / sink; foot.pos.set(X - foot.vel.x * t0 * K, 0, Z + 6 * K - foot.vel.z * t0 * K); let hit = false, since = 0, was = null; folk.update({ camera, place, down: 0.01, now: 0, dt }); await new Promise((ok) => setTimeout(ok, 5));
    for (let i = 0; since < 9; i++) {
      const now = i * dt; let lands = false; if (foot.mode === 'canopy') { foot.pos.x += foot.vel.x * dt * K; foot.pos.z += foot.vel.z * dt * K; foot.agl -= sink * dt; foot.pos.y = hill(foot.pos.x, foot.pos.z) + foot.agl; if (foot.agl <= 0) { foot.mode = 'touch'; foot.agl = 0; foot.vel.set(0, 0, 0); lands = hit = true; } } else since += dt;
      const down = Math.min(1, Math.max(0, (150 - foot.agl) / 141)), awaits = process.env.BLIND ? null : comesDown(foot, there); const sits = birds.flock.filter((b) => b.does === 'sits'), first = sits[0] && { x: sits[0].x, z: sits[0].z }; folk.update({ camera, place, down, now, dt, comes: awaits }); birds.update({ camera, place, down, dt, awaits, lands }); stepWind(wind, { x: 0.5, z: 0 }, 0.3, now, dt); litter.update({ camera, place, wind, down, dt, lands });
      { const seen = folk.shares; for (let s = 0; s < seen.length; s++) { const w = seen[s]; const h = w > 0.01 && w < 0.99 ? (halves.get(s) ?? 0) + dt : 0; halves.set(s, h); halfMost = Math.max(halfMost, h); } }
      const near = folk.parties.filter((p) => p.kind !== 'runner' && p.who[0].last && Math.hypot(p.who[0].last.x - foot.pos.x, p.who[0].last.z - foot.pos.z) / K < ARRIVE.sees);
      if (lands) { runs++; if (near.length) met++; if (near.some((p) => p.wait > 0.9)) stopped++; if (near.some((p) => Math.abs(p.who[0].look) > 0.12 || Math.abs(p.who[0].nod) > 0.05)) looks++; if (first) { sat++; const b = first, dx = (b.x - foot.pos.x) / K, dz = (b.z - foot.pos.z) / K; if (dx * Math.sin(way) - dz * Math.cos(way) > 2) before++; } was = { birds: first ? 1 : 0, near }; const u = scene.children.find((c) => c.name === 'foot-litter-life'); ran += u ? 1 : 0; }
      if (hit && was && since > 1.2 && since < 1.2 + dt) { if (was.birds && birds.flock.every((b) => b.does !== 'sits')) gone++; if (was.birds && birds.flock.some((b) => b.late > 0)) late++; }
      if (hit && was && since > 8 && since < 8 + dt && was.near.length && was.near.every((p) => p.wait < 0.1 || p.leaves)) goesOn++;
      if (i > 30) for (const b of birds.flock) if (!b.seen_) { b.seen_ = true; if (b.there > 0.2 && Math.hypot(b.x - foot.pos.x, b.y - foot.pos.y, b.z - foot.pos.z) < 25) popped++; }
    }
    folk.dispose(); birds.dispose(); litter.dispose();
  }
  check('somebody is about where he comes down, and has stopped', met >= 0.8 * TIMES && stopped >= 0.8 * met, `${met} of ${TIMES} landings, ${stopped} had stopped, ${looks} looked up`); check('nobody is see-through for longer than four tenths of a second', halfMost > 0 && halfMost < 0.45, `${num(halfMost)} s at most`); check('and walks on when he has seen enough', goesOn >= 0.85 * met, `${goesOn} of ${met}`);
  check('birds sit before him and go up as his feet touch', sat >= 0.55 * TIMES && before >= 0.85 * sat && gone >= 0.95 * sat && late === 0, `${sat} flocks, ${before} before him, ${gone} up within 1.2 s`); check('none of it appears beside him', popped === 0, popped); foot.mode = 'walk';
}
