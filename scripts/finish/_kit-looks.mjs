/** What he sees of himself, in numbers: every corner of his body where its program puts it, laid on a small picture through his own lens; and his eyes sent wherever a check wants them. For whole outings with the real kit (_kit-outing.mjs). */
import { readFileSync } from 'node:fs';
import { cockpitFrame } from './_kit-outing.mjs';

const imp = (p) => import(`../../lib/fly/${p}`), { unpackBody } = await imp('finish/foot/kit/skin.js'), { SIDE, TRUNK, bone } = await imp('finish/foot/kit/arms.js'), { STUFF } = await imp('finish/foot/kit/body-glsl.js'), { getTrueScaleK } = await imp('true-scale.js');
export const DEG = Math.PI / 180, B = await unpackBody(readFileSync(new URL('../../public/finish/foot/body.bin', import.meta.url)));
const n = B.corners, WIDE = 160, HIGH = 45;

/** Every corner on its bones, as the vertex half of body-glsl.js puts it. */
export function posed({ now, state }) {
  const V = new Float32Array(n * 3);
  for (let i = 0, o = 0; i < n; i++, o += 4) {
    const a = B.aBone[o] * 12, b = B.aBone[o + 1] * 12, side = B.aBone[o] >= SIDE.length && B.aBone[o] < TRUNK ? 1 : 0, kind = B.aBone[o + 3], shut = state.fist[side], w1 = kind === STUFF.GLOVE ? Math.max(0, 2 * shut - 1) : 1 - state.bent[side], w2 = kind === STUFF.GLOVE ? Math.max(0, 1 - 2 * shut) : 0, k = B.aBone[o + 2] / 255, l = 1 - k;
    const gone = kind > STUFF.BOOT && B.aWay[o + 3] > 128 && state.taken, u = gone ? 0 : B.unit, x = (B.aPos[o] + B.aWay[o] * w1 + B.aWay2[o] * w2) * u, y = (B.aPos[o + 1] + B.aWay[o + 1] * w1 + B.aWay2[o + 1] * w2) * u + (gone ? 0.2 : 0), z = (B.aPos[o + 2] + B.aWay[o + 2] * w1 + B.aWay2[o + 2] * w2) * u;
    for (let r = 0; r < 3; r++) V[i * 3 + r] = (now[a + r] * x + now[a + 3 + r] * y + now[a + 6 + r] * z + now[a + 9 + r]) * k + (now[b + r] * x + now[b + 3 + r] * y + now[b + 6 + r] * z + now[b + 9 + r]) * l;
  }
  return V;
}
const Z = new Float32Array(WIDE * HIGH), back = new Uint8Array(WIDE * HIGH), P = new Float32Array(n * 3);
/** V: posed(); m: his lens (uViewProj), e: his eye (uEye). -> share of a small picture he covers, the share in which one sees a thing from its inner side, m from the eye to the nearest cloth. */
export function shares(V, m, e) {
  Z.fill(-1); let near = 81;
  for (let i = 0; i < n * 3; i += 3) { const x = V[i], y = V[i + 1], z = V[i + 2], w = m[3] * x + m[7] * y + m[11] * z + m[15]; P[i] = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * WIDE; P[i + 1] = ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5 + 0.5) * HIGH; P[i + 2] = w; near = Math.min(near, (x - e.x) ** 2 + (y - e.y) ** 2 + (z - e.z) ** 2); }
  for (let t = 0; t < B.index.length; t += 3) {
    const a = B.index[t] * 3, b = B.index[t + 1] * 3, c = B.index[t + 2] * 3, wa = P[a + 2], wb = P[b + 2], wc = P[c + 2]; if (wa < 0.05 || wb < 0.05 || wc < 0.05) continue; // before the near plane; a triangle is a few millimetres
    const ax = P[a], ay = P[a + 1], bx = P[b], by = P[b + 1], cx = P[c], cy = P[c + 1], x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(WIDE - 1, Math.floor(Math.max(ax, bx, cx) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(HIGH - 1, Math.floor(Math.max(ay, by, cy) - 0.5)); if (x0 > x1 || y0 > y1) continue;
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(area) < 1e-9) continue;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + 0.5, py = y + 0.5, u = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area, v = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area, q = 1 - u - v; if (u < 0 || v < 0 || q < 0) continue; const w = u / wa + v / wb + q / wc, o = y * WIDE + x; if (w > Z[o]) { Z[o] = w; back[o] = area < 0 ? 1 : 0; } }
  }
  let on = 0, turned = 0; for (let o = 0; o < Z.length; o++) if (Z[o] > 0) { on++; turned += back[o]; }
  return { share: on / Z.length, inner: turned / Z.length, near: Math.sqrt(near) };
}
const card = { getRenderTarget: () => null, setRenderTarget() {}, render() {}, clear() {}, getContext: () => ({ depthRange() {} }), autoClear: true, capabilities: { reversedDepthBuffer: true } };
/** m from the eye to the nearest place of a brake line that stands in the picture. */
function cord(arms, m, e) {
  let near = 9; for (const c of arms.cords) for (let j = 0; j < c.length / 3 - 1; j++) for (let q = 0; q < 1; q += 0.25) { const [x, y, z] = [0, 1, 2].map((a) => c[j * 3 + a] * (1 - q) + c[j * 3 + 3 + a] * q), w = m[3] * x + m[7] * y + m[11] * z + m[15]; if (w > 0.02 && Math.abs(m[0] * x + m[4] * y + m[8] * z + m[12]) < w && Math.abs(m[1] * x + m[5] * y + m[9] * z + m[13]) < w) near = Math.min(near, Math.hypot(x - e.x, y - e.y, z - e.z)); }
  return near;
}
/** Of the picture that has just been made: what he sees of himself, and how near a brake line is in it. */
export function seen(kit) { cockpitFrame.current?.depth(card, { texture: {} }); const { u, arms } = kit.self.body, m = u.uViewProj.value.elements, e = u.uEye.value; return { ...shares(posed(arms), m, e), cord: kit.self.cords ? cord(arms, m, e) : 9 }; }

