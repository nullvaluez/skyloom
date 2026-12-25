import { AddEquation, BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3 } from 'three';
import { shareBendUniforms } from '../../toy-world/world-bend.js';

/**
 * What a run looks like in the air, in the language of an airfield: a stripe of amber paint as on a taxiway, lying
 * under the flight path and banked as the bend wants it, hoops of the same paint to fly through, and a paper glider
 * beside you. Things with light on them, not glow. Four draws. Every stroke keeps a least width on the screen, so it
 * neither thins out nor crawls at two kilometres. Positions are course metres; the group carries them into the scene.
 */
const RINGS = 5; // the next, the two after it, and the one or two just passed
const HOOP = 120; // pieces round a hoop
const TICKS = 24; // short rods from the hoop to its shadow behind it: nothing from afar, long as you come near
const DEEP = 13; // m between the two
const UNDER = 5; // m the stripe lies below the flight path, belly side
const WIDE = 2.1; // m, half the stripe; EDGE: the black that borders it, as on pale concrete
const EDGE = 0.7;
const NEAR = [45, 170]; // m ahead of the aircraft where the stripe begins as a point, and where it has its width
const FAR = [1900, 2700]; // where it ends
const JOINT = 48; // m between two joints of the stripe
const TRAIL = 32;
const SLICE_MS = 1; // of a frame, while a stripe is laid

// What scene light a paint must be so that the eye gets #FFC21F, #F4F7F8 and a grey, by degrees of sun: IMAGE's curve
// (../image/display.js) bends strong light another way at every hour. Taken back through it at exposure 1.
const PAINTS = [
  [-12, [5.4, 2.4, 0], [1.58, 1.69, 1.68], [0.25, 0.27, 0.27]],
  [7, [5, 2.4, 0], [1.52, 1.64, 1.69], [0.26, 0.28, 0.29]],
  [25, [5.1, 1.16, 0], [1.31, 1.49, 1.62], [0.24, 0.27, 0.3]],
  [45, [4.6, 0.46, 0], [1.15, 1.36, 1.58], [0.25, 0.28, 0.33]],
];
const HEAD = /* glsl */ `
uniform vec2 uBendCenter; uniform float uBendK, uUnit, uPx, uLeast; uniform vec3 uEye;
vec4 seen(vec3 p){ vec4 w = modelMatrix * vec4(p, 1.); float d = distance(w.xz, uBendCenter); w.y -= d * d * uBendK; return viewMatrix * w; }
// The point w metres to the side of p, for a stroke along \`way\` drawn towards the eye. fine: metres a pixel is wide there.
vec3 across(vec3 p, vec3 way){ return normalize(cross(way, p - uEye) + vec3(1e-6)); }
`;
const PAINT = /* glsl */ `uniform float uGain, uShine; uniform vec3 uSun, uSunTint, uAmber, uWhite, uGrey;
// Light, how much of the picture it covers, and a little shade round it that keeps it readable against a white cloud.
vec4 paint(vec3 light, float a, float shade){ return vec4(light * uGain * a, a + (1. - a) * shade); }
float cover(float d, float half_, float fine){ return clamp((half_ - d) / fine + .5, 0., 1.); }
`;

