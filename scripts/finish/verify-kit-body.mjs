/** One's own body out of the aircraft (lib/fly/finish/foot/kit/: skin.js, arms.js, feet.js, self.js): what is in its file, that a hand is a hand on both sides, that arms are as long as arms are, hold what they hold and stand in the picture and that the altimeter tells the height. His legs: verify-kit-boots.mjs. */
import { readFileSync } from 'node:fs';
import { glsl } from './_glsl-run.mjs';
import { FIELD, jump, worn } from './_kit-outing.mjs';
import { posed as skin, turned } from './_kit-looks.mjs';

const imp = (p) => import(`../../lib/fly/${p}`), file = (p) => readFileSync(new URL(`../../public${p}`, import.meta.url));
const { unpackBody } = await imp('finish/foot/kit/skin.js'), { BONES, GRIPS, KNOT, LENGTH, REACH, SIDE, TRUNK, bone, createArms, fingers, guide } = await imp('finish/foot/kit/arms.js');
const { EARS, LINKS } = await imp('finish/foot/kit/pattern.js'), { CORD } = await imp('finish/foot/kit/pose.js'), { DEPTH, STUFF, VERTEX, FRAGMENT } = await imp('finish/foot/kit/body-glsl.js');
let bad = 0; const check = (name, ok, detail = '') => { if (!ok) bad++; process.exitCode = bad ? 1 : 0; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); }, num = (v, n = 2) => (Number.isFinite(v) ? v.toFixed(n) : String(v));
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// ---- the file ----
const zipped = file('/finish/foot/body.bin'), paint = JSON.parse(file('/finish/foot/body-skin/pack.json')), pages = Object.values(paint.maps).flatMap((m) => m.files).reduce((s, f) => s + file(`/finish/foot/body-skin/${f}`).length, 0), B = await unpackBody(zipped), n = B.corners, kindOf = (i) => B.aBone[i * 4 + 3];
check('the names of its bones are those the arms are told in', B.bones.join() === [...SIDE, 'trunk'].join(), B.bones.length);
check('every corner hangs on bones there are, every triangle on corners there are', B.index.every((i) => i < n) && Array.from({ length: n }, (_, i) => B.aBone[i * 4] < BONES && B.aBone[i * 4 + 1] < BONES).every(Boolean) && Object.values(STUFF).every((k) => Array.from({ length: n }, (_, i) => kindOf(i)).includes(k)), `${n} corners, ${B.index.length / 3} triangles`);
check('at most 45,000 triangles and a megabyte on the wire', B.index.length / 3 < 45000 && zipped.length + pages < 1024 * 1024, `${(zipped.length / 1024).toFixed(0)} kB and ${(pages / 1024).toFixed(0)} kB of paint`);
const wing = ['canopy.bin', 'crinkle.webp'].reduce((s, f) => s + file(`/finish/foot/${f}`).length, 0); check('wing and body together stay in the order: 1.2 MB on the wire, without the sounds', wing + zipped.length + pages <= 1.2e6, `${((wing + zipped.length + pages) / 1000).toFixed(0)} kB`);
check('its programs have no hole in them', !/undefined|NaN|\[object/.test(VERTEX + FRAGMENT));

// ---- the skin on its bones, as the program puts it ----
/** Every corner of what `pick` wants, on the bones of `arms`. fist: how far each hand is closed. */
function skinned(arms, pick) {
  const { now, state } = arms, out = new Map(), on = (b, p) => [0, 1, 2].map((r) => now[b * 12 + r] * p[0] + now[b * 12 + 3 + r] * p[1] + now[b * 12 + 6 + r] * p[2] + now[b * 12 + 9 + r]);
  for (let i = 0; i < n; i++) if (pick(i)) {
    const a = B.aBone[i * 4], right = a >= SIDE.length && a < TRUNK, shut = state.fist[right ? 1 : 0], w = kindOf(i) === STUFF.GLOVE ? [Math.max(0, 2 * shut - 1), Math.max(0, 1 - 2 * shut)] : [1 - state.bent[right ? 1 : 0], 0], k = B.aBone[i * 4 + 2] / 255;
    const p = [0, 1, 2].map((c) => (B.aPos[i * 4 + c] + B.aWay[i * 4 + c] * w[0] + B.aWay2[i * 4 + c] * w[1]) * B.unit), x = on(a, p), y = on(B.aBone[i * 4 + 1], p); out.set(i, x.map((v, c) => v * k + y[c] * (1 - k)));
  }
  return out;
}
const volume = (V) => { let s = 0; for (let t = 0; t < B.index.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => V.get(B.index[t + k])); if (a && b && c) s += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; } return s; };
const still = { dt: 1 / 60, t: 0, mode: 'canopy', speed: 11, fall: { dive: 0, track: 0, wide: 0, side: 0 }, canopy: { film: 9, left: 0, right: 0, front: 0, load: 1 }, down: -1, outward: 0.2, legs: { thigh: 0.38, knee: 0.2 }, swing: 0, soles: null, stride: 0, pace: 0, risers: true, line: 0 };
const posed = (more) => { const arms = createArms(); arms.step({ ...still, ...more }); return arms; }, handOf = (side) => (i) => kindOf(i) === STUFF.GLOVE && B.aBone[i * 4] < SIDE.length === side < 0; // its wrist hangs on the arm
{
  const c = still.canopy, poses = { toggles: {}, brakes: { canopy: { ...c, left: 1, right: 1 } }, fall: { mode: 'fall', canopy: null }, 'risers': { mode: 'open', canopy: { ...c, film: 2 } } }, cm3 = Object.entries(poses).map(([name, p]) => { const arms = posed(p); return [name, ...[-1, 1].map((s) => volume(skinned(arms, handOf(s))) * 1e6)]; });
  check('a glove is turned outside out on both hands, whatever they do, and as large on one as on the other', cm3.every(([, l, r]) => l > 330 && l < 620 && Math.abs(l - r) < 1.5), cm3.map(([name, l, r]) => `${name} ${num(l, 0)} and ${num(r, 0)} cm3`).join(', '));
  const arms = posed({}), V = skinned(arms, () => true); let odd = 0; // told the same on both sides, the right one is the mirror of the left
  const at = (side, name) => [...arms.now.subarray(bone(side, name) * 12, bone(side, name) * 12 + 12)]; for (const name of SIDE) if (!/thigh|shin|foot/.test(name)) { const l = at(-1, name), r = at(1, name); odd = Math.max(odd, Math.abs(l[9] + r[9]), Math.abs(l[10] - r[10]), Math.abs(l[11] - r[11])); }
  check('with both hands doing the same the right arm is the mirror of the left one', odd < 0.012, `${num(odd * 1000, 1)} mm`); // the breath moves them a little apart
  const seat = createArms(); void seat; const f = fingers(GRIPS.bind), tip = (g, d) => { const m = g[`${d}3`], l = d === 'thumb' ? 0.0272 : 0.019; return [m[9] + m[3] * l, m[10] + m[4] * l, m[11] + m[5] * l]; };
  check('closed, the fingers lie in the palm; open, they are stretched', ['index', 'middle', 'ring', 'small'].every((d) => tip(fingers(GRIPS.fist), d)[1] < 0.075 && tip(fingers(GRIPS.fist), d)[2] < -0.015 && tip(fingers(GRIPS.open), d)[1] > 0.14), ['index', 'middle', 'ring', 'small'].map((d) => `${num(tip(fingers(GRIPS.fist), d)[1] * 100, 1)} cm`).join(', ')); void f; void V;
}