/** His eyes in the hand of a check, while his body stays where it is: (yaw, pitch, dt) degrees against the body, up; as service.js puts them there. */
export function eyes(o, kit) {
  const { camera, origin: { anchor } } = o.runtime, { E } = o.service, { foot } = o, k = getTrueScaleK(), off = { x: 0, y: 0, z: 0 }, stands = foot.mode === 'walk' || foot.mode === 'touch' ? 1.45 : 0;
  return (yaw, pitch, dt) => {
    E.yaw = foot.yaw + yaw * DEG; E.pitch = pitch * DEG; E.off(off); camera.position.set(foot.pos.x + off.x * k - anchor.x, foot.pos.y + stands + off.y, foot.pos.z + off.z * k - anchor.z); camera.rotation.set(E.pitch, -E.yaw, 0, 'YXZ'); camera.updateMatrixWorld();
    foot.eye.set(camera.position.x + anchor.x, camera.position.y, camera.position.z + anchor.z); foot.events.length = 0; foot.dt = dt; kit.update(camera, dt);
  };
}
/** A vector or a place of the body, turned as he is: x east, y up, z south. */
export function turned({ x, y, z, w }, [a, b, c]) { const u = 2 * (y * c - z * b), v = 2 * (z * a - x * c), q = 2 * (x * b - y * a); return [a + w * u + y * q - z * v, b + w * v + z * u - x * q, c + w * q + x * v - y * u]; }

const SOLES = [-1, 1].map((side) => { const b = bone(side, 'foot'), list = []; for (let i = 0; i < n; i++) if (B.aBone[i * 4] === b && B.aBone[i * 4 + 1] === b && B.aPos[i * 4 + 2] * B.unit < -0.08) list.push([0, 1, 2].map((c) => B.aPos[i * 4 + c] * B.unit)); return list; });
/** The soles of both boots as they are drawn: every corner of them, x and z true metres of the world, y over what he stands on; and the parts of his legs, against his eyes. */
export function boots(o, kit) {
  const { camera, origin: { anchor } } = o.runtime, { arms, u } = kit.self.body, k = getTrueScaleK(), e = turned(kit.self.turn, u.uEye.value.toArray()), eye = [(camera.position.x + anchor.x) / k, camera.position.y - o.foot.pos.y, (camera.position.z + anchor.z) / k], place = (side, name, p) => turned(kit.self.turn, arms.at(side, name, p)).map((v, i) => v - e[i]);
  return { soles: [-1, 1].map((side, i) => SOLES[i].map((p) => place(side, 'foot', p).map((v, c) => v + eye[c]))), ankle: [-1, 1].map((s) => place(s, 'foot', [0, 0, 0])), toe: [-1, 1].map((s) => place(s, 'foot', [0, 0.2, 0])), knee: [-1, 1].map((s) => place(s, 'thigh', [0, 0, 0])), hand: [-1, 1].map((s) => place(s, 'palm', [0, 0.066, -0.03])), eye };
}
/** m the boot has slid from one picture to the next: the least any corner has moved that lies on the ground. */
export const slid = (a, b) => { const low = Math.min(...b.map((p) => p[1])) + 0.012; let least = 9; b.forEach((p, i) => { if (p[1] < low) least = Math.min(least, Math.hypot(p[0] - a[i][0], p[2] - a[i][2])); }); return least; };
