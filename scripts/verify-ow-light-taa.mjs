/**
 * ONE WORLD LIGHT: node gate for the temporal anti-aliasing pass
 * (lib/fly/light/taa.js) and its place in the pass list. No browser.
 *
 *   node scripts/verify-ow-light-taa.mjs
 *
 * The reprojection is checked as arithmetic: a static world point, drawn
 * bent by two different frames' bends and seen through two different
 * cameras, must land where the last frame drew it.
 */
import { register } from 'node:module';

let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};

globalThis.window = { location: { search: '', href: 'http://localhost/' } };
register('./_node-resolve.mjs', import.meta.url);
register('./_alias-loader.mjs', import.meta.url);
const imp = (rel) => import(new URL(`../${rel}`, import.meta.url).href);
const THREE = await imp('node_modules/three/build/three.module.js');
const T = await imp('lib/fly/light/taa.js');
const { LIGHT_CONFIG } = await imp('lib/fly/light/config.js');
const c = LIGHT_CONFIG.taa;

// (1) the jitter sequence
{
  const seq = Array.from({ length: c.sequence }, (_, n) => T.taaJitter(n, c.sequence));
  const inside = seq.every(([x, y]) => x > -0.5 && x < 0.5 && y > -0.5 && y < 0.5);
  const mx = seq.reduce((s, [x]) => s + x, 0) / seq.length, my = seq.reduce((s, [, y]) => s + y, 0) / seq.length;
  const distinct = new Set(seq.map(([x, y]) => `${x.toFixed(4)},${y.toFixed(4)}`)).size === seq.length;
  check('1 Halton(2,3) jitter: inside the pixel, distinct, centred within a sixteenth of a pixel', inside && distinct && Math.abs(mx) < 1 / 16 && Math.abs(my) < 1 / 16, `mean ${mx.toFixed(3)}, ${my.toFixed(3)}`);
  check('2 the sequence repeats', T.taaJitter(c.sequence, c.sequence).join() === T.taaJitter(0, c.sequence).join());
  check('3 halton(1..4, 2) = 1/2, 1/4, 3/4, 1/8', [1, 2, 3, 4].map((i) => T.halton(i, 2)).join() === [0.5, 0.25, 0.75, 0.125].join());
}

// (2) reprojection through the bend: a static point
{
  const bendDrop = (p, b) => [p[0], p[1] - ((p[0] - b.cx) ** 2 + (p[2] - b.cz) ** 2) * b.k, p[2]];
  const world = [1800, 40, -5200]; // an unbent point on the ground
  const prevB = { cx: 0, cz: 0, k: 1 / (2 * 6.4e6) }, nowB = { cx: 120, cz: -340, k: 1 / (2 * 6.4e6) * 1.02 };
  const drawnNow = bendDrop(world, nowB), drawnPrev = bendDrop(world, prevB);
  const re = T.rebend(drawnNow, nowB, prevB);
  const err = Math.hypot(re[0] - drawnPrev[0], re[1] - drawnPrev[1], re[2] - drawnPrev[2]);
  check('4 rebend: this frame\'s drawn point maps to the last frame\'s drawn point exactly', err < 1e-6, `err ${err.toExponential(2)} m; the bend moved it ${(drawnNow[1] - drawnPrev[1]).toFixed(2)} m`);
  // Through two cameras: the point projects to the same pixel the last frame drew it at.
  const camPrev = new THREE.PerspectiveCamera(60, 16 / 9, 1, 2e5);
  camPrev.position.set(0, 900, 0);
  camPrev.lookAt(1800, 0, -5200);
  camPrev.updateMatrixWorld(true);
  const camNow = camPrev.clone();
  camNow.position.set(120, 905, -340);
  camNow.lookAt(1810, 0, -5250);
  camNow.updateMatrixWorld(true);
  const proj = (cam, p) => new THREE.Vector3(...p).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix);
  const a = proj(camPrev, drawnPrev), b = proj(camPrev, re);
  const naive = proj(camPrev, drawnNow);
  const px = (v, w) => Math.hypot((v.x - w.x) * 960, (v.y - w.y) * 540);
  // Per frame the bend's own motion is small (0.04 px here, for a bend centre
  // that moved 360 m); the gate holds the bend-aware path exact and reports
  // the bend-blind miss, which grows with range and with the bend's change.
  check('5 the reprojected pixel is the last frame\'s pixel (1920x1080)', px(a, b) < 1e-3 && px(a, naive) > px(a, b), `bend-aware ${px(a, b).toExponential(2)} px, bend-blind ${px(a, naive).toFixed(2)} px`);
}