// ---- a jump at 60 pictures a second, with everything the hands can be asked for ----
{
  const arms = createArms(), joint = (side) => [...arms.now.subarray(bone(side, 'upper') * 12 + 9, bone(side, 'upper') * 12 + 12)]; arms.from('track');
  let long = 0, short = 9, nan = 0, quick = 0, when = 0, eye = 9, chest = 9, apart = 9, grip = 0, line = 0, was = null; const palm = (side, p = [0, 0.066, -0.03]) => arms.at(side, 'palm', p);
  for (let i = 0; i < 60 * 26; i++) {
    const t = i / 60, film = t - 3, mode = film < 0 ? 'fall' : film < 3.1 ? 'open' : 'canopy', wave = (a, b, k = 0.35) => Math.max(0, Math.min(1, (t - a) / k, (b - t) / k)), at = { left: Math.max(wave(9, 11), wave(17, 20)), right: Math.max(wave(12, 14), wave(17, 20)), front: wave(15, 16.5), film: Math.max(0, film), load: film > 1.1 && film < 2.2 ? 4 : 1 };
    const s = { ...still, t, mode, speed: mode === 'fall' ? 50 : 12, fall: { dive: wave(1, 1.8), track: wave(0.4, 1), wide: wave(2, 2.6), side: Math.sin(t * 2) }, canopy: mode === 'fall' ? null : at, down: t > 22 ? t - 22 : -1, risers: mode !== 'fall' }; if (t > 22) s.mode = t < 22.9 ? 'touch' : 'walk'; if (t > 23) { s.pace = 1; s.stride = (t * 1.6) % 2; }
    arms.step(s); if (!arms.now.every(Number.isFinite)) nan++;
    for (const side of [-1, 1]) { const w = arms.at(side, 'palm', [0, 0, 0]), e = joint(side), l = far(w, e), g = palm(side); long = Math.max(long, l); short = Math.min(short, l); eye = Math.min(eye, far(g, [0, 0.20, -0.115])); chest = Math.min(chest, Math.max(-g[2] - 0.10, g[2] - 0.13, Math.abs(g[0]) - 0.17, g[1] - 0.05, -0.62 - g[1])); if (was && film !== 0) { const v = far(g, was[side < 0 ? 0 : 1]) * 60; if (v > quick) { quick = v; when = t; } } }
    was = [palm(-1), palm(1)]; apart = Math.min(apart, far(was[0], was[1]));
    if (film > 1.35 && film < 3.1) for (const side of [-1, 1]) { const e = side < 0 ? 'l' : 'r', a = EARS[e], b = LINKS[`b${e}`], g = palm(side), d = b.map((x, k) => x - a[k]), l = Math.hypot(...d), u = d.map((x) => x / l), q = g.map((x, k) => x - a[k]), h = q[0] * u[0] + q[1] * u[1] + q[2] * u[2]; grip = Math.max(grip, Math.hypot(...q.map((x, k) => x - h * u[k]))); }
    if (film > REACH.held + 0.05 && t < 22) for (const side of [-1, 1]) { const c = arms.cords[side < 0 ? 0 : 1]; line = Math.max(line, far([...c.subarray((CORD - 1) * 3)], arms.at(side, 'toggle', [0, KNOT, 0])), far([...c.subarray(3, 6)], guide(side))); }
  }
  check('from elbow to wrist it is always as far', nan === 0 && Math.abs(long - LENGTH.fore) < 0.001 && Math.abs(short - LENGTH.fore) < 0.001, `${num(short * 1000, 1)} to ${num(long * 1000, 1)} mm`);
  check('no hand goes through the eyes, the chest or the other hand', eye > 0.16 && chest > 0 && apart > 0.25, `${num(eye * 100, 0)} cm from the eyes, ${num(chest * 100, 0)} before the chest, ${num(apart * 100, 0)} from one another at the least`);
  check('no hand is faster than a hand', quick < 7.5, `${num(quick, 1)} m/s at ${num(when, 2)} s`);
  check('while the wing opens the fists are round the risers', grip < 0.022, `the middle of the fist ${num(grip * 1000, 0)} mm beside the webbing at most`);
  check('the brake line runs from the ring on the riser to the loop in the hand', line < 0.002, `${num(line * 1000, 1)} mm`);
}