const ringVertex = /* glsl */ `
attribute vec3 centre, sideways, upward, through; attribute vec4 state; // how much of it, opened 0..1, white 0 amber 1 grey 2, 1 = the last ring
varying float vD, vHalf, vFine, vShow, vTone; varying vec3 vSide, vFace, vRay;
${HEAD}
void main(){
  float a = position.x * 6.2831853, rod = step(1.5, position.z), rear = mod(position.z, 2.);
  float twin = state.w * rear * (1. - rod); // the last ring wears its second hoop inside the first
  // A flat one is a slot with straight sides (squareness() in line.js): an ellipse would look like a circle flown at askew.
  float n = 2. + 3. * smoothstep(1.15, 2.5, length(sideways) / length(upward));
  vec2 at = vec2(cos(a), sin(a)), out_ = sign(at) * pow(abs(at), vec2(n - 1.));
  at *= pow(dot(pow(abs(at), vec2(n)), vec2(1.)), -1. / n);
  vec3 rim = sideways * at.x + upward * at.y, way = normalize(rod > .5 ? through : upward * out_.x - sideways * out_.y);
  vec3 p = centre + rim * (1. + .5 * state.y - .15 * twin) + through * rear * (1. - twin);
  float far = max(1., -seen(p).z) / uUnit, behind = max(rod, rear * (1. - twin));
  vFine = uPx * far;
  // From afar hoop and shadow are one line. The shadow grows once the eye can part them: that is how near one feels it.
  float parted = length(rim) * ${DEEP}. / (far * (far + ${DEEP}.) * uPx), grown = mix(1., smoothstep(2., 14., parted), behind);
  float gold = min(state.z, 1.);
  vHalf = max(mix(mix(.25, .46, gold), rod > .5 ? .13 : .22, behind), uLeast * far * mix(mix(.62, 1., gold), .5, behind)) * grown;
  vD = position.y * (vHalf + 3. * vFine);
  vSide = across(p, way);
  if (rod < .5 && dot(vSide, rim) < 0.) vSide = -vSide;
  vRay = p - uEye;
  vFace = cross(vSide, way);
  if (dot(vFace, vRay) > 0.) vFace = -vFace;
  vShow = grown < .02 ? 0. : state.x * (1. - state.y * state.y);
  vTone = state.z;
  gl_Position = projectionMatrix * seen(p + vSide * vD);
}`;
const ringFragment = /* glsl */ `
varying float vD, vHalf, vFine, vShow, vTone; varying vec3 vSide, vFace, vRay;
${PAINT}
void main(){
  if (vShow <= .003) discard;
  float d = abs(vD), u = clamp(vD / vHalf, -1., 1.);
  // A round bar with the sun on it.
  vec3 n = normalize(vSide * u + vFace * sqrt(1. - u * u)), eye = -normalize(vRay);
  float lit = max(dot(n, uSun), 0.) * uShine, glint = pow(max(dot(n, normalize(uSun + eye)), 0.), 70.) * uShine;
  float grey = max(vTone - 1., 0.);
  vec3 light = mix(mix(uWhite, uAmber, min(vTone, 1.)), uGrey, grey) * (.70 + .42 * lit) + uSunTint * glint * (6. - 5. * grey);
  gl_FragColor = paint(light, cover(d, vHalf, vFine) * vShow, .24 * vShow * (1. - smoothstep(vHalf, vHalf + 3. * vFine, d)));
}`;

const lineVertex = /* glsl */ `
attribute vec3 along, lean; attribute vec2 way; attribute float plan; // lean: up from the stripe's face; way: edge, distance along the course; plan: the speed the bend allows, m/s
varying float vD, vHalf, vEdge, vFine, vS, vPlan; varying vec3 vLean, vRay; uniform float uS;
${HEAD}
void main(){
  vec3 p = position - lean * ${UNDER}.;
  float far = max(1., -seen(p).z) / uUnit;
  vec3 side = across(p, along);
  vFine = uPx * far;
  float flat_ = abs(dot(cross(along, lean), side)), grown = smoothstep(${NEAR[0]}., ${NEAR[1]}., way.y - uS); // it begins as a point
  vHalf = max(${WIDE} * flat_, 1.25 * uLeast * far) * grown;
  vEdge = max(${EDGE} * flat_, .6 * uLeast * far) * grown;
  vD = way.x * (vHalf + vEdge + vFine); vS = way.y; vPlan = plan; vLean = lean; vRay = p - uEye;
  gl_Position = projectionMatrix * seen(p + side * vD);
}`;
const lineFragment = /* glsl */ `
varying float vD, vHalf, vEdge, vFine, vS, vPlan; varying vec3 vLean, vRay; uniform float uS, uV, uAlpha, uPulse, uPulseUp, uGrow;
${PAINT}
void main(){
  float ahead = vS - uS, a = step(${NEAR[0]}., ahead) * (1. - smoothstep(${FAR[0]}., ${FAR[1]}., ahead)) * step(vS, uGrow) * uAlpha;
  if (a <= .003) discard;
  // Joints as in a runway, for the feeling of speed. Too fast for what comes, and they open into gaps; they close as you slow down.
  float gap = mix(1.4, 24., smoothstep(0., 14., uV - vPlan)), run = fwidth(vS);
  float dash = clamp(((${JOINT}. - gap) * .5 - abs(fract(vS / ${JOINT}.) - .5) * ${JOINT}.) / run + .5, 0., 1.);
  a *= mix(dash, 1. - gap / ${JOINT}., smoothstep(.2, .6, run / ${JOINT}.));
  vec3 n = normalize(vLean), eye = -normalize(vRay);
  if (dot(n, eye) < 0.) n = -n;
  float lit = max(dot(n, uSun), 0.) * uShine, glint = pow(max(dot(n, normalize(uSun + eye)), 0.), 40.) * uShine;
  vec3 light = uAmber * (.70 + .36 * lit + 1.6 * uPulseUp * exp(-pow((vS - uPulse) / 90., 2.))) + uSunTint * glint * 1.5;
  float d = abs(vD);
  gl_FragColor = paint(light, cover(d, vHalf, vFine) * a * .96, cover(d, vHalf + vEdge, vFine) * a * .55);
}`;

