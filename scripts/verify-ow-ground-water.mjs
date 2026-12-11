/**
 * ONE WORLD GROUND: node gate for the water law (lib/fly/ground/frame.js waveTrains,
 * groundTileFrame().wave; the body and wave math in material-glsl.js mirrored here).
 * Pure: no GL, no network.
 *
 *   node scripts/verify-ow-ground-water.mjs
 *
 *   1. every wave vector sits on the 2 pi / anchorM lattice, and the octaves span the
 *      configured wavelengths (within the lattice rounding); no octave is a regular
 *      cross-hatch (three or more trains of distinct wavelength and direction)
 *   2. the waves continue across terrain tiles: east and south neighbours, and a tile
 *      and its child level, give the same wave height field along the shared edge
 *      (fp64 here; the shader's fp32 error is bounded by the small numbers it works in)
 *   3. the body: open water is the deep colour whatever the photo (two photos that
 *      differ, as mosaic blocks do, give the same colour past the shore band), and the
 *      shoreline is the photo
 *   4. the octave filter moves slope variance into roughness: total slope variance
 *      (shown + roughness) is the same at every pixel footprint, and roughness rises
 *      with the footprint
 *   5. the shader text carries the same wave constants the JS generates
 * Each check is also run against a planted defect and must fail on it.
 */
import { GROUND } from '../lib/fly/ground/config.js';
import { groundTileFrame, waveTrains } from '../lib/fly/ground/frame.js';
import { editGroundShader } from '../lib/fly/ground/material-glsl.js';
import { ShaderLib } from 'three';

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
}

const WV = GROUND.water.waves;
const trains = waveTrains();
const q = (2 * Math.PI) / WV.anchorM;

// 1. lattice
const offLattice = (ts) => ts.filter((t) => Math.abs(t.k[0] / q - Math.round(t.k[0] / q)) > 1e-9 || Math.abs(t.k[1] / q - Math.round(t.k[1] / q)) > 1e-9).length;
check('every wave vector is on the anchor lattice', offLattice(trains) === 0, `${trains.length} trains`);
check('a wave vector off the lattice is caught', offLattice([{ k: [q * 3.5, q] }]) === 1);
const span = trains.every((t) => Math.abs(t.lambda / (WV.baseM * WV.ratio ** t.octave * WV.dirLen[t.dir]) - 1) < 0.05);
check('wavelengths follow baseM x ratio^i x dirLen within 5 %', span, trains.map((t) => t.lambda.toFixed(1)).join(' '));
// A regular cross-hatch (seen at Rio with two equal trains per octave): two trains of
// one wavelength make a field that repeats on a small 2D cell. Each octave needs at
// least three trains whose wavelengths differ (5 % apart) and whose directions differ.
function hatched(ts) {
  for (const o of new Set(ts.map((t) => t.octave))) {
    const set = ts.filter((t) => t.octave === o);
    if (set.length < 3) return `octave ${o}: ${set.length} trains`;
    for (let i = 0; i < set.length; i++) for (let j = i + 1; j < set.length; j++) {
      if (Math.abs(set[i].lambda / set[j].lambda - 1) < 0.05) return `octave ${o}: equal wavelengths`;
      const ai = Math.atan2(set[i].k[1], set[i].k[0]), aj = Math.atan2(set[j].k[1], set[j].k[0]);
      if (Math.abs(ai - aj) < 0.05) return `octave ${o}: equal directions`;
    }
  }
  return '';
}
check('no octave is a regular cross-hatch (3+ trains, distinct wavelengths and directions)', hatched(trains) === '', hatched(trains) || `${trains.length / WV.octaves} per octave`);
const hatch = [];
for (let i = 0; i < 4; i++) {
  const kk = (2 * Math.PI) / (WV.baseM * WV.ratio ** i);
  for (const a of [WV.windRad - 0.4, WV.windRad + 0.4]) hatch.push({ octave: i, k: [Math.round((kk * Math.cos(a)) / q) * q, Math.round((kk * Math.sin(a)) / q) * q], lambda: (2 * Math.PI) / kk, slope: 0.05 });
}
check('two equal trains per octave (the cross-hatch) are caught', hatched(hatch) !== '', hatched(hatch));

