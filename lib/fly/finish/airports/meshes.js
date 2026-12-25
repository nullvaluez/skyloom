import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, DataTexture, DynamicDrawUsage, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, LinearFilter, Mesh, Points, RedFormat, RGBAFormat, UnsignedByteType, Vector2, Vector3, Vector4 } from 'three';
import { CELL, CELLS, designator, glyphAtlas } from './glyphs.js';
import { lampGroundMeshes } from './lamp-ground.js';
import { createLampsMaterial } from './lamps-shader.js';
import { LETTERS, letterAtlas } from './letters.js';
import { createMarksMaterial } from './marks-shader.js';
import { mastUniforms } from './mast-light.js';
import { createPavedTag, createSheetMaterial, RUNWAYS } from './sheet-shader.js';

/** What a built field (field.js) becomes on the graphics card. The engine makes one piece a frame. */
const texture = (data, w, h, format, type) => Object.assign(new DataTexture(data, w, h, format, type), { magFilter: LinearFilter, minFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, generateMipmaps: false, needsUpdate: true });
const QUAD = () => new BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3);

/** Shared by all airports: the baked ground, the numerals, the weather. */
export const createKit = () => ({ uKit: { value: null }, uGlyphs: { value: texture(glyphAtlas(), CELLS[0] * CELL[0], CELLS[1] * CELL[1], RedFormat, UnsignedByteType) }, uWeather: { value: new Vector4(0, 0, 0, 0.5) }, uWind: { value: new Vector4(3, 0, 0, 0) }, uLap: { value: 0 }, uLetters: { value: texture(letterAtlas(), LETTERS.w * LETTERS.across, LETTERS.h * LETTERS.down, RedFormat, UnsignedByteType) } });

/** An airport's masts are of one kind: sodium where nobody has renewed them, warm lamps, or the clear white of today, in which every tail has its own colour. */
const SODIUM = [1.10, 0.73, 0.37], WARM = [1.10, 0.88, 0.62], WHITE = [1.05, 0.95, 0.80], KNOWN = { KCMH: WHITE, KOSU: WHITE, KJFK: WARM, KLGA: WHITE, KEWR: SODIUM };
export const floodOf = (d) => { const u = Math.abs(Math.sin(d.x0 * 0.37) * 1e4) % 1; return KNOWN[d.ident] ?? (u < 0.25 ? SODIUM : u < 0.55 ? WARM : WHITE); };

export function fieldUniforms(d, kit) {
  const t = d.tone, e = d.edge, rows = () => ({ value: Array.from({ length: RUNWAYS }, () => new Vector4()) });
  const u = {
    ...kit, ...mastUniforms(d.mastGrid), uEdge: { value: null }, uTone: { value: null }, uGround: { value: null }, uPull: { value: new Vector2() }, uEye: { value: new Vector3() }, uShow: { value: 0 }, uFlood: { value: new Vector3(...floodOf(d)) },
    uBox: { value: new Vector4(e.x0 - e.step / 2, e.z0 - e.step / 2, 1 / (e.nx * e.step), 1 / (e.nz * e.step)) },
    uBox2: { value: new Vector4(1 / (t.nx * t.step), 1 / (t.nz * t.step), 1 / (t.gx * t.gstep), 1 / (t.gz * t.gstep)) },
    uField: { value: new Vector4(Math.min(RUNWAYS, d.runways.length), d.shoulder, d.faa ? 1 : 0, d.taxi / 2) },
    uRwA: rows(), uRwB: rows(), uRwC: rows(), uRwD: rows(),
  };
  d.runways.slice(0, RUNWAYS).forEach((r, i) => {
    u.uRwA.value[i].set(r.a[0], r.a[1], r.ux, r.uz);
    u.uRwB.value[i].set(r.len, r.half, r.displaced[0], r.displaced[1]);
    u.uRwC.value[i].set(r.pads[0], r.pads[1], r.concrete, r.grass ? 1 : 0);
    u.uRwD.value[i].set(designator(r.names[0], d.faa), designator(r.names[1], d.faa), 0, 0);
  });
  return u;
}
export const edgeTexture = (d) => texture(d.edge.data, d.edge.nx, d.edge.nz, RedFormat, HalfFloatType);
export const toneTexture = (d) => texture(d.tone.tone, d.tone.nx, d.tone.nz, RGBAFormat, UnsignedByteType);
export const groundTexture = (d) => texture(d.tone.ground, d.tone.gx, d.tone.gz, RGBAFormat, UnsignedByteType);