// (2b) a still camera reads its history in place: the resolve's arithmetic
// (depth through the JITTERED inverse projection, the last frame's unjittered
// view-projection, plus half the jitter) returns the pixel's own centre.
{
  const cam = new THREE.PerspectiveCamera(60, 16 / 9, 1, 2e5);
  cam.position.set(0, 600, 0);
  cam.lookAt(1000, 0, -3000);
  cam.updateMatrixWorld(true);
  const prevVP = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  const pass = new T.OwTaaPass(cam, {});
  pass.ready = true;
  let worst = 0, worstBlind = 0;
  for (let n = 0; n < 8; n++) {
    pass.frame = n;
    pass.jitterBegin(cam, 1920, 1080);
    for (const [u, v] of [[0.5, 0.4], [0.2, 0.3], [0.8, 0.45]]) {
      // the depth this pixel holds: the world point the jittered projection put here
      const ndc = new THREE.Vector3(u * 2 - 1, v * 2 - 1, 0.6);
      const view = ndc.clone().applyMatrix4(cam.projectionMatrixInverse);
      const w = view.clone().applyMatrix4(cam.matrixWorld);
      const c = new THREE.Vector4(w.x, w.y, w.z, 1).applyMatrix4(prevVP);
      const pu = c.x / c.w * 0.5 + 0.5, pv = c.y / c.w * 0.5 + 0.5;
      worstBlind = Math.max(worstBlind, Math.hypot((pu - u) * 1920, (pv - v) * 1080));
      worst = Math.max(worst, Math.hypot((pu + pass.jitter.x * 0.5 - u) * 1920, (pv + pass.jitter.y * 0.5 - v) * 1080));
    }
    pass.jitterEnd(cam);
  }
  pass.dispose();
  check('5b a still camera reads its history at the pixel centre (jitter removed), not at the jittered sample', worst < 1e-3 && worstBlind > 0.05 && /uJitter \* 0\.5/.test(T.TAA_RESOLVE_GLSL), `with ${worst.toExponential(2)} px, without ${worstBlind.toFixed(2)} px`);
}

// (2c) the output is sharpened and clamped; the history is not
{
  const pass = new T.OwTaaPass(new THREE.PerspectiveCamera(), {});
  check('5c the displayed copy is a clamped unsharp mask; the resolve (the history) is not sharpened',
    /uSharp/.test(T.TAA_OUTPUT_GLSL) && /clamp\( c \+ uSharp/.test(T.TAA_OUTPUT_GLSL) && !/uSharp/.test(T.TAA_RESOLVE_GLSL)
      && pass.copyMaterial.fragmentShader === T.TAA_OUTPUT_GLSL && pass.copyUniforms.uSharp.value === c.sharpen && pass.copyUniforms.uTexel === pass.uniforms.uTexel);
  pass.dispose();
}

// (3) the jitter is applied and removed exactly
{
  const cam = new THREE.PerspectiveCamera(60, 16 / 9, 1, 2e5);
  const before = cam.projectionMatrix.clone();
  // React may build a memoised pass twice and keep one (dev double render):
  // the active pass is the one the composer initialised, not the last built.
  const orphan = new T.OwTaaPass(cam, {});
  const built = T.activeTaa();
  const pass = new T.OwTaaPass(cam, {});
  pass.initialize({});
  const initialised = T.activeTaa() === pass && built !== orphan;
  pass.jitterBegin(cam, 1920, 1080);
  const moved = !cam.projectionMatrix.equals(before);
  const inv = cam.projectionMatrixInverse.clone().multiply(cam.projectionMatrix);
  const ident = inv.elements.every((v, i) => Math.abs(v - (i % 5 === 0 ? 1 : 0)) < 1e-9);
  pass.jitterEnd(cam);
  check('6 jitterBegin shifts the projection (and its inverse), jitterEnd restores it bit for bit', moved && ident && cam.projectionMatrix.equals(before));
  check('7 the pass the composer initialised is the active one (building one is not enough)', initialised && T.activeTaa() === pass);
  orphan.dispose();
  check('7b disposing an orphan leaves the live pass active', T.activeTaa() === pass);
  pass.dispose();
  check('8 dispose clears the active pass', T.activeTaa() === null);
  check('9 the resolve reads depth, history and the bend, and clips in YCoCg', /uBendPrev/.test(T.TAA_RESOLVE_GLSL) && /owYcc/.test(T.TAA_RESOLVE_GLSL) && /uTaa\.z/.test(T.TAA_RESOLVE_GLSL) && /owHistory\( prev \)/.test(T.TAA_RESOLVE_GLSL));
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
