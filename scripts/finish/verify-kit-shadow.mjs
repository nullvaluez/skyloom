/** The shadow of the pilot and of his wing (lib/fly/finish/foot/kit/caster.js): the light sees the same boots, hands and cloth as he does, in the scene's own measures; one map holds them all; it comes with the height and goes without a leap; and an aircraft nobody has left throws the shadow it threw before.   node verify-kit-shadow.mjs */
import { Vector3 } from 'three';
import { FIELD, jump, worn } from './_kit-outing.mjs';
import { boots, turned } from './_kit-looks.mjs';

const imp = (p) => import(`../../lib/fly/${p}`), { PARTS } = await imp('finish/foot/kit/pattern.js'), { getTrueScaleK } = await imp('true-scale.js'), { shareMap } = await imp('finish/light/sun-rig.js');
let bad = 0; const check = (name, ok, detail = '') => { if (!ok) bad++; process.exitCode = bad ? 1 : 0; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); }, num = (v, n = 2) => (Number.isFinite(v) ? v.toFixed(n) : String(v));
const v = new Vector3(), named = (c, name) => c?.meshes.find((m) => m.name === name) ?? c?.beside?.meshes.find((m) => m.name === name) ?? null;

const programs = new Map(); /* every program of a shadow, vertex and fragment half */
const rows = []; let apart = 0, off = 0, cloth = 0, out = 0, wide = 0, first = null, leap = 0, was = null, lone = 0, beside = 0, sees = 0;
for (const z of [-4.9e6, -8.8e6]) { was = null; await worn({ ...FIELD, place: { x: 1e6, z }, at: { agl: 620 }, aspect: 32 / 9, sec: 260, script: jump((o) => { const { foot } = o; if (foot.mode === 'canopy') { o.hold('w', foot.agl > 60); if (foot.agl < 9) o.press('space'); } if (foot.mode === 'walk') { o.hold('w', foot.since > 4 && foot.since < 14); if (foot.since > 15) o.over = true; } }) }, (r, k, o) => {
  const { foot } = o, c = foot.caster, K = getTrueScaleK(), { anchor } = o.runtime.origin, { camera } = o.runtime, row = { mode: foot.mode, agl: foot.agl, on: !!c, share: c ? 1 - (named(c, 'foot-body-caster') ?? c.meshes[0]).customDepthMaterial.uniforms.uGone.value.x : 0 }; rows.push(row); if (was && was.mode === foot.mode) leap = Math.max(leap, Math.abs(row.share - was.share)); was = row; if (!c) return; first ??= foot.agl; for (const m of [...c.meshes, ...(c.beside?.meshes ?? [])]) programs.set(m.name, m.customDepthMaterial);
  const his = named(c, 'foot-body-caster'), wing = named(c, 'foot-wing-caster'), eye = [camera.position.x, camera.position.y, camera.position.z], inScene = (m, p) => v.set(...p).applyMatrix4(m.matrixWorld).toArray();
  if (his && foot.mode === 'walk' && r.body) { const b = boots(o, k), { arms } = k.self.body; for (const [i, side] of [-1, 1].entries()) { const a = inScene(his, arms.at(side, 'foot', [0, 0, 0])), seen = b.ankle[i].map((x, j) => eye[j] + x * (j === 1 ? 1 : K)); sees++; apart = Math.max(apart, Math.hypot((a[0] - seen[0]) / K, a[1] - seen[1], (a[2] - seen[2]) / K)); } }
  if (his && foot.mode === 'canopy') { const a = inScene(his, [0, 0, 0]); off = Math.max(off, Math.hypot((a[0] + anchor.x - foot.pos.x) / K, a[1] - foot.pos.y, (a[2] + anchor.z - foot.pos.z) / K)); }
  if (wing && k.wing) { const { row: n } = k.wing.pose, group = c.meshes.includes(wing) ? c : c.beside, q = k.turned; for (let i = 0; i < PARTS.SKIN; i += 7) { const p = [n[i * 4], n[i * 4 + 1], n[i * 4 + 2]], a = inScene(wing, p), t = turned(q, p); cloth = Math.max(cloth, Math.hypot((a[0] + anchor.x - k.hangs.x) / K - t[0], a[1] - k.hangs.y - t[1], (a[2] + anchor.z - k.hangs.z) / K - t[2])); if (foot.mode !== 'open') out = Math.max(out, Math.hypot(a[0] + anchor.x - group.center.x, a[1] - group.center.y, a[2] + anchor.z - group.center.z) / group.radius); } }
  if (his) for (const p of [[0, 0.35, -0.05], [0, 0.2, -0.11]]) { const a = inScene(his, p); out = Math.max(out, Math.hypot(a[0] + anchor.x - c.center.x, a[1] - c.center.y, a[2] + anchor.z - c.center.z) / c.radius); } // his helmet
  if (foot.mode === 'walk' && foot.since > 12) { wide = Math.max(wide, c.radius / K); if (c.beside) beside++; lone++; }
}); }
check('on the ground the light sees the very boots he sees', sees > 1000 && apart < 1e-3, `${num(apart * 1000, 2)} mm apart, in ${sees} looks, at 40 and 62 degrees north`);
check('in the air his shadow hangs where he hangs, and the wing\'s where the wing is', off < 1e-6 && cloth < 1e-3, `${num(off * 1000, 2)} and ${num(cloth * 1000, 2)} mm beside it`);
check('the map holds all of it, helmet and cloth', out > 0.5 && out < 1.05, `the farthest at ${num(out)} of its radius`);
check('it comes with the height: none from high up, all of it near the ground, and never at once', first > 300 && first < 395 && leap < 0.05 && rows.some((r) => r.mode === 'canopy' && r.share > 0.999) && rows.filter((r) => r.agl > 400).every((r) => !r.on), `from ${num(first, 0)} m on, at most ${num(leap * 100, 1)} % more from one picture to the next`);
check('who has walked away from his cloth has a map for himself, as fine as a boot asks for, and the cloth has another', lone > 60 && beside === lone && wide < 1.3, `${num((4 * wide) / 4096 * 1000, 1)} mm a texel`);
{ // a program whose halves do not know one another stops the whole picture
  const told = (text, word) => [...text.matchAll(new RegExp(`\\b${word}\\s+((?:i|u)?vec\\d|float|int)\\s+([^;()]+);`, 'g'))].flatMap(([, type, names]) => names.split(',').map((n) => `${type} ${n.trim()}`)), missing = [...programs].flatMap(([name, m]) => { const outs = told(m.vertexShader, 'out'), ins = told(m.fragmentShader, 'in'); return ins.filter((x) => !outs.includes(x)).map((x) => `${name}: ${x}`).concat([...m.vertexShader.matchAll(/uniform (?:mat4|vec4|vec3|vec2|float|sampler2D) ([^;]+);/g)].flatMap(([, n]) => n.split(',').map((q) => q.trim().replace(/\[.*$/, ''))).filter((n) => !/^(projectionMatrix|modelViewMatrix)$/.test(n) && !(n in m.uniforms)).map((n) => `${name}: nobody sets ${n}`)); });
  check('both halves of every program of a shadow know one another, and somebody sets what they ask', programs.size >= 3 && missing.length === 0, missing.slice(0, 4).join(', ') || [...programs.keys()].join(', '));
}
{ // of the aircraft
  const mesh = (name) => ({ name }), jet = () => ({ center: new Vector3(10, 100, 20), radius: 12, meshes: [mesh('hull')] }), him = { center: new Vector3(26, 98, 20), radius: 1.6, meshes: [mesh('boots')] }, alone = jet(), same = shareMap(alone, null, 1.3);
  check('an aircraft nobody has left throws the shadow it threw before', same === alone && same.radius === 12 && same.meshes.length === 1 && same.center.equals(jet().center) && shareMap(null, null, 1.3) === null);
  const both = shareMap(jet(), him, 1.3), near = (c, r) => both.center.distanceTo(c) + r <= both.radius + 1e-6; check('beside it both stand in one map, all of both', both.meshes.length === 2 && near(jet().center, 12) && near(him.center, 1.6), `${num(both.radius, 1)} wide instead of 12`);
  him.center.set(400, 100, 20); check('and far from it the map is his', shareMap(jet(), him, 1.3) === him);
}
process.exit(process.exitCode ?? 0);