export function sheetMesh(d, u) {
  const g = new BufferGeometry(), n = new Float32Array(d.sheet.position.length);
  for (let i = 1; i < n.length; i += 3) n[i] = 1;
  g.setAttribute('position', new BufferAttribute(d.sheet.position, 3));
  g.setAttribute('normal', new BufferAttribute(n, 3));
  g.setIndex(new BufferAttribute(d.sheet.index, 1));
  g.computeBoundingSphere();
  g.boundingSphere.radius += 150;
  return new Mesh(g, createSheetMaterial(u));
}
/** The same shape for wet days: it marks the paving for LIGHT's mirror. air: with the world's bend. */
export const pavedTagMesh = (sheet, u, air) => new Mesh(sheet.geometry, createPavedTag({ ...air, ...u }));
function instanced(data, names, sphere) {
  const floats = names.length * 4, g = new InstancedBufferGeometry(), b = new InstancedInterleavedBuffer(data, floats);
  g.setAttribute('position', QUAD());
  g.setIndex([0, 1, 2, 0, 2, 3]);
  names.forEach((n, i) => g.setAttribute(n, new InterleavedBufferAttribute(b, 4, i * 4)));
  g.instanceCount = data.length / floats;
  g.boundingSphere = sphere.clone();
  return g;
}
export function marksMesh(d, u, sphere) {
  const g = instanced(d.marks, ['aLine', 'aLook', 'aMore'], sphere);
  g.setAttribute('aRise', new InstancedBufferAttribute(d.rise, 2));
  return new Mesh(g, createMarksMaterial(u));
}
/** One corner a lamp instead of a square: nothing but its light is drawn, so no triangle is needed, near or far. */
const dots = (g) => { g.setAttribute('position', new BufferAttribute(new Float32Array(3), 3)); g.setIndex(null); return g; };
/** The lamps as points, their light on the ground, and their image in it when it is wet: [points, pools, mirrors]. */
export function lampMeshes(d, air, u, sphere) {
  const g = instanced(d.lamps, ['aAt', 'aBeam', 'aHue'], sphere);
  g.boundingSphere.radius += 1000;
  return [new Points(dots(g), createLampsMaterial(air)), ...lampGroundMeshes(g, d.feet, { ...u, ...air })];
}
/** What a parked aircraft of the plan leaves on the ground and in the air, 0 when it has gone: its night shadow (marks) and its own lamps. */
export function traceOf(marks, lamps, plan, k) {
  if (plan.trace === k) return;
  const first = plan.trace === undefined; plan.trace = k;
  [[marks.geometry.attributes.aLine.data, plan.dark, 'dim'], [lamps.geometry.attributes.aAt.data, plan.lit, 'low']].forEach(([b, range, was]) => {
    const [from, count] = range ?? [0, 0]; if (!count) return;
    if (first) plan[was] = Array.from({ length: count }, (_, i) => b.array[(from + i) * 12 + 10]);
    for (let i = 0; i < count; i++) b.array[(from + i) * 12 + 10] = plan[was][i] * k;
    b.addUpdateRange(from * 12, count * 12); b.needsUpdate = true;
  });
}
/** Lamps of aircraft that move over the ground: `room` of them, their numbers and the ground under them written every frame (ride-lamps.js), like those of a field. */
export function rideLampMeshes(air, u, room) {
  const data = new Float32Array(room * 12), g = instanced(data, ['aAt', 'aBeam', 'aHue'], { clone: () => null }); g.attributes.aAt.data.setUsage(DynamicDrawUsage); g.instanceCount = 0;
  const m = [new Points(dots(g), createLampsMaterial(air)), ...lampGroundMeshes(g, new Float32Array(room), { ...u, ...air })];
  for (const o of m) o.frustumCulled = false; m[0].userData = { rows: data, feet: m[1].geometry.attributes.aFoot.setUsage(DynamicDrawUsage), on: m }; return m;
}
/** The lamps of the vehicles; they follow them in the shader. */
export function lifeLampMeshes(d, air, life, sphere) {
  const g = instanced(d.life.lamps, ['aAt', 'aBeam', 'aHue', 'iA', 'iB'], sphere), all = { ...life, ...air };
  g.boundingSphere.radius += 1000;
  return [new Points(dots(g), createLampsMaterial(all, true)), ...lampGroundMeshes(g, null, all)];
}