// ---- in the game: where one sees them, and what the altimeter tells ----
{
  const share = {}, told = [], seen = (k) => { const m = k.self.body.u.uViewProj.value.elements; return [-1, 1].map((side) => { const [x, y, z] = k.self.body.arms.at(side, 'palm', [0, 0.05, 0]), w = m[3] * x + m[7] * y + m[11] * z + m[15]; return w < 0.02 ? [9 * side, 9] : [(side * (m[0] * x + m[4] * y + m[8] * z + m[12])) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w]; }); }; // of both hands: how far out, how far up, 1 is the edge of the picture
  {
    // Out of a fast aircraft, his face turned back to it, and the hand at the throw at once: by the time the cloth takes air both hands hold their risers, one at each side of the picture.
    const at = [], falls = []; for (const [aspect, sec, agl] of [[32 / 9, 1.5, 1300], [32 / 9, 7, 2400], [16 / 9, 7, 2400]]) await worn({ ...FIELD, at: { agl }, aspect, script: (o) => { const { foot, service } = o; if (o.t > 0.3 && !o.a) { o.a = 1; service.begin(); } if (foot.mode === 'sill' && foot.since > 0.6 && !o.b) { o.b = 1; o.press('j'); } if (foot.mode === 'fall' && foot.since > sec && !o.c) { o.c = 1; o.press('space'); } if (foot.mode === 'canopy') o.over = true; } }, (r, k, o) => { const { foot } = o; if (foot.mode === 'open' && aspect > 3 && foot.canopy.film > 1.75 && foot.canopy.film < 3.3) at.push(seen(k)); if (foot.mode === 'fall' && foot.since > 6) falls.push(seen(k)); });
    const out = at.flat().map((p) => p[0]), up = at.flat().map((p) => p[1]), odd = Math.max(...at.map(([l, r]) => Math.abs(l[0] - r[0]))); check('while the wing opens each hand stands at its own side of the picture, also for him who jumped looking back', at.length > 100 && Math.min(...out) > 0.4 && Math.max(...out) < 1.05 && Math.min(...up) > -1.25 && odd < 0.35, `${num(Math.min(...out) * 100, 0)} to ${num(Math.max(...out) * 100, 0)} % out, at the lowest ${num(Math.min(...up) * 100, 0)} % up, one at most ${num(odd * 100, 0)} farther out than the other`);
    const fx = falls.flat().map((p) => p[0]), fy = falls.flat().map((p) => p[1]); check('in the fall both hands lie on the air before him, in the picture', falls.length > 20 && Math.min(...fx) > 0.35 && Math.max(...fx) < 0.98 && Math.min(...fy) > -0.98 && Math.max(...fy) < 0.98, `${num(Math.min(...fx) * 100, 0)} to ${num(Math.max(...fx) * 100, 0)} % out, ${num(Math.min(...fy) * 100, 0)} to ${num(Math.max(...fy) * 100, 0)} % up`);
  }
  for (const [name, aspect] of [['16:9', 16 / 9], ['32:9', 32 / 9]]) {
    const at = []; await worn({ ...FIELD, at: { agl: 900 }, aspect, script: jump((o) => { if (o.foot.mode === 'canopy' && o.foot.since > 8) o.over = true; }) }, (r, k, o) => {
      const h = k.self.body.u.uHeight.value; if (r.body) told.push([o.foot.agl * 3.28084, h.x, h.y, h.z]);
      if (r.mode !== 'canopy' || o.foot.since < 6.5) return; at.push(...seen(k));
    }); share[name] = [Math.min(...at.map((p) => p[0])), Math.max(...at.map((p) => p[0])), Math.min(...at.map((p) => p[1])), Math.max(...at.map((p) => p[1]))];
  }
  check('at the toggles both hands stand in the picture, off its middle, on a wide screen too', Object.values(share).every(([a, b, c, d]) => a > 0.45 && b < 0.92 && c > -0.85 && d < 0.35), Object.entries(share).map(([k, v]) => `${k}: ${num(v[0] * 100, 0)} to ${num(v[1] * 100, 0)} % out, ${num(v[2] * 100, 0)} to ${num(v[3] * 100, 0)} % up`).join('; '));
  const wrong = told.filter(([ft, a, b, c]) => { const f = Math.max(0, ft); return Math.abs(a - (f / 1000) % 1) > 1e-6 || Math.abs(b - (f / 10000) % 1) > 1e-6 || c !== Math.floor(f); });
  check('the altimeter tells the height over what is under him: long hand once in a thousand feet, short one in ten', told.length > 600 && wrong.length === 0 && /vec2 d = vec2\(sin\(a\), cos\(a\)\)/.test(FRAGMENT), `${told.length} pictures, from ${num(Math.max(...told.map((t) => t[0])), 0)} to ${num(Math.min(...told.map((t) => t[0])), 0)} feet`);
}