const trailVertex = /* glsl */ `
attribute vec3 along; attribute vec2 way; varying float vD, vHalf, vFine, vAge;
${HEAD}
void main(){
  float far = max(1., -seen(position).z) / uUnit;
  vFine = uPx * far; vHalf = clamp(.22, .7 * vFine, 1.6 * vFine);
  vD = way.x * (vHalf + 1.5 * vFine);
  vAge = way.y;
  // It never draws a bar across the eye.
  gl_Position = projectionMatrix * seen(position + across(position, along) * vD);
  vAge = mix(1., vAge, smoothstep(25., 110., far));
}`;
const trailFragment = /* glsl */ `
varying float vD, vHalf, vFine, vAge; uniform float uAlpha; uniform vec3 uTint;
${PAINT}
void main(){
  float a = uAlpha * cover(abs(vD), vHalf, vFine) * pow(1. - vAge, 1.6);
  if (a <= .003) discard;
  gl_FragColor = paint(uWhite * uTint * .8, .6 * a, 0.);
}`;

function material(name, vertexShader, fragmentShader, own) {
  return new ShaderMaterial({
    name, vertexShader, fragmentShader, uniforms: shareBendUniforms({ ...own }), transparent: true, depthWrite: false, toneMapped: false, side: 2,
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
  });
}
const quads = (n, from = 0) => Array.from({ length: n }, (_, i) => { const o = from + 2 * i; return [o, o + 1, o + 2, o + 2, o + 1, o + 3]; }).flat();
const G = 9.81;