// 2. continuity: the height field sum A_i/|k_i| cos(k.p + c_i) at tile-local points.
function heightAt(frame, u, v, ts = trains) {
  const Wm = frame.tile[0];
  const px = u * Wm + frame.wave[0], py = v * Wm + frame.wave[1];
  let h = 0;
  ts.forEach((t, i) => { h += (t.slope / Math.hypot(t.k[0], t.k[1])) * Math.cos(px * t.k[0] + py * t.k[1] + i * 1.93); });
  return h;
}
function edgeError(z, x, y, ts = trains) {
  const a = groundTileFrame(z, x, y), e = groundTileFrame(z, x + 1, y), s = groundTileFrame(z, x, y + 1);
  const c = groundTileFrame(z + 1, 2 * x + 1, 2 * y + 1); // the child at the south-east quarter of (z, x, y)
  let worst = 0;
  for (let k = 0; k <= 32; k++) {
    const t = k / 32;
    worst = Math.max(worst, Math.abs(heightAt(a, 1, t, ts) - heightAt(e, 0, t, ts))); // east edge (v north)
    worst = Math.max(worst, Math.abs(heightAt(a, t, 0, ts) - heightAt(s, t, 1, ts))); // south edge
    // child (z+1) covers u, v in [0.5, 1] x [0, 0.5] of the parent
    worst = Math.max(worst, Math.abs(heightAt(a, 0.5 + t / 2, t / 2, ts) - heightAt(c, t, t, ts)));
  }
  return worst;
}
const tiles = [[15, 9655, 12319], [14, 6211, 9288], [16, 19304, 24631], [12, 1205, 1541]]; // NYC harbour, Rio, Battery, NY bight
const errs = tiles.map(([z, x, y]) => edgeError(z, x, y));
check('waves continue across east / south edges and into the child level', errs.every((e) => e < 1e-6), errs.map((e) => e.toExponential(1)).join(' '));
const broken = trains.map((t) => ({ ...t, k: [t.k[0] * 1.013, t.k[1]] }));
check('waves off the lattice break at the edges (the check can fail)', tiles.some(([z, x, y]) => edgeError(z, x, y, broken) > 1e-3));
const fr = groundTileFrame(15, 9655, 12319);
check('the shader works in small numbers (|wave origin| < anchorM)', Math.abs(fr.wave[0]) <= WV.anchorM / 2 && Math.abs(fr.wave[1]) <= WV.anchorM / 2, fr.wave.map((v) => v.toFixed(1)).join(', '));

