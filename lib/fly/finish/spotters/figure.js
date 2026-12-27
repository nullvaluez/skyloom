import { BufferAttribute, BufferGeometry, CapsuleGeometry, CylinderGeometry, Float32BufferAttribute, LatheGeometry, Matrix4, Quaternion, SphereGeometry, Vector2, Vector3 } from 'three';

/**
 * A person with a camera: round bodies, soft shading, no facets, some three thousand triangles. Metres, feet at 0, looking
 * along -z. Every part is laid between two joints, so another pose has the same vertices at other places: the second
 * pose, glad of a good pass, is a morph target of the first. The vertex colour's alpha says how much of it takes the
 * colour of the jacket this one wears.
 */
const UP = new Vector3(0, 1, 0), ONE = new Vector3(1, 1, 1);
const SKIN = [0.56, 0.35, 0.24], DARK = [0.03, 0.033, 0.04], JEANS = [0.06, 0.075, 0.115], CORD = [0.13, 0.105, 0.07], BOOT = [0.045, 0.03, 0.02], WHITE = [0.74, 0.72, 0.66], GLASS = [0.015, 0.02, 0.04], PACK = [0.09, 0.1, 0.075], SHIRT = [0.62, 0.6, 0.55];
const v = (x, y, z) => new Vector3(x, y, z);

function put(parts, g, color, tint) { parts.push([g, color, tint]); }
/** A round limb between two joints. */
function limb(parts, a, b, r, color, tint = 0) {
  const way = new Vector3().subVectors(b, a), L = way.length(), g = new CapsuleGeometry(r, L, 2, 8, 1);
  g.applyMatrix4(new Matrix4().compose(new Vector3().addVectors(a, b).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(UP, way.normalize()), ONE));
  put(parts, g, color, tint);
}
/** A tube with flat ends: a lens, a leg of a tripod. */
function tube(parts, a, b, r0, r1, color, sides = 12) {
  const way = new Vector3().subVectors(b, a), L = way.length(), g = new CylinderGeometry(r1, r0, L, sides, 1);
  g.applyMatrix4(new Matrix4().compose(new Vector3().addVectors(a, b).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(UP, way.normalize()), ONE));
  put(parts, g, color, 0);
}
function ball(parts, c, size, color, tint = 0) { const g = new SphereGeometry(1, 10, 7); g.scale(...size); g.translate(c.x, c.y, c.z); put(parts, g, color, tint); }
/** A jacket: hem, waist, chest and shoulders turned round the spine from hip to neck, oval, with a collar. */
function jacket(parts, hip, neck) {
  const profile = [[0, -0.1], [0.165, -0.1], [0.186, -0.06], [0.178, 0.04], [0.172, 0.14], [0.188, 0.27], [0.2, 0.38], [0.186, 0.46], [0.125, 0.52], [0.082, 0.545], [0.088, 0.585], [0.07, 0.6], [0, 0.6]].map(([r, y]) => new Vector2(r, y));
  const g = new LatheGeometry(profile, 13), way = new Vector3().subVectors(neck, hip);
  g.scale(1.08, way.length() / 0.55, 0.74);
  g.applyMatrix4(new Matrix4().compose(hip, new Quaternion().setFromUnitVectors(UP, way.normalize()), ONE));
  put(parts, g, WHITE, 1);
}

