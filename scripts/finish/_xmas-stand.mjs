/** The page of xmas-stand.cjs, on top of _doorstep-stand.mjs: nine tiles of a suburb by night from the air, homes near and far, their strings of light, wound trees and street lamps, by the game's own programs and last pass. Runs in the browser. */
import { CanvasTexture, DataArrayTexture, DataTexture, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, NearestFilter, PlaneGeometry, RGBAIntegerFormat, RedFormat, SRGBColorSpace, TextureLoader, UnsignedIntType, Vector3, Vector4 } from 'three';
import { FAR, FarHomes } from '/lib/fly/finish/homes/far-homes.js';
import { FAR_WORDS, PAGE } from '/lib/fly/finish/homes/far-rows.js';
import { createHomeMaterials, createHomeUniforms } from '/lib/fly/finish/homes/house-material.js';
import { buildHouse } from '/lib/fly/finish/homes/house-model.js';
import { createLampPoints } from '/lib/fly/finish/homes/lamp-points.js';
import { buildLights, createLightsMaterial } from '/lib/fly/finish/homes/lights.js';
import { ROW_W, WORDS } from '/lib/fly/finish/homes/row.js';
import { createWraps } from '/lib/fly/finish/homes/wraps.js';
import { SEASON_UNIFORMS, seasonOf, writeSeason } from '/lib/fly/finish/nature/season.js';

const { stand } = globalThis, { scene } = stand, bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer, RISE = [2150, 2550], A_LINE = ROW_W / 4, bands = [], band = (...v) => { const u = { value: new Vector4(...v, ...RISE) }; bands.push(u); return u; }; let distant = null;
scene.getObjectByName('ground').visible = false; writeSeason({ ...seasonOf(40.17, -83.09, Date.UTC(2026, 11, 29, 23)), by: 9 });
const U = createHomeUniforms(), flat = new DataArrayTexture(new Float32Array(6), 1, 1, 6); Object.assign(flat, { format: RedFormat, type: FloatType, needsUpdate: true });
Object.assign(U, SEASON_UNIFORMS, { uWfHeights: { value: flat }, uWfNowAt: { value: [0, 1, 2].map((i) => new Vector4(0, 0, 1 / 40000, i * 2)) }, uWfWasAt: { value: [0, 1, 2].map(() => new Vector4(0, 0, 1, -1)) }, uWfGround: { value: new Vector4(1, 1, 1, 0) }, uWfReach: { value: new Vector3(3000, 3500, 3900) } });
const figures = await new TextureLoader().loadAsync('/finish/homes/figures.png'); Object.assign(figures, { flipY: false, colorSpace: SRGBColorSpace }); U.uFigures.value = figures;
const lamps = createLampPoints(U), wraps = createWraps(U), drawn = [], put = (g, m, name) => { const o = Object.assign(new Mesh(g, m), { name, frustumCulled: false }); scene.add(o); drawn.push(o); return o; };
put(lamps.geometry, lamps.material, 'homes-lamps'); put(wraps.geometry, wraps.material, 'homes-wraps');
const listed = (src, ids) => { const g = new InstancedBufferGeometry(); for (const [k, a] of Object.entries(src.attributes)) g.setAttribute(k, a); g.setIndex(src.index); g.setAttribute('aHome', new InstancedBufferAttribute(ids, 1)); g.instanceCount = ids.length; return g; };