export function createLineMarks() {
  const group = new Group();
  group.name = 'line-marks';
  group.matrixAutoUpdate = false;
  const shared = {
    uUnit: { value: 1 }, uPx: { value: 0.001 }, uLeast: { value: 0.001 }, uEye: { value: new Vector3() }, uGain: { value: 1 },
    uShine: { value: 0 }, uSun: { value: new Vector3(0, 1, 0) }, uSunTint: { value: new Vector3(1, 1, 1) },
    uAmber: { value: new Vector3() }, uWhite: { value: new Vector3() }, uGrey: { value: new Vector3() },
  };
  const add = (geometry, mat, order) => {
    const mesh = new Mesh(geometry, mat);
    mesh.name = mat.name;
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    mesh.visible = false;
    group.add(mesh);
    return mesh;
  };

  // ---- rings: hoop, shadow and rods in one mesh, drawn once for each ring in sight ----
  const hoop = new InstancedBufferGeometry();
  const strip = []; // angle, edge, part: 0 hoop, 1 its shadow, 2 and 3 the ends of a rod
  const index = [];
  for (const part of [0, 1]) {
    index.push(...quads(HOOP, strip.length / 3));
    for (let i = 0; i <= HOOP; i++) strip.push(i / HOOP, -1, part, i / HOOP, 1, part);
  }
  for (let i = 0; i < TICKS; i++) {
    index.push(...quads(1, strip.length / 3));
    const a = (i + 0.5) / TICKS;
    strip.push(a, -1, 2, a, 1, 2, a, -1, 3, a, 1, 3);
  }
  hoop.setAttribute('position', new BufferAttribute(new Float32Array(strip), 3));
  hoop.setIndex(index);
  const attr = (n) => new InstancedBufferAttribute(new Float32Array(RINGS * n), n).setUsage(DynamicDrawUsage);
  const ringData = { centre: attr(3), sideways: attr(3), upward: attr(3), through: attr(3), state: attr(4) };
  for (const [name, a] of Object.entries(ringData)) hoop.setAttribute(name, a);
  hoop.instanceCount = 0;
  const rings = add(hoop, material('line-rings', ringVertex, ringFragment, { ...shared }), 9);

  // ---- the stripe: laid once for a course, a slice a frame ----
  const own = { uS: { value: 0 }, uV: { value: 0 }, uAlpha: { value: 0 }, uPulse: { value: 0 }, uPulseUp: { value: 0 }, uGrow: { value: 0 } };
  const line = add(new BufferGeometry(), material('line', lineVertex, lineFragment, { ...shared, ...own }), 8);
  let laid = {}; // the line and the plan it shows, or is being laid for
  let laying = null;
  function* lay({ line: L, plan: speeds }) {
    const step = 20;
    const n = Math.floor(L.length / step) + 1;
    const both = Object.fromEntries(['position', 'along', 'lean'].map((k) => [k, new Float32Array(n * 6)]));
    const way = new Float32Array(n * 4);
    const plan = new Float32Array(n * 2);
    const ups = new Float32Array(n * 3);
    const p = {};
    const d = {};
    const k = {};
    for (let i = 0; i < n; i++) {
      const s = i * step;
      const v = speeds?.[Math.min(L.count - 1, Math.round(s / L.step))] ?? 0;
      L.at(s, p);
      L.dir(s, d);
      L.bend(s, k);
      for (const o of [0, 3]) { both.position.set([p.x, p.y, p.z], i * 6 + o); both.along.set([d.x, d.y, d.z], i * 6 + o); }
      way.set([-1, s, 1, s], i * 4);
      plan[2 * i] = plan[2 * i + 1] = v || 1e4;
      // Up from the stripe is where the wings would lift in this bend.
      let x = k.x * v * v;
      let y = k.y * v * v + G;
      let z = k.z * v * v;
      const over = x * d.x + y * d.y + z * d.z;
      x -= over * d.x;
      y -= over * d.y;
      z -= over * d.z;
      const l = Math.hypot(x, y, z) || 1;
      ups[3 * i] = x / l;
      ups[3 * i + 1] = y / l;
      ups[3 * i + 2] = z / l;
      if (i % 40 === 39) yield;
    }
    const near = 5; // stations to each side: it rolls into a bend, it does not snap
    for (let i = 0; i < n; i++) {
      let x = 0;
      let y = 0;
      let z = 0;
      for (let j = 3 * Math.max(0, i - near); j <= 3 * Math.min(n - 1, i + near); j += 3) { x += ups[j]; y += ups[j + 1]; z += ups[j + 2]; }
      const l = Math.hypot(x, y, z) || 1;
      for (const o of [6 * i, 6 * i + 3]) { both.lean[o] = x / l; both.lean[o + 1] = y / l; both.lean[o + 2] = z / l; }
      if (i % 200 === 199) yield;
    }
    const g = new BufferGeometry();
    for (const [name, a] of Object.entries(both)) g.setAttribute(name, new BufferAttribute(a, 3));
    g.setAttribute('way', new BufferAttribute(way, 2));
    g.setAttribute('plan', new BufferAttribute(plan, 1));
    g.setIndex(quads(n - 1));
    line.geometry.dispose();
    line.geometry = g;
  }

  // ---- the ghost: a sheet of paper folded into a glider, 12 m across, and the way it came ----
  // It is solid, so it is drawn with the world, in the same light, and the picture follows it as a moving body.
  const N = [0, 0, -8];
  const L = [-6, 1.1, 5.6];
  const R = [6, 1.1, 5.6];
  const foldL = [-0.45, 0, 5];
  const foldR = [0.45, 0, 5];
  const keel = [0, -2.3, 4.2];
  const sheet = new BufferGeometry();
  sheet.setAttribute('position', new BufferAttribute(new Float32Array([N, L, foldL, N, foldR, R, N, foldL, keel, N, keel, foldR].flat()), 3));
  const ghost = add(sheet, new MeshStandardMaterial({ name: 'line-ghost', roughness: 0.85, metalness: 0, flatShading: true, side: DoubleSide }), 0);
  ghost.matrixAutoUpdate = false;
  const ghostU = { uAlpha: { value: 0 }, uTint: { value: new Color(1, 1, 1) } };
  const tail = new BufferGeometry();
  const tp = new BufferAttribute(new Float32Array(TRAIL * 6), 3).setUsage(DynamicDrawUsage);
  const ta = new BufferAttribute(new Float32Array(TRAIL * 6), 3).setUsage(DynamicDrawUsage);
  const tw = new Float32Array(TRAIL * 4);
  for (let i = 0; i < TRAIL; i++) tw.set([-1, i / (TRAIL - 1), 1, i / (TRAIL - 1)], i * 4);
  tail.setAttribute('position', tp);
  tail.setAttribute('along', ta);
  tail.setAttribute('way', new BufferAttribute(tw, 2));
  tail.setIndex(quads(TRAIL - 1));
  const trail = add(tail, material('line-trail', trailVertex, trailFragment, { ...shared, ...ghostU }), 10);

  const q = {};
  const r = {};
  const back = new Vector3();
  const right = new Vector3();
  const up = new Vector3();
  const turned = new Vector3();
  let warm = 40; // frames it is drawn as nothing, so that its shader is there before the first run
  function pose(g, size) {
    const { heading: h, climb: c, bank: b } = g;
    back.set(-Math.sin(h) * Math.cos(c), -Math.sin(c), Math.cos(h) * Math.cos(c));
    right.set(Math.cos(h), 0, Math.sin(h));
    up.crossVectors(back, right);
    turned.copy(right).multiplyScalar(Math.cos(b)).addScaledVector(up, -Math.sin(b));
    up.multiplyScalar(Math.cos(b)).addScaledVector(right, Math.sin(b));
    ghost.matrix.makeBasis(turned, up, back).scale(right.setScalar(size)).setPosition(g.x, g.y, g.z);
    ghost.updateWorldMatrix(true, false);
  }

  /** Where the light comes from, and how much of it there is: the sun by day, a little moon at night. */
  function light(sky) {
    if (!sky) { shared.uShine.value = 0; return; }
    const day = sky.sunDir[1] > -0.03;
    const tint = day ? sky.sun : sky.moon;
    const most = Math.max(...tint, 1e-6);
    shared.uSun.value.fromArray(day ? sky.sunDir : sky.moonDir);
    shared.uSunTint.value.fromArray(tint).divideScalar(most);
    shared.uShine.value = day ? Math.min(1, most) : 0.15;
  }

  /** The paints of this hour. */
  function mix(deg) {
    const i = PAINTS.findIndex((row) => row[0] >= deg);
    const b = PAINTS.at(i); // -1 past noon's row: the last one
    const a = PAINTS[i < 1 ? PAINTS.indexOf(b) : i - 1];
    const t = a === b ? 0 : (deg - a[0]) / (b[0] - a[0]);
    [shared.uAmber, shared.uWhite, shared.uGrey].forEach((u, j) => u.value.fromArray(a[j + 1]).lerp(back.fromArray(b[j + 1]), t));
  }

  return {
    group,
    native: [rings, line, trail],
    ghost,
    /** Reads runtime.finishGame.view (service.js) and draws it. picture: IMAGE's, whose exposure must not touch paint. Nothing to show costs nothing. */
    update(runtime, camera, rows, picture) {
      const v = runtime.finishGame?.view;
      const on = !!v?.course && v.alpha > 0.002 && !runtime.airportWatch?.active;
      if (!on) {
        for (const m of group.children) m.visible = false;
        if (warm > 0) { warm--; ghost.visible = true; ghost.matrix.makeScale(0, 0, 0); }
        return;
      }
      const { frame } = v.course;
      const { anchor } = runtime.origin;
      group.matrix.makeScale(frame.k, 1, frame.k).setPosition(frame.x, 0, frame.z);
      group.matrixWorldNeedsUpdate = true;
      const tall = 2 * Math.tan((camera.fov * Math.PI) / 360); // the picture's height at one metre
      shared.uUnit.value = frame.k;
      shared.uPx.value = tall / rows;
      shared.uLeast.value = Math.max(0.00105 * tall, (0.7 * tall) / rows); // half of three lines in 1440
      shared.uEye.value.set((camera.position.x + anchor.x - frame.x) / frame.k, camera.position.y, (camera.position.z + anchor.z - frame.z) / frame.k);
      shared.uGain.value = v.gain / picture.exposure;
      mix(picture.sunDeg);
      light(runtime.sky?.light);
      if (laid.line !== v.course.line || laid.plan !== v.course.plan) laying = lay((laid = { line: v.course.line, plan: v.course.plan }));
      for (const until = performance.now() + SLICE_MS; laying && performance.now() < until;) if (laying.next().done) laying = null;

      // ---- rings ----
      let n = 0;
      for (const m of v.rings) {
        if (n >= RINGS || m.light <= 0.002) continue;
        const { c, n: go, u, v: up, rx, ry, lies } = v.course.gates[m.i];
        const deep = lies ? 0.01 : DEEP; // the box on a runway is paint: no shadow behind it, no second hoop
        ringData.centre.setXYZ(n, c.x, c.y, c.z);
        ringData.sideways.setXYZ(n, u.x * rx, u.y * rx, u.z * rx);
        ringData.upward.setXYZ(n, up.x * ry, up.y * ry, up.z * ry);
        ringData.through.setXYZ(n, go.x * deep, go.y * deep, go.z * deep);
        ringData.state.setXYZW(n, m.light * v.alpha, m.open, m.gold + m.grey, !lies && m.i === v.course.gates.length - 1 ? 1 : 0);
        n++;
      }
      hoop.instanceCount = n;
      rings.visible = n > 0;
      if (n) for (const a of Object.values(ringData)) a.needsUpdate = true;

      // ---- the stripe ----
      line.visible = v.lineAlpha > 0.002 && !laying;
      own.uAlpha.value = v.lineAlpha * v.alpha;
      own.uS.value = v.s;
      own.uV.value = v.speed;
      own.uGrow.value = v.grow;
      own.uPulse.value = v.pulse;
      own.uPulseUp.value = v.pulseUp;

      // ---- ghost ----
      const g = v.ghost;
      ghost.visible = trail.visible = !!g && g.alpha > 0.002;
      if (!ghost.visible) return;
      ghostU.uAlpha.value = g.alpha * v.alpha;
      ghost.material.color.set(g.rival.paper ?? '#ffffff');
      ghostU.uTint.value.copy(ghost.material.color);
      // It keeps the size of a small bird however far it has got ahead, and comes and goes by folding up.
      pose(g, Math.max(1.3, Math.min(6, g.dist / 300)) * Math.max(0.01, Math.min(1, ghostU.uAlpha.value * 1.05)));
      for (let i = 0; i < TRAIL; i++) {
        const sec = Math.max(0, g.sec - (i / (TRAIL - 1)) * 3);
        g.rival.at(sec, q);
        g.rival.at(Math.max(0, sec - 0.05), r);
        const dx = q.x - r.x;
        const dy = q.y - r.y;
        const dz = q.z - r.z;
        for (const j of [2 * i, 2 * i + 1]) { tp.setXYZ(j, q.x, q.y, q.z); ta.setXYZ(j, dx, dy, dz); }
      }
      tp.needsUpdate = ta.needsUpdate = true;
    },
    dispose() {
      for (const m of group.children) { m.geometry.dispose(); m.material.dispose(); }
    },
  };
}