/** kind: 'stand' (behind a tripod) 'hand' (the camera at the eye) 'crouch' (one knee on the grass). glad: the same person after a good pass. */
function body(kind, glad) {
  const parts = [], low = kind === 'crouch', y0 = low ? 0.42 : 0.94, lean = kind === 'stand' ? -0.07 : low ? -0.1 : glad ? 0 : 0.05;
  const hip = v(0, y0, 0.03), neck = v(0, y0 + 0.53, 0.03 + lean), head = v(0, y0 + 0.7, 0.03 + lean * 1.3 - 0.015), eye = v(0, head.y - 0.005, head.z - 0.11), cloth = low ? CORD : JEANS;
  for (const s of [-1, 1]) {
    const thigh = v(0.095 * s, y0 - 0.03, 0.03);
    const knee = low ? (s < 0 ? v(-0.14, 0.09, 0.02) : v(0.16, 0.47, -0.4)) : v(0.115 * s, 0.5, -0.02 - 0.02 * s), foot = low ? (s < 0 ? v(-0.14, 0.07, 0.44) : v(0.16, 0.08, -0.38)) : v(0.14 * s, 0.09, 0.05 * s);
    limb(parts, thigh, knee, 0.088, cloth); limb(parts, knee, foot, 0.066, cloth); ball(parts, v(foot.x, 0.052, foot.z - (low && s < 0 ? -0.02 : 0.055)), [0.052, 0.052, 0.13], BOOT);
    const shoulder = v(0.188 * s, neck.y - 0.075, neck.z), at = kind === 'stand' ? v(0.075 * s, 1.43, -0.34 - 0.06 * s) : v(0.045 * s, eye.y - 0.055, eye.z - 0.1 - (s < 0 ? 0.16 : 0));
    let elbow = v(0.27 * s, neck.y - 0.3, neck.z - 0.15), hand = at;
    if (low && s > 0) elbow = v(0.19, 0.56, -0.36);
    // Glad: behind the tripod both arms go up; the one with the camera waves; the one on his knee lifts a fist.
    if (glad && kind === 'stand') { elbow = v(0.33 * s, neck.y + 0.13, neck.z - 0.05); hand = v((0.3 + 0.04 * s) * s, neck.y + 0.42, neck.z - 0.1); }
    if (glad && kind !== 'stand' && s > 0) { elbow = v(0.34, neck.y + 0.1, neck.z - 0.06); hand = v(0.42, neck.y + 0.38, neck.z - 0.1); }
    if (glad && kind !== 'stand' && s < 0) { elbow = v(-0.27, neck.y - 0.32, neck.z - 0.02); hand = v(-0.2, neck.y - 0.4, neck.z - 0.26); }
    limb(parts, shoulder, elbow, 0.062, WHITE, 1); limb(parts, elbow, new Vector3().lerpVectors(elbow, hand, 0.84), 0.05, WHITE, 1); ball(parts, hand, [0.043, 0.047, 0.043], SKIN);
  }
  jacket(parts, hip, neck);
  // the head: face, hair, and a cap with a peak; the hood lies in the neck
  limb(parts, v(0, neck.y, neck.z), v(0, head.y - 0.06, head.z), 0.048, SKIN); ball(parts, head, [0.082, 0.112, 0.096], SKIN); ball(parts, v(0, head.y + 0.012, head.z + 0.022), [0.088, 0.106, 0.09], [0.05, 0.032, 0.02]);
  ball(parts, v(0, head.y + 0.05, head.z + 0.004), [0.096, 0.076, 0.106], DARK, 0.55); ball(parts, v(0, head.y + 0.043, head.z - 0.11), [0.07, 0.013, 0.07], DARK, 0.4); ball(parts, v(0, neck.y + 0.02, neck.z + 0.1), [0.115, 0.07, 0.075], WHITE, 1);
  // a rucksack in the grass beside him, its lid and a flask
  const p = low ? -0.62 : 0.66; ball(parts, v(p, 0.2, 0.24), [0.155, 0.21, 0.12], PACK); ball(parts, v(p, 0.37, 0.23), [0.14, 0.07, 0.115], PACK, 0.25); ball(parts, v(p, 0.14, 0.13), [0.105, 0.1, 0.05], PACK, 0.2); limb(parts, v(p + 0.17, 0.09, 0.22), v(p + 0.17, 0.25, 0.22), 0.035, SHIRT);
  // the camera and its long white lens
  const down = glad && kind !== 'stand', cam = kind === 'stand' ? v(0, 1.53, -0.32) : down ? v(-0.15, neck.y - 0.4, neck.z - 0.32) : v(0, eye.y - 0.012, eye.z - 0.075), aim = down ? v(0.25, -0.55, -0.8).normalize() : v(0, 0.02, -1).normalize(), on = (d) => new Vector3().copy(cam).addScaledVector(aim, d);
  tube(parts, on(-0.045), on(0.05), 0.066, 0.07, DARK, 8); ball(parts, v(cam.x, cam.y + 0.062, cam.z - 0.005), [0.034, 0.03, 0.04], DARK); tube(parts, on(0.05), on(0.27), 0.043, 0.047, WHITE); tube(parts, on(0.27), on(0.3), 0.054, 0.054, DARK); tube(parts, on(0.3), on(0.45), 0.052, 0.066, WHITE); tube(parts, on(0.45), on(0.6), 0.072, 0.076, DARK); tube(parts, on(0.6), on(0.604), 0.066, 0.066, GLASS);
  if (kind === 'stand') { ball(parts, v(0, 1.44, -0.36), [0.05, 0.05, 0.05], DARK); for (let i = 0; i < 3; i++) { const a = 0.5 + (i * Math.PI * 2) / 3; tube(parts, v(0, 1.42, -0.36), v(Math.sin(a) * 0.46, 0, -0.36 + Math.cos(a) * 0.46), 0.02, 0.013, DARK, 6); } }
  return parts;
}

function merged(parts) {
  const position = [], normal = [], color = [], index = [];
  for (const [g, c, tint] of parts) {
    const at = position.length / 3, p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      position.push(p.getX(i), p.getY(i), p.getZ(i)); normal.push(n.getX(i), n.getY(i), n.getZ(i));
      // Less sky reaches what looks down and what stands low: worked into the colour, for the sun knows nothing of it.
      const open = (0.7 + 0.3 * (0.5 + 0.5 * n.getY(i))) * (0.74 + 0.26 * Math.min(1, p.getY(i) / 0.9));
      color.push(c[0] * open, c[1] * open, c[2] * open, tint, open);
    }
    for (let i = 0; i < g.index.count; i++) index.push(at + g.index.getX(i));
    g.dispose();
  }
  return { position, normal, color, index };
}

export const KINDS = Object.freeze(['stand', 'hand', 'crouch']);
/** Where the front glass is, for the glint: metres from the feet, before turning. */
export const GLASS_AT = Object.freeze({ stand: [0, 1.54, -0.93], hand: [0, 1.63, -0.72], crouch: [0, 1.1, -0.9] });
export function figure(kind) {
  const at = merged(body(kind, false)), up = merged(body(kind, true)), g = new BufferGeometry(), n = at.position.length / 3;
  g.setAttribute('position', new Float32BufferAttribute(at.position, 3)); g.setAttribute('normal', new Float32BufferAttribute(at.normal, 3));
  const coat = new Uint8Array(n * 4), open = new Uint8Array(n);
  for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) coat[i * 4 + c] = Math.round(Math.sqrt(at.color[i * 5 + c]) * 255); coat[i * 4 + 3] = Math.round(at.color[i * 5 + 3] * 255); open[i] = Math.round(at.color[i * 5 + 4] * 255); }
  g.setAttribute('aCoat', new BufferAttribute(coat, 4, true)); g.setAttribute('aOpen', new BufferAttribute(open, 1, true));
  g.setIndex(at.index);
  g.morphAttributes.position = [new Float32BufferAttribute(up.position, 3)]; g.morphAttributes.normal = [new Float32BufferAttribute(up.normal, 3)];
  g.computeBoundingSphere(); g.boundingSphere.radius += 0.8;
  return g;
}