/** kit: { T, tiles: [{ dx, dy, n, rows, kept, wraps, lamps, far }], ground: { side, data } }, lists as base64. */
globalThis.suburb = {
  U, drawn,
  open(kit) {
    const { T, tiles } = kit, lines = tiles.map((t) => Math.ceil(t.n / A_LINE)), all = new Uint32Array(ROW_W * 4 * lines.reduce((a, b) => a + b, 0)), ids = [], lit = [], live = []; let line = 0;
    tiles.forEach((t, slot) => {
      const rows = new Uint32Array(bytes(t.rows)), kept = new Float32Array(bytes(t.kept)), first = line * A_LINE; for (let i = 0; i < t.n; i++) { rows[i * WORDS + 3] |= slot << 8; ids.push(first + i); if (kept[i * 8 + 7] & 255) lit.push(first + i); } all.set(rows, line * ROW_W * 4); line += lines[slot];
      const w = new Float32Array(bytes(t.wraps)), l = new Float32Array(bytes(t.lamps)); for (let i = 0; i < w.length; i += 8) w[i] += slot; for (let i = 2; i < l.length; i += 4) l[i] += slot * 8; live.push({ wraps: w, lamps: l }); U.uHomeTile.value[slot].set((t.dx - 0.5) * T, (t.dy - 0.5) * T, T, 1);
    });
    const rows = new DataTexture(all, ROW_W, line, RGBAIntegerFormat, UnsignedIntType); Object.assign(rows, { internalFormat: 'RGBA32UI', minFilter: NearestFilter, magFilter: NearestFilter, needsUpdate: true }); U.uHomeRows.value = rows; lamps.write(live); wraps.write(live);
    const every = Float32Array.from(ids), some = Float32Array.from(lit); for (const [l, a, b] of [[1, 0, 1100], [2, 1100, RISE[1]]]) put(listed(buildHouse(l), every), createHomeMaterials(U, band(a, b)).color, `homes-${l}`);
    const strings = createLightsMaterial(U, band(0, RISE[1])); put(listed(buildLights(false), some), strings, 'homes-lights'); put(listed(buildLights(true), some), strings, 'homes-lights-near');
    // the far picture of the same homes, every page of it
    const far = new FarHomes(RISE), page = far.mesh.geometry.attributes.aPage.array; far.uniforms.uFarSpan.value = T; far.dress(U); let at = 0, n = 0; for (const t of tiles) { const r = new Uint32Array(bytes(t.far)); far.rows.image.data.set(r, at * FAR_WORDS); for (let i = 0; i < r.length / FAR_WORDS; i += PAGE) { page.set([(t.dx - 0.5) * T, (t.dy - 0.5) * T, at + i, 255 + 255 * 256], n * 4); n++; } at += Math.ceil(r.length / FAR_WORDS / 1024) * 1024; }
    far.rows.needsUpdate = true; far.mesh.geometry.attributes.aPage.needsUpdate = true; far.mesh.geometry.instanceCount = n * PAGE; far.mesh.visible = true; distant = far.uniforms.uFarBand.value; scene.add(far.mesh); drawn.push(far.mesh);
    // streets, water and lawns as they lie there, dark as they are
    const { side, data } = kit.ground, solid = new Uint8Array(bytes(data)), c = document.createElement('canvas'), x = c.getContext('2d'), image = x.createImageData(side, side), PAINT = { 1: [104, 102, 100], 3: [30, 40, 48] }; c.width = c.height = side; for (let i = 0; i < side * side; i++) image.data.set([...(PAINT[solid[i]] ?? [66, 70, 48]), 255], i * 4); x.putImageData(image, 0, 0);
    const map = Object.assign(new CanvasTexture(c), { colorSpace: SRGBColorSpace, minFilter: LinearMipmapLinearFilter, anisotropy: 8 }), quad = new PlaneGeometry(T, T).rotateX(-Math.PI / 2), stuff = new MeshStandardMaterial({ map, roughness: 1 }); for (const t of tiles) { const o = put(quad, stuff, 'land'); o.position.set(t.dx * T, 0, t.dy * T); } const rest = put(new PlaneGeometry(60000, 60000).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: 0x42462f, roughness: 1 }), 'rest'); rest.position.y = -3;
    return { homes: ids.length, lit: lit.length, wraps: live.reduce((s, t) => s + t.wraps.length / 8, 0), far: FAR.gone };
  },
  /** s: as for the doorstep stand, and dusk 0..1, late, night 0..1 (how far lamps and windows are lit), seconds, hide: names, rise: [from, to] metres where near homes and far ones change places (to see both of the same street). */
  async take(s) {
    for (let i = 0; i < 600 && !wraps.ready; i++) await new Promise((r) => { setTimeout(r, 50); });
    const [from, to] = s.rise ?? RISE; for (const { value: b } of bands) { if (b.y >= b.w) b.y = to; b.z = from; b.w = to; } distant.x = from; distant.y = to;
    U.uHomeEye.value.set(...s.eye); wraps.high(s.high ?? s.eye[1]); U.uHomeNight.value.set(s.night ?? 1, 0.5, 0, s.seconds ?? 10); U.uHomeFestive.value = 1; U.uHomeYule?.value.set(s.dusk ?? 1, s.late ?? 1.01, 0.35 + 0.65 * (s.night ?? 1), s.seconds ?? 10); for (const o of drawn) o.visible = !(s.hide ?? []).includes(o.name);
    return stand.take({ samples: 8, shadow: 0, ...s, house: null, today: null });
  },
};
