/**
 * One's own body at a moment of a jump, as the game has it on the card, for a path tracer (body.py):   node body-moment.mjs OUT name,name
 * Writes OUT/<name>.bin (places, ways out, uv, colour kind, tone, triangles of every corner on its bones, and the brake lines) and OUT/<name>.json (the eye, the lens, the sun).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { FIELD, jump, worn } from '../../../../scripts/finish/_kit-outing.mjs';

const { unpackBody } = await import('../../../../lib/fly/finish/foot/kit/skin.js'), { readFileSync } = await import('node:fs'), { SIDE, TRUNK } = await import('../../../../lib/fly/finish/foot/kit/arms.js');
const B = await unpackBody(readFileSync(new URL('../../../../public/finish/foot/body.bin', import.meta.url))), GLOVE = 1, SUIT = 0, SUN = { el: 32, az: 150 };
const [out, names] = process.argv.slice(2), DEG = Math.PI / 180;
/** name -> which picture of the jump, and what he does before it */
const MOMENTS = {
  fall: { is: (o) => o.foot.mode === 'fall' && o.foot.since > 1.3 },
  throw: { is: (o) => o.foot.mode === 'open' && o.foot.canopy.film > 0.7 },
  risers: { is: (o) => o.foot.mode === 'open' && o.foot.canopy.film > 2.1 },
  takes: { is: (o) => o.foot.canopy?.film > 3.8 },
  toggles: { is: (o) => o.foot.mode === 'canopy' && o.foot.since > 7 },
  half: { is: (o) => o.foot.mode === 'canopy' && o.foot.since > 7, does: (o) => { if (o.foot.mode === 'canopy') { o.hold('s', o.foot.since > 5); } } },
  left: { is: (o) => o.foot.mode === 'canopy' && o.foot.since > 7, does: (o) => { if (o.foot.mode === 'canopy') { o.hold('a', o.foot.since > 5); } } },
  down: { is: (o) => o.foot.mode === 'canopy' && o.foot.since > 7, does: (o) => { if (o.foot.mode === 'canopy' && o.foot.since > 4) o.look(0, 14); } },
};
const octa = (x, y) => { let z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const a = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1); y = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = a; } const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
/** Every corner on its bones, as the vertex half of body-glsl.js puts it, without the wind. */
function skinned({ now, state }) {
  const V = new Float32Array(B.corners * 3), N = new Float32Array(B.corners * 3), at = (b, p, w) => [0, 1, 2].map((r) => now[b * 12 + r] * p[0] + now[b * 12 + 3 + r] * p[1] + now[b * 12 + 6 + r] * p[2] + w * now[b * 12 + 9 + r]);
  for (let i = 0; i < B.corners; i++) {
    const a = B.aBone[i * 4], b = B.aBone[i * 4 + 1], right = a >= SIDE.length && a < TRUNK, kind = B.aBone[i * 4 + 3], shut = state.fist[right ? 1 : 0], far = 1 - state.bent[right ? 1 : 0], w = kind === GLOVE ? [Math.max(0, 2 * shut - 1), Math.max(0, 1 - 2 * shut)] : kind === SUIT ? [far, 0] : [0, 0], k = B.aBone[i * 4 + 2] / 255;
    const gone = kind > 2 && B.aWay[i * 4 + 3] > 128 && state.taken, p = [0, 1, 2].map((c) => (gone ? 0 : (B.aPos[i * 4 + c] + B.aWay[i * 4 + c] * w[0] + B.aWay2[i * 4 + c] * w[1]) * B.unit)), e = [octa(B.aLean[i * 4] / 127, B.aLean[i * 4 + 1] / 127), octa(B.aLean[i * 4 + 2] / 127, B.aLean[i * 4 + 3] / 127), octa(B.aLean2[i * 4] / 127, B.aLean2[i * 4 + 1] / 127)], n = [0, 1, 2].map((c) => e[0][c] * (1 - w[0] - w[1]) + e[1][c] * w[0] + e[2][c] * w[1]);
    const x = at(a, p, 1), y = at(b, p, 1), m = at(a, n, 0), q = at(b, n, 0); for (let c = 0; c < 3; c++) { V[i * 3 + c] = x[c] * k + y[c] * (1 - k); N[i * 3 + c] = m[c] * k + q[c] * (1 - k); }
  }
  return { V, N };
}
mkdirSync(out, { recursive: true });
for (const name of names ? names.split(',') : Object.keys(MOMENTS)) {
  const { is, does } = MOMENTS[name]; let told = null;
  await worn({ ...FIELD, at: { agl: 900 }, aspect: 32 / 9, script: jump((o) => { does?.(o); if (told) o.over = true; }) }, (r, k, o) => {
    if (told || !is(o)) return;
    const { self } = k, { u, arms } = self.body, { V, N } = skinned(arms), m = u.uViewProj.value.clone().invert(), eye = u.uEye.value, dir = (x, y) => new Vector3(x, y, 0.5).applyMatrix4(m).sub(eye), mid = dir(0, 0).normalize(), side = dir(1, 0), top = dir(0, 1); side.multiplyScalar(1 / side.dot(mid)).sub(mid); top.multiplyScalar(1 / top.dot(mid)).sub(mid);
    const a = o.foot.yaw + SUN.az * DEG, e = SUN.el * DEG, sun = new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).applyQuaternion(new Quaternion().copy(self.turn).invert()), up = new Vector3(0, 1, 0).applyQuaternion(new Quaternion().copy(self.turn).invert());
    told = { eye: eye.toArray(), ahead: mid.toArray(), right: side.toArray(), top: top.toArray(), sun: sun.toArray(), up: up.toArray(), agl: o.foot.agl, corners: B.corners, triangles: B.index.length / 3, cords: arms.cords.map((c) => [...c]), film: o.foot.canopy?.film ?? null, unit: B.unit };
    const uv = Float32Array.from(B.aUv, (x) => x / 65535), kind = Float32Array.from({ length: B.corners * 2 }, (_, i) => (i % 2 ? B.aPos[(i >> 1) * 4 + 3] / 255 : B.aBone[(i >> 1) * 4 + 3])), index = Uint32Array.from(B.index);
    writeFileSync(`${out}/${name}.bin`, Buffer.concat([V, N, uv, kind, index].map((x) => Buffer.from(x.buffer)))); writeFileSync(`${out}/${name}.json`, JSON.stringify(told));
  });
  console.log(name, told ? `eye ${told.eye.map((x) => x.toFixed(3))}, film ${told.film?.toFixed(2)}` : 'never came');
}
void Matrix4;
process.exit(0);