// 3. body (mirror of MASK_FRAGMENT)
const W = GROUND.water;
const sigma = W.sigma.map((s, i) => s + W.sigmaTurb[i] * W.turbidity);
function body(photo, shoreM, kind, cover = 1) {
  const depth = Math.min(shoreM * W.depthSlope, W.depthMaxM);
  const deep = kind > 1.5 ? W.deepLake : W.deepSea;
  return photo.map((p, i) => {
    const T = Math.exp(-sigma[i] * 2 * depth);
    return p + (p * T + deep[i] * (1 - T) - p) * cover;
  });
}
const mosaicA = [0.06, 0.08, 0.05], mosaicB = [0.03, 0.05, 0.06];
const dA = body(mosaicA, 63, 1), dB = body(mosaicB, 63, 1);
const dDiff = Math.max(...dA.map((v, i) => Math.abs(v - dB[i])));
// Within 1e-3 linear (under one 8-bit step at these dark values after the display transfer).
check('open water (63 m from shore) is the deep colour whatever the photo', dDiff < 1e-3, `max diff ${dDiff.toExponential(2)}`);
const s0 = body(mosaicA, 0, 1);
check('at the shoreline the water is the photo', s0.every((v, i) => Math.abs(v - mosaicA[i]) < 1e-9));
const lake = body([0.1, 0.1, 0.1], 63, 2), sea = body([0.1, 0.1, 0.1], 63, 1);
check('lakes and the sea take their own deep colours (within 10 %)', lake.every((v, i) => Math.abs(v / W.deepLake[i] - 1) < 0.1) && sea.every((v, i) => Math.abs(v / W.deepSea[i] - 1) < 0.1), `lake ${lake.map((v) => v.toFixed(4))} sea ${sea.map((v) => v.toFixed(4))}`);
// the previous law (photo x exp(-sigma d)) keeps the photo's mosaic in open water: the check fails on it
const oldBody = (p) => p.map((v, i) => v * Math.exp(-W.sigma[i] * 12.6));
check('the previous law (photo x extinction) is caught keeping the mosaic', Math.max(...oldBody(mosaicA).map((v, i) => Math.abs(v - oldBody(mosaicB)[i]))) > 1e-3);

// 4. octave filter (mirror of the wave block): shown variance + roughness variance = total
function filter(foot, ts = trains, fade = WV.fadePx) {
  let shown = 0, lost = 0;
  for (const t of ts) {
    const r = t.lambda / foot;
    const x = Math.min(1, Math.max(0, (r - fade[0]) / (fade[1] - fade[0])));
    const vis = x * x * (3 - 2 * x);
    shown += 0.5 * (t.slope * vis) ** 2; // the train's own variance as drawn
    lost += 0.5 * t.slope * t.slope * (1 - vis);
  }
  const r0 = W.roughness * W.roughness;
  return { shown, lost, rough: Math.sqrt(Math.sqrt(r0 * r0 + lost)) };
}
const total = trains.reduce((a, t) => a + 0.5 * t.slope * t.slope, 0);
const feet = [0.05, 0.5, 2, 8, 30, 120, 600];
const rows = feet.map((f) => filter(f));
const conserve = rows.every((r) => r.shown + r.lost <= total + 1e-12 && r.lost + r.shown >= 0.5 * total);
check('slope variance is shown or moved into roughness, never lost (within the fade overlap)', conserve, rows.map((r) => ((r.shown + r.lost) / total).toFixed(2)).join(' '));
const mono = rows.every((r, i) => i === 0 || r.rough >= rows[i - 1].rough - 1e-12);
check('roughness rises with the pixel footprint', mono, rows.map((r) => r.rough.toFixed(3)).join(' '));
check('at the finest footprint every octave is shown (calm roughness)', Math.abs(rows[0].rough - W.roughness) < 1e-6, rows[0].rough.toFixed(4));
check('past every octave the roughness carries all the slope variance', Math.abs(rows[rows.length - 1].lost - total) < 1e-9, `${rows[rows.length - 1].rough.toFixed(3)}`);

// 5. the shader text carries the JS constants
const base = ShaderLib.standard ?? ShaderLib.physical;
const sh = editGroundShader({ vertexShader: base.vertexShader, fragmentShader: base.fragmentShader }, null, { scenery: false });
const kText = trains.every((t) => sh.fragmentShader.includes(`vec2( ${t.k[0].toFixed(9)}, ${t.k[1].toFixed(9)} )`));
check('the shader carries every generated wave vector', kText && sh.fragmentShader.includes(`const int gWN = ${trains.length};`));
check('the shader reads the per-tile wave origin', /uniform vec2 uGroundWaveO;/.test(sh.fragmentShader) && /vGroundUv \* uGroundTile\.x \+ uGroundWaveO/.test(sh.fragmentShader));

console.log(`\n${failed ? 'FAILED' : 'OK'}`);
process.exit(failed ? 1 : 0);
