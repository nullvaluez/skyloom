/** IMAGE: the shader gate, the reprojection numbers and the render scale, without a GPU. */
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);
register('../_alias-loader.mjs', import.meta.url);
globalThis.window = { location: { search: '', href: 'http://localhost/' }, addEventListener() {}, devicePixelRatio: 1, localStorage: { getItem: () => null } };
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `: ${detail}` : ''}`); };

// --- the gate -------------------------------------------------------------------------------------------------------
const { ShaderChunk, PerspectiveCamera, Vector3 } = await import('three');
const { gateShader } = await import('../../lib/fly/finish/image/shader-gate.js');
const head = '#version 300 es\n#define varying in\n#define texture2D texture\nprecision highp float;\n#define HIGH_PRECISION\n';
const frag = gateShader(`${head}void main(){ if (wbBayer4( gl_FragCoord.xy ) > .5) discard; gl_FragColor = texture2D(m, uv); }`);
check('a fragment shader gets the block, the lookups and the moving pattern', /#define FLY_IMAGE 1/.test(frag) && /uniform FlyFrame/.test(frag) && frag.includes('#define texture2D flyTex2D') && !frag.includes('#define texture2D texture\n') && frag.includes('wbBayer4(flyFragXY)'));
const vert = gateShader('#version 300 es\n#define varying out\n#define texture2D texture\nprecision highp float;\n#define HIGH_PRECISION\nvoid main(){}');
check('a vertex shader gets the block only', vert.includes('uniform FlyFrame') && !vert.includes('flyTex2D'));
const raw = '#version 300 es\nprecision highp float;\nvoid main(){}';
check('a raw shader passes untouched', gateShader(raw) === raw);
check('the tag is written by opaque materials only', /defined\( FLY_IMAGE \) && defined\( OPAQUE \)/.test(ShaderChunk.opaque_fragment));
check('fly_image compiles to neutral answers without the gate', /#else[\s\S]*float flyMipBias\(\)\{return 0\.;\}/.test(ShaderChunk.fly_image));

// --- light in the shade ------------------------------------------------------------------------------------------------
const { CSMShader } = await import('three/addons/csm/CSMShader.js');
const lit = (begin) => gateShader(`${head}${begin}\n${ShaderChunk.lights_fragment_maps}`);
for (const [name, begin] of [['three', ShaderChunk.lights_fragment_begin], ['the cascades', CSMShader.lights_fragment_begin]])
  check(`the light loop of ${name} asks the sky`, lit(begin).split('flyShade( geometryNormal, viewMatrix').length === 2 && lit(begin).includes('flyF.flags.x > 0.'));
const { applySkylight, expose, picture } = await import('../../lib/fly/finish/image/skylight.js');
const { frameData } = await import('../../lib/fly/finish/image/frame-block.js');
const lum = (a, i = 0) => 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2];
const sunAt = (deg, sun = 5.4) => { const y = Math.sin((deg * Math.PI) / 180), x = Math.sqrt(1 - y * y); return { sunDir: [x, y, 0], keyDir: [x, Math.abs(y), 0], keyColor: [1, 0.9, 0.8], sun: deg > 0 ? sun : 0.3, overcast: 0, night: Math.min(1, Math.max(0, (-2 - deg) / 10)), cityBounce: 0.5 }; };
const camera0 = new PerspectiveCamera(); camera0.updateMatrixWorld();
const seen = []; let step = 0;
for (let d = -20; d <= 70; d += 0.1) { const e = sunAt(d); applySkylight(e, {}); expose(camera0, 1, true); const now = [lum(frameData.amb), picture.exposure]; if (seen.length && d > -12) step = Math.max(step, ...now.map((v, i) => Math.abs(Math.log2(v / seen.at(-1)[i])))); seen.push(now); if (Math.abs(d) < 0.05) check('nobody else exposes the picture', e.exposure === 1 && e.exposureStops === 0 && e.fill === 0); }
check('the light of the hours has no steps', step < 0.1, `${step.toFixed(3)} stops in a tenth of a degree`);
applySkylight(sunAt(25), {});
const wall = 5.4 * 0.9 * Math.cos((25 * Math.PI) / 180) + lum(frameData.amb, 8), shade = lum(frameData.amb, 12);
check('a wall in the shade is three to four stops under the sunlit one', wall / shade > 7 && wall / shade < 17, `1 : ${(wall / shade).toFixed(1)}`);
const facing = (yaw, cut, dt) => { camera0.rotation.y = yaw; camera0.updateMatrixWorld(); applySkylight(sunAt(7), {}); expose(camera0, dt, cut); return picture.exposure; };
const away = facing(Math.PI / 2, true, 0.016), first = facing(-Math.PI / 2, false, 0.016), jump = facing(-Math.PI / 2, true, 0.016);
camera0.rotation.y = Math.PI / 2; camera0.updateMatrixWorld();
const under = (cover, sheet, deg) => { const e = { ...sunAt(deg), overcast: cover }; e.sun *= 1 - 0.7 * sheet; applySkylight(e, { sky: { field: { sheet } } }); expose(camera0, 1, true); return { opens: picture.exposure, land: lum(frameData.sunE) * Math.sin((deg * Math.PI) / 180) * (1 - 0.8 * cover) + lum(frameData.amb) }; };
const bright = under(0, 0, 14), grey = under(0.9, 1, 14);
check('a grey morning opens the picture and stays darker than a bright one', grey.opens > 1.5 * bright.opens && grey.opens * grey.land < 0.85 * bright.opens * bright.land, `exposure ${bright.opens.toFixed(2)} and ${grey.opens.toFixed(2)}, light on the land ${bright.land.toFixed(2)} and ${grey.land.toFixed(2)}`);
applySkylight(sunAt(25), {});
check('the eye takes its time to meet a low sun, but not across a cut', away > first && first > jump && away / first < 1.05 && away / jump > 1.3, `${away.toFixed(2)} ${first.toFixed(2)} ${jump.toFixed(2)}`);

// --- what moves by itself: its way on the screen, in the fifteen bits below zero of the scene's alpha -----------------
{
  const { DataUtils } = await import('three'), { TAG_GLSL } = await import('../../lib/fly/finish/image/chunk.js');
  const pack = (x, y, d) => { const q = [x, y].map((v) => Math.min(87, Math.max(-87, Math.floor(Math.sign(v) * Math.sqrt(Math.min(Math.abs(v) / 48, 1)) * 87 + d))) + 87); return -DataUtils.fromHalfFloat(1024 + q[0] * 175 + q[1]); };
  const read = (a) => { const c = (DataUtils.toHalfFloat(-a) & 0x7fff) - 1024; return [Math.floor(c / 175), c % 175].map((v) => { const s = v - 87; return (Math.sign(s) * s * s * 48) / 7569; }); };
  let worst = 0, wrong = 0;
  for (let i = 0; i < 4000; i++) { const p = [0, 1].map(() => (Math.random() - 0.5) * (i % 2 ? 4 : 90)), a = pack(...p, 0.5), b = read(a); if (!(a < 0) || !Number.isFinite(a)) wrong++; p.forEach((v, k) => { worst = Math.max(worst, Math.abs(b[k] - v) / (0.05 + 0.08 * Math.sqrt(Math.abs(v)))); }); }
  check('the way of a car comes back from the alpha as it went in', !wrong && worst < 1, `error at most ${worst.toFixed(2)} of (.05 + .08 sqrt(way)) px`);
  check('the chunk writes it and every pass reads it by the same rule', ShaderChunk.fly_image.includes('uint(1024+q.x*175+q.y)') && TAG_GLSL.includes('vec2(c/175,c%175)-87.') && ShaderChunk.opaque_fragment.includes('flyTagMoving( vFlyMove )'));
}

// --- the night: what lights the land opens the picture, a town is told by its built mass ---------------------------------
{
  const { bindCityMass, CITY_MASS_UNIFORMS: field } = await import('../../lib/fly/city-continuity-material.js');
  const { CITY_HEIGHT_LAYOUT: L, CITY_HEIGHT_PAD: PAD } = await import('../../lib/fly/city-height-grid.mjs');
  const width = L.columns * PAD, image = { width, data: new Uint8Array(4 * width * (L.top + Math.ceil(16 / L.columns) * PAD)) };
  bindCityMass({ image }); field.uCityGrid.value.set(-2e4, -2e4, 1e4, 0.76); field.uCityReady.value.fill(1);
  const night = (code, moonUp, dt = 0.016, at = 0) => { // code of the survey's height map everywhere: 16 is a metre of building on every metre of ground
    for (let i = 0; i < image.data.length; i += 4) image.data[i] = code;
    const y = Math.sin((moonUp * Math.PI) / 180), low = Math.min(1, 0.3 + 0.7 * Math.min(1, moonUp / 40)), e = { sunDir: [0, -0.8, 0.6], keyDir: [0, y, Math.sqrt(1 - y * y)], keyColor: [0.55, 0.7, 0.95], sun: 0.72 * low, nightSky: [0.05 + 0.04 * low, 0.08 + 0.06 * low, 0.13 + 0.09 * low], overcast: 0, night: 1, cityBounce: 1 };
    applySkylight(e, { flight: { pos: { x: at, z: 0 }, heading: 0 }, cinemaGeography: { aglM: 300 } }, dt); expose(camera0, 1, true); return { e, exposure: picture.exposure, town: picture.town };
  };
  const wood = night(8, 65, 0.016, 5e4), low = night(8, 8);
  let towers; for (let i = 0; i < 60; i++) towers = night(80, 65, 0.1);
  check('under a high full moon the country is seen at the hour\'s own exposure', Math.abs(Math.log2(wood.exposure / 3.3)) < 0.25 && wood.town < 0.05, wood.exposure.toFixed(2));
  check('under a low one the picture opens a little, never to daylight', low.exposure > 1.2 * wood.exposure && low.exposure < 2 * wood.exposure, low.exposure.toFixed(2));
  check('among towers most of the moon is lost and the lamps set the exposure', towers.town > 0.95 && towers.e.sun < 0.5 * wood.e.sun && towers.exposure < 3.3, `${towers.exposure.toFixed(2)}, moon ${towers.e.sun.toFixed(2)} of ${wood.e.sun.toFixed(2)}`);
  let steps = 0, had = towers.town; for (let i = 0; i < 60; i++) { const now = night(8, 65, 0.05).town; steps = Math.max(steps, Math.abs(now - had)); had = now; }
  check('a town comes and goes without a step', had < 0.05 && steps < 0.1, steps.toFixed(3));
}

// --- the hours, the sun, the lens ----------------------------------------------------------------------------------------
const { displayAt } = await import('../../lib/fly/finish/image/display.js');
{
  // A comment before the last word of a line once took a uniform with it, and the whole world was grey.
  const { readFileSync } = await import('node:fs'), text = readFileSync(new URL('../../lib/fly/finish/image/display.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, ''), words = ['uCurve', 'uForm', 'uDim', 'uLift', 'uGain', 'uShade', 'uHue', 'uSat'];
  check('the display sets every number its curve reads', words.every((w) => text.includes(`u.${w}.value.set(`)), words.filter((w) => !text.includes(`u.${w}.value.set(`)).join(' '));
}
let gap = 0, last = null;
for (let d = -20; d <= 80; d += 0.25) { const o = { ...displayAt(d) }; if (Object.values(o).some((v) => !Number.isFinite(v))) gap = Infinity; if (last) for (const k in o) gap = Math.max(gap, Math.abs(o[k] - last[k])); last = o; }
check('the display knows every hour and has no step', gap < 0.15 && Object.keys(last).length > 15, `${gap.toFixed(3)} in a quarter of a degree`);

const { flyView, beginView, viewPair } = await import('../../lib/fly/finish/image/view.js');
const { createSunGlare } = await import('../../lib/fly/finish/image/sun-glare.js');
const eye0 = new PerspectiveCamera(58, 32 / 9, 2.5, 6e5), size0 = { scale: 1, outW: 5120, outH: 1440, renderW: 5120, renderH: 1440 };
let drawn = 0; const glare = createSunGlare(), noGl = { setRenderTarget() {}, render() { drawn++; } };
const turn = (yaw, deg, sunDeg = 20) => { eye0.rotation.set((deg * Math.PI) / 180, yaw, 0, 'YXZ'); beginView(eye0, { x: 0, z: 0 }, 1 / 60, size0); const a = (sunDeg * Math.PI) / 180; drawn = 0; glare.render(noGl, null, { dir: [0, Math.sin(a), -Math.cos(a)], light: [3, 2, 1], deg: sunDeg }); return { at: glare.quad.uniforms.uAt.value.clone(), on: glare.uniforms.uSunE.value.x > 0, drawn }; };
const straight = turn(0, 20), high = turn(0, 0), leaving = [0.3, 0.6, 0.9, 1.2, 1.5].map((y) => turn(y, 0)).at(-1), cutAway = turn(Math.PI, 0), down = turn(0, 0, -5);
check('the sun is found where it stands', Math.abs(straight.at.x - 0.5) < 1e-6 && Math.abs(straight.at.y - 0.5) < 1e-6 && high.at.y > 0.8 && high.at.z > 0 && straight.on, `${high.at.y.toFixed(3)} of the height, looking level at 20 degrees`);
check('its glare fades as it leaves the picture, and ends with a cut or under the horizon', leaving.at.z === 0 && leaving.drawn === 1 && leaving.on && !cutAway.on && !down.on);
for (const y of [0, 0.3, 0.6, 0.9, 1.2, ...Array(100).fill(1.5)]) turn(y, 0);
check('after that it costs nothing', turn(1.5, 0).drawn === 0 && !turn(1.5, 0).on);

const { lensPoint, throughLens } = await import('../../lib/fly/finish/image/still.js');
const lensed = { radiusM: 0.05, focusM: 30 }, cam1 = new PerspectiveCamera(40, 1.5, 0.5, 1e5); cam1._reversedDepth = true; cam1.updateProjectionMatrix(); cam1.position.set(5, 100, -7); cam1.rotation.set(-0.2, 0.7, 0.1); cam1.updateMatrixWorld();
const sharp = new Vector3(1.2, -0.8, -30).applyMatrix4(cam1.matrixWorld), far = new Vector3(1.2, -0.8, -300).applyMatrix4(cam1.matrixWorld), asItWas = [...cam1.projectionMatrix.elements, ...cam1.matrixWorldInverse.elements];
let move = 0, blur = 0, sum = [0, 0], inner = 0; const s0 = sharp.clone().project(cam1), f0 = far.clone().project(cam1);
for (let i = 0; i < 256; i++) { const [x, y] = lensPoint(i); sum[0] += x / 256; sum[1] += y / 256; if (Math.hypot(x, y) < Math.SQRT1_2) inner++; const back = throughLens(cam1, lensed, i); cam1.updateMatrixWorld(); move = Math.max(move, sharp.clone().project(cam1).distanceTo(s0)); blur = Math.max(blur, Math.abs(far.clone().project(cam1).x - f0.x)); back(); }
check('through an open lens the focus stands still and the distance spreads', move < 1e-6 && blur > 0.001 && blur < 0.01, `${move.toExponential(1)} against ${blur.toFixed(4)} of the half width`);
check('the lens is evenly covered', Math.hypot(...sum) < 0.02 && Math.abs(inner / 256 - 0.5) < 0.04, `${inner} of 256 in the inner half`);
check('and the camera is given back as it was', asItWas.every((v, i) => Math.abs(v - [...cam1.projectionMatrix.elements, ...cam1.matrixWorldInverse.elements][i]) < 1e-9));

// --- the reprojection: resolve.js before(), step by step, with the numbers view.js publishes ----------------------------
const NEAR = 2.5, FAR = 600000, size = { scale: 0.667, outW: 5120, outH: 1440, renderW: 3416, renderH: 960 };
const camera = new PerspectiveCamera(60, 5120 / 1440, NEAR, FAR);
camera._reversedDepth = true; camera.updateProjectionMatrix();
let worst = 0, seed = 7;
const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + ((b - a) * seed) / 2147483647; };
for (let n = 0; n < 300; n++) {
  const anchor = { x: rnd(-2e7, 2e7), z: rnd(-8e6, 8e6) }, rebase = n % 5 === 0;
  const eye = new Vector3(anchor.x + rnd(-9000, 9000), rnd(30, 9000), anchor.z + rnd(-9000, 9000)), yaw = rnd(-3, 3), step = rnd(0, 12);
  const place = (e, a, y, roll, fov) => { camera.fov = fov; camera.updateProjectionMatrix(); camera.position.set(e.x - a.x, e.y, e.z - a.z); camera.rotation.set(rnd(-0.4, 0.2), y, roll, 'YXZ'); };
  place(eye, anchor, yaw, 0.1, 62); beginView(camera, anchor, 1 / 60, size);
  const point = new Vector3(rnd(-0.9, 0.9), rnd(-0.9, 0.9), 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(Math.exp(rnd(2, 12))).add(eye);
  const was = point.clone().sub(new Vector3(anchor.x, 0, anchor.z)).project(camera);
  const eye2 = eye.clone().add(new Vector3(Math.sin(yaw) * step, rnd(-1, 1), Math.cos(yaw) * step)), a2 = rebase ? { x: Math.round(eye2.x / 704) * 704, z: Math.round(eye2.z / 704) * 704 } : anchor;
  place(eye2, a2, yaw + rnd(-0.01, 0.01), 0.12, 62.3); beginView(camera, a2, 1 / 60, size);
  const p = point.clone().sub(new Vector3(a2.x, 0, a2.z)), view = p.clone().applyMatrix4(camera.matrixWorldInverse), now = p.clone().project(camera);
  if (view.z > -NEAR || Math.abs(was.z) > 1) continue;
  const c = viewPair.now, l = viewPair.was, dist = c.z[1] / (now.z + c.z[0]);
  const v = [(now.x + c.p[2]) / c.p[0] * dist, (now.y + c.p[3]) / c.p[1] * dist, -dist], mul = (m, x) => [0, 1, 2].map((i) => m[i] * x[0] + m[i + 3] * x[1] + m[i + 6] * x[2]);
  const o = mul(c.M, v), move = flyView.eye.clone().sub(flyView.prevEye), q = mul(l.V, [o[0] + move.x, o[1] + move.y, o[2] + move.z]);
  const x = l.p[0] * q[0] / -q[2] - l.p[2], y = l.p[1] * q[1] / -q[2] - l.p[3];
  worst = Math.max(worst, Math.hypot((x - was.x) * 2560, (y - was.y) * 720));
}
check('a point is found again where it was, rebases included', worst < 0.05, `worst ${worst.toFixed(4)} output px`);

// --- the render scale -------------------------------------------------------------------------------------------------
const { createScale } = await import('../../lib/fly/finish/image/scale.js');
let clock = 0; Object.defineProperty(performance, 'now', { configurable: true, value: () => clock });
/** cost(scale, t): { page: ms from first draw to last, card: ms from the first draw until the card is done }, or the card alone. jumps: s at which one is somewhere else, behind a curtain for a second. */
function fly(cost, seconds, { out = { x: 5120, y: 1440 }, jumps = [0], timer = true } = {}) {
  let t = 0, now = null; const queue = [];
  const gl = { QUERY_RESULT: 1, QUERY_RESULT_AVAILABLE: 2, createQuery: () => ({}), beginQuery() {}, endQuery() { queue.push(now.card); }, deleteQuery() {}, getParameter: () => false,
    getQueryParameter: (q, k) => (k === 2 ? queue.length > 1 : queue.shift() * 1e6), getExtension: () => (timer ? { TIME_ELAPSED_EXT: 3, GPU_DISJOINT_EXT: 4 } : null) };
  const scale = createScale({ getContext: () => gl }), seen = [];
  for (; t < seconds; t += 1 / 60) {
    const s = scale.current(out), c = cost(s, t), since = t - Math.max(...jumps.filter((x) => x <= t)); now = c.card === undefined ? { page: 1, card: c } : c; seen.push(s);
    scale.begin(jumps.filter((x) => x <= t).length, since < 1); clock += now.page; scale.end(1 / 60); clock += 1000 / 60 - now.page;
  }
  return { seen, at: (sec) => seen[Math.min(seen.length - 1, Math.round(sec * 60))], changes: scale.stats.changes, late: seen.slice(600).filter((s, i, a) => i && s !== a[i - 1]).length, pump: seen.reduce((m, s, i) => { if (i && s > seen[i - 1] && !jumps.some((x) => Math.abs(i / 60 - x) < 0.1)) { let j = i - 1; while (j > 0 && seen[j] >= seen[j - 1]) j--; if (j > 0) return Math.min(m, (i - j) / 60); } return m; }, Infinity) }; // pump: s from a step down to the next step up
}
const today = (s) => 2.5 + 16 * s * s, heavy = (s) => 5 + 28 * s * s, wave = (s, t) => (1 + 0.12 * Math.sin(t * 2)) * (2.5 + 20 * s * s);
flyView.cut = false;
const a = fly(today, 40), b = fly(heavy, 30), c = fly(wave, 60), d = fly(() => 3, 40);
check('a light load ends above the first scale', a.at(40) > 0.667 && today(a.at(40)) < 13, `${a.at(0)} to ${a.at(40)}`);
check('a heavy load ends below thirteen milliseconds, or at .58', heavy(b.at(30)) < 13.1 || b.at(30) <= 0.58, `${b.at(30)}, ${heavy(b.at(30)).toFixed(1)} ms; at 5 s ${b.at(5)}`);
check('a load that breathes does not make the scale swing', c.late <= 4, `${c.late} changes after 10 s`);
check('an idle card ends at full size', d.at(40) === 1, `${d.at(12)} at 12 s, ${d.at(40)}`);
const over = fly((s) => 6 + 40 * s * s, 40);
check('under .58 goes only a card that is far over its time there', b.at(30) === 0.58 && over.at(40) < 0.58, `${b.at(30)} at ${heavy(0.58).toFixed(1)} ms, ${over.at(40)} where .58 takes ${(6 + 40 * 0.58 ** 2).toFixed(1)}`);
// The quiet PC of 25 December (PACE, window1.txt), 5120x1440: median and 95 % of the reading, first draw to last. The page hands its draws over in 6 to 7.5 ms and in every tenth picture
// stands still for 7 to 9 more; the card has little to do after that. While a place loads, the card itself is busy. The governor before this one ended at .5 and .62 on these numbers.
let grain = 7; const chance = () => (grain = (grain * 16807) % 2147483647) / 2147483647, bell = () => chance() + chance() + chance() - 1.5;
const tonight = (page, still, long, jumps) => (s, t) => { const since = t - Math.max(...jumps.filter((x) => x <= t)), loads = since < 6.5, p = page + 0.5 * bell() + (chance() < still ? long * (0.6 + 0.8 * chance()) : 0) + (loads ? 2 : 0); return { page: p, card: p + 0.9 + 4.4 * s * s + 0.3 * bell() + (loads ? 5 + 2 * bell() : 0) }; };
for (const [name, page, still, long, median, p95] of [['Lower Manhattan', 6.6, 0.09, 7.5, 8.6, 15.4], ['Powell', 5.9, 0.09, 8.5, 8.6, 19.6], ['over Manhattan', 6.8, 0.12, 9.5, 10.2, 19.9]]) {
  const jumps = [0, 60], cost = tonight(page, still, long, jumps), r = fly(cost, 120, { jumps }), ms = Array.from({ length: 3000 }, () => cost(0.5, 30).card).sort((x, y) => x - y);
  check(`${name} on the quiet PC: two thirds or more at any time after the first seconds, and climbing`, Math.min(...r.seen.slice(1200, 3600), ...r.seen.slice(4800)) >= 0.667 && r.at(59) >= 0.77 && r.at(119) >= 0.77 && Math.min(...r.seen) >= 0.58 && r.at(61) === 0.667 && r.pump > 4, `${r.at(2)} at 2 s, ${r.at(10)} at 10, ${r.at(20)} at 20, ${r.at(59)} at 59; after a jump ${r.at(61)}, ${r.at(80)}, ${r.at(119)}; never up within ${r.pump.toFixed(1)} s of a step down; the model reads ${ms[1500].toFixed(1)} / ${ms[2850].toFixed(1)} ms at .5, measured ${median} / ${p95}`);
}
// The page's own time is no reason for a softer picture: 15 ms of it here, while the card is soon done.
const slow = fly((s, t) => { const page = 15 + 0.4 * Math.sin(t * 3); return { page, card: page + 1 + 3 * s * s }; }, 60);
check('a slow page does not make the picture soft', Math.min(...slow.seen) >= 0.667, `${slow.at(0)}, down to ${Math.min(...slow.seen)}`);
const both = fly((s, t) => ({ page: 9, card: Math.max(9, 5 + 26 * s * s) + 1 }), 60);
check('beside a page of nine milliseconds a card that needs more is given less', both.at(60) < 0.667 && 5 + 26 * both.at(60) ** 2 < 14.5, `${both.at(60)}, ${(5 + 26 * both.at(60) ** 2).toFixed(1)} ms`);
const blind = fly(() => 3, 30, { timer: false });
check('without a timer the picture stays at two thirds', blind.at(0) === 0.667 && blind.at(30) === 0.667, `${blind.at(0)} to ${blind.at(30)}`);
process.exitCode = bad ? 1 : 0;