// ---- what reaches the card: its own programs, run here (_glsl-run.mjs), fed with what the kit has written ----
{
  const plain = (t) => `vec4 gl_FragCoord, gl_Position; bool gl_FrontFacing;\n${t.replace(/precision [^;]+;|invariant [^;]+;|layout\([^)]*\)/g, '').replace(/vec4 m\[\d+\]/, 'vec4 m')}`, V = glsl(plain(VERTEX)), F = glsl(plain(FRAGMENT)), D = glsl(plain(DEPTH)), set = (g, o) => { for (const [k, v] of Object.entries(o)) try { g.set({ [k]: v }); } catch { /* the other half's */ } };
  const four = (a, i, k = 1, n_ = 4) => [...a.subarray(i * n_, i * n_ + n_)].map((v) => v * k), corner = (i) => ({ aPos: four(B.aPos, i), aWay: four(B.aWay, i), aWay2: four(B.aWay2, i), aLean: four(B.aLean, i, 1 / 127), aLean2: four(B.aLean2, i, 1 / 127), aBone: four(B.aBone, i), aUv: four(B.aUv, i, 1 / 65535, 2) });
  const told = ({ u }) => Object.fromEntries(Object.entries(u).flatMap(([k, { value: v }]) => (v === null ? [] : typeof v === 'number' ? [[k, v]] : v instanceof Float32Array ? [[k, Array.from({ length: v.length / 4 }, (_, i) => four(v, i))]] : v.toArray ? [[k, v.toArray()]] : [])));
  let off = 0, where = '', askew = 0, lee = 0, luff = 0, tells = 0, moments = 0; const cloth = Array.from({ length: n }, (_, i) => i).filter((i) => kindOf(i) === STUFF.SUIT && i % 31 === 0); let was = null, then = 0;
  await worn({ ...FIELD, at: { agl: 2600 }, script: (o) => { jump()(o); const { foot } = o; if (foot.mode === 'fall') { if (foot.since > 1.5 && !o.w) { o.w = 1; o.hold('a', true); } } if (foot.mode === 'canopy') { o.hold('a', foot.since > 2 && foot.since < 4); o.hold('d', foot.since > 5); if (foot.since > 7) o.over = true; } } }, (r, k, o) => {
    if (!r.body) return; const { body, turn } = k.self, all = told(body), { foot } = o; if (Math.round(o.t * 60) % 41 === 0) { // where the card puts a corner is where the checks think it is
      moments++; set(V, { ...all, uWind: [0, 0, 1, 0] }); const P = skin(body.arms); for (let i = moments % 53; i < n; i += 53) { set(V, corner(i)); V.call('main'); const p = V.get('vP'), d = Math.hypot(p[0] - P[i * 3], p[1] - P[i * 3 + 1], p[2] - P[i * 3 + 2]); if (d > off) { off = d; where = `${foot.mode} at ${num(foot.since)}`; } }
    }
    if (foot.mode === 'fall' && foot.since > 0.8 && foot.since < 1.2) {
      const [x, y, z, w] = all.uWind, blows = turned(turn, [x, y, z]), v = foot.vel, l = v.length(); askew = Math.max(askew, w > 0.5 ? Math.acos(Math.min(1, -(blows[0] * v.x + blows[1] * v.y + blows[2] * v.z) / l)) : 9);
      set(V, all); const now = cloth.map((i) => { set(V, corner(i)); V.call('main'); return { p: V.get('vP'), n: V.get('vN'), went: V.get('vTone')[2] }; }); set(V, { uWind: [x, y, z, 0] }); const calm = cloth.map((i) => { set(V, corner(i)); V.call('main'); return V.get('vP'); });
      now.forEach((a, i) => { const d = far(a.p, calm[i]), side = a.n[0] * x + a.n[1] * y + a.n[2] * z; if (side > 0.8) lee = Math.max(lee, d); if (side < -0.6) luff = Math.max(luff, d); });
      if (was && then === o.t - o.dt) now.forEach((a, i) => { tells = Math.max(tells, Math.abs(a.went - far(a.p, was[i]))); }); was = now.map((a) => a.p); then = o.t;
    }
  });
  check('the card puts every corner where these checks have it, whatever each hand does', moments > 10 && off < 2e-4, `${num(off * 1000, 2)} mm apart at most, ${where}, in ${moments} moments`);
  check('the wind comes from where he falls to, and the cloth beats where it does not press it on', askew < 0.03 && lee > 0.004 && luff < 0.0015, `${num(askew * 57.3, 1)} degrees beside it; ${num(lee * 1000, 1)} mm in the lee, ${num(luff * 1000, 1)} against it`);
  check('the rebuild is told how far the cloth has beaten since the last picture', tells < 0.0035, `${num(tells * 1000, 1)} mm off at most`);
  const lit = { gl_FragCoord: [100, 100, 0, 1], vP: [0, 0, 0], vN: [0, 1, 0], vUv: [0.1, 0.7], vTone: [1, 0, 0], vHalf: 0.02, vGrain: [0.01, 0.02], vStuff: STUFF.SUIT, uLean: () => [0.5, 0.5, 0, 1], uSkin: () => [1, 0, 0, 0.5], uDial: () => [0, 0, 0, 1], uShade: () => 1, __px: 0.001, uPx: 0.001, uShadeOn: [0, 0, 0, 0], uSun: [100, 100, 100], uToSun: [0, 1, 0], uAmb: Array.from({ length: 5 }, () => [10, 10, 10]), uUnder: [10, 10, 10], uUp: [0, 1, 0], uFlat: [1, 0, 0], uOpen: 0, uBright: 0, uGone: [0, 0, 1], uLamp: [0, 0, 0], uHeight: [0, 0, 0, 0] };
  set(F, lit); const looks = (front, eye) => { set(F, { gl_FrontFacing: front, uEye: eye }); F.call('main'); return F.get('oColor')[1]; }, outer = looks(true, [0, 0.5, 0.2]), inner = looks(false, [0, -0.5, 0.2]);
  check('the inner side of a sleeve does not shine as if the sun were in it', inner < 0.25 * outer, `${num(inner)} of ${num(outer)}`);
  let same = 0, gone = 0; set(F, { gl_FrontFacing: true, uEye: [0, 0.5, 0.2] }); for (let i = 0; i < 200; i++) { const at = { gl_FragCoord: [7 + i * 13, 5 + (i * 29) % 97, 0, 1], uGone: [0.5, 3, 1] }; set(F, at); set(D, at); const a = F.discards(() => F.call('main')), b = D.discards(() => D.call('main')); same += a === b; gone += a; }
  check('while he fades his depth fades with him, or the world would be missing there too', same === 200 && gone > 60 && gone < 140, `${same} of 200 places alike, ${gone} gone at a half`);
  check('the figures of the altimeter are read as fine as they stand on it', /textureGrad\(uDial, g/.test(FRAGMENT));
}
process.exit(process.exitCode ?? 0);
