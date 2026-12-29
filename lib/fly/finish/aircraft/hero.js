import { fetchAgain } from '../fetch-again.js';
import { Box3, BufferAttribute, BufferGeometry, DataTexture, Group, InterleavedBuffer, InterleavedBufferAttribute, Matrix4, Mesh, RED_GREEN_RGTC2_Format, RGFormat, Sphere, Vector3 } from 'three';
import { openTexturePack } from '../texture-pack.js';
import { US_PLAIN_ON } from '../../finish-line.js';
import { AIRLINERS, isAirliner } from './airliners.js';
import { paintedSkin } from './airliner-skin.js';
import facts from './facts.js';
import { glassMaterial, hardMaterial, heroUniforms, PATTERNS, shadowMaterial, skinMaterial } from './hero-material.js';
import { solveParts } from './hero-rig.js';
import { setHole } from '../foot/exit/cut.js';
import { heroId } from './models.js';
import { patternsOf, styleOf, wearsPlain } from './paints.js';
import { US_PLANS } from './us-paints.js';
import { unpackHero } from './unpack.js';
import { unpacked } from './unpacked.js';

/**
 * Loading and showing one new airframe (art/finish/aircraft writes the files).
 *
 *   const asset = await loadHero('vector', renderer);   // shared, counted
 *   const hero = new Hero(asset);                       // its own pose, paint and lamps
 *   hero.pose(state, dt); hero.wear({ hull, trim, accent, pattern }); hero.dispose();
 */
const MOUTHS = { talon: [0.49, 0.128] }; // half width and height of flat nozzles, m (art/finish/aircraft/talon.py slot_nozzle)
/** Hulls with a second colour map that knows joints, wear and heat but nothing of the house paint; its alpha holds the marks (art/finish/aircraft/pack-plain.mjs). */
const PLAIN = new Set(['vector', 'talon', 'f35', 'dart', 'mustang', 'umbra', 'shrike', 'bane']);
const WORN = new Set(['shrike', 'bane']); // what their other maps call metal is only the worn house paint and its letters
const files = new Map(); // slug -> Promise of the two files
const assets = new Map(); // slug -> { promise, users }
const url = (slug, name) => `/finish/aircraft/${slug}/${name}`;

/** Fetch ahead of need: the files, and the small texture set into the browser's cache. */
export function fetchHero(slug) {
  let f = files.get(slug);
  if (!f) {
    f = Promise.all([unpacked('hero', url(slug, `${slug}.glb`)), fetchAgain(url(slug, `${slug}.json`), 'json')]);
    f.catch(() => files.delete(slug));
    files.set(slug, f);
    if (isAirliner(slug)) return f; // nothing more to fetch: its skin is painted here
    fetchAgain(url(slug, 'skin-2k/pack.json'), 'json').then((p) => Object.values(p.maps).flatMap((m) => [...m.files, ...(m.alpha ?? [])]).forEach((n) => { fetch(url(slug, `skin-2k/${n}`)).catch(() => {}); }), () => {});
  }
  return f;
}

/** The geometry of what unpack.js has read. levels: [start, count] of each level of detail in the one index. */
function build(read, unit) {
  const meshes = {};
  for (const [name, { attributes, index, levels, min, max }] of Object.entries(read)) {
    const geometry = new BufferGeometry();
    for (const [key, { array, itemSize, stride, normalized }] of Object.entries(attributes)) geometry.setAttribute(key, new InterleavedBufferAttribute(new InterleavedBuffer(array, stride), itemSize, 0, normalized));
    geometry.boundingBox = new Box3(new Vector3().fromArray(min).multiplyScalar(unit), new Vector3().fromArray(max).multiplyScalar(unit));
    geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new Sphere());
    geometry.setIndex(new BufferAttribute(index, 1));
    geometry.setDrawRange(...levels[0]);
    meshes[name] = { geometry, levels };
  }
  return meshes;
}
/** At once and in place, for tools and checks. */
export const readMeshes = (bytes, unit) => build(unpackHero(bytes), unit);

/**
 * From the seat COCKPIT draws what is close ahead of the pilot. What stands up there on the nose, a sensor ball for
 * one, belongs to the model's cabin: both fold away together (hero-rig.js, k.seat).
 */
export function foldAhead({ geometry: { attributes: { position: p, _rig: r } } }, { parts, unit }, eye) {
  const cabin = parts.findIndex((q) => q.name === 'cabin');
  if (cabin < 0 || !eye) return;
  for (let i = 0; i < p.count; i++) {
    const ahead = eye[2] - p.getZ(i) * unit;
    if (r.getX(i) === 0 && ahead > 0 && ahead < 3.2 && Math.abs(p.getX(i) * unit) < 0.6 && p.getY(i) * unit > eye[1] - 0.55) r.setX(i, cabin / 255);
  }
}

/** Middle and radius of the turning fan on the right side, from the disc that stands for it. */
function fanOf({ geometry: { attributes: { position: p, _rig: r } } }, { parts, unit }) {
  const fan = [0, 0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    const { drive, pivot } = parts[Math.round(r.getX(i) * 255)];
    if (drive !== 'whirl' || pivot[0] <= 0) continue;
    const far = Math.hypot(p.getX(i) * unit - pivot[0], p.getY(i) * unit - pivot[1]);
    if (far > fan[3]) fan.splice(0, 4, ...pivot, far);
  }
  return fan;
}

/** The spoilers of an airliner rise in a row, from the body outward (hero-rig.js, late). */
function row(parts) {
  for (const side of ['right', 'left']) {
    const lids = parts.filter((p) => p.drive === `spoiler-${side}`).sort((a, b) => Math.abs(a.pivot[0]) - Math.abs(b.pivot[0]));
    lids.forEach((p, i) => { p.late = i / Math.max(1, lids.length - 1); p.spoil = `spoil-${side}`; });
  }
}

/** painter: who paints an airliner's skin where there are no workers (tools, checks). */
export function loadHero(slug, renderer, painter) {
  let entry = assets.get(slug);
  if (!entry) {
    entry = { users: 0, promise: null };
    entry.promise = (async () => {
      const [read, model] = await fetchHero(slug);
      const asset = { slug, model, meshes: build(read, model.unit), skin: null };
      foldAhead(asset.meshes.hard, model, facts[slug]?.eye);
      if (isAirliner(slug)) {
        model.house = AIRLINERS[slug].house;
        row(model.parts);
        asset.fan = fanOf(asset.meshes.hard, model);
        const skin = await paintedSkin(slug, read, model, renderer, painter);
        asset.skin = skin.maps;
        asset.packs = [skin];
        return asset;
      }
      // Raw pictures: they do not stand in line with the city's sheets for the block encoders.
      const small = await openTexturePack(url(slug, 'skin-2k/pack.json'), renderer, { whole: true });
      await small.request();
      asset.skin = small.maps;
      asset.packs = [small];
      // The full set follows, unless one only passed by in the hangar; both are never kept longer than the exchange takes.
      setTimeout(async () => {
        if (entry.gone) return;
        const full = await openTexturePack(url(slug, 'skin-4k/pack.json'), renderer, { whole: true }).catch(() => null);
        if (!await full?.request().catch(() => null)) return;
        if (entry.gone) { if (!assets.has(slug)) full.dispose(); return; } // it went while its pictures were on the way
        asset.skin = full.maps;
        asset.packs.unshift(full);
        setTimeout(() => { if (asset.packs.pop() === small) small.dispose(); }, 500);
      }, 1200);
      if (US_PLAIN_ON && PLAIN.has(slug)) asset.openPlain = () => (asset.plainAsked ??= (async () => {
        const plain = await openTexturePack(url(slug, 'plain-4k/pack.json'), renderer, { whole: true });
        await plain.request();
        if (entry.gone) { if (!assets.has(slug)) plain.dispose(); return; }
        asset.packs.unshift(plain); // the small set stays the last one: it goes when the full one is here
        asset.plain = plain.maps.col[0];
      })().catch(() => { asset.plainAsked = null; })); // without it the design lies on the house's map, as before
      return asset;
    })();
    entry.promise.then(() => { entry.whole = true; }, () => assets.delete(slug));
    assets.set(slug, entry);
  }
  return entry.promise;
}
const flown = []; // the type in the air and the one before it: both stay loaded
/** Called while one flies it, not while one looks at it in the hangar. */
export function flying(slug) {
  if (flown[0] !== slug) flown.splice(0, 2, slug, ...flown.slice(0, 1));
}
let uses = 0;
function drop(slug) {
  const entry = assets.get(slug);
  if (!entry || --entry.users > 0) return;
  entry.used = ++uses;
  dropSpare();
}
/** The hangar walks to and fro between two aircraft: the last one that nobody shows any more stays, the others go, those too that were passed by before they were whole. */
export function dropSpare() {
  const spare = [...assets].filter(([s, e]) => e.whole && e.users <= 0 && !flown.includes(s)).sort(([, a], [, b]) => (b.used ?? 0) - (a.used ?? 0));
  for (const [old, e] of spare.slice(1)) {
    assets.delete(old);
    files.delete(old);
    e.gone = true;
    e.promise.then((a) => { for (const p of a.packs.splice(0)) p.dispose(); for (const m of Object.values(a.meshes)) m.geometry.dispose(); });
  }
}

/**
 * The programs all hulls share, held by three meshes that draw nothing. They link while the first aircraft is still on its
 * way, and nobody has to link them again when one aircraft goes before the next has come.
 */
export function heroPrograms() {
  const u = heroUniforms({ unit: 1, lengthM: 20, metal: [1, 1, 1], palette: [[0, 0, 0, 1, 0, 0]] }, new Float32Array(16));
  const geometry = new BufferGeometry();
  for (const [name, n] of [['position', 3], ['normal', 3], ['uv', 2], ['_rig', 4]]) geometry.setAttribute(name, new BufferAttribute(new Float32Array(3 * n), n));
  geometry.setDrawRange(0, 0);
  const materials = [skinMaterial(u), hardMaterial(u), glassMaterial(u)];
  materials[0].map = u.uOrm.value = new DataTexture(new Uint8Array(4), 1, 1);
  materials[0].normalMap = new DataTexture(new Uint8Array(2), 1, 1, RGFormat);
  const group = new Group();
  for (const m of materials) {
    const mesh = new Mesh(geometry, m);
    mesh.name = `${m.name}-program`;
    mesh.receiveShadow = m.name !== 'hero-glass';
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return { group, glass: group.children[2], dispose() { geometry.dispose(); materials[0].map.dispose(); materials[0].normalMap.dispose(); for (const m of materials) m.dispose(); } };
}

const at = new Vector3();
const seen = new Matrix4();
const drawn = (paint) => styleOf(paint) > 3;
const luma = (c) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
/** What the first paint of a hull still needs: its plain map, four seconds at most. */
export const paintReady = (asset, paint) => (wearsPlain(paint) && asset.openPlain && !asset.plain ? Promise.race([asset.openPlain(), new Promise((done) => { setTimeout(done, 4000); })]) : null);
/** No paint is darker than a twentieth: below that a hull loses its panels and reads navy under a blue sky. */
function lift(c) {
  const light = luma(c);
  return light < 0.05 ? c.addScalar(0.002).multiplyScalar(0.05 / (light + 0.002)) : c;
}

export class Hero {
  constructor(asset) {
    this.asset = asset;
    assets.get(asset.slug).users++;
    const { model, meshes } = asset;
    this.matrices = new Float32Array(model.parts.length * 16);
    this.u = heroUniforms(model, this.matrices);
    if (MOUTHS[asset.slug]) this.u.uMouth.value = MOUTHS[asset.slug];
    if (asset.fan) this.u.uFan.value.fromArray(asset.fan);
    US_PLANS[asset.slug]?.forEach((row, i) => this.u.uPlan.value[i].fromArray(row));
    this.object = new Group();
    this.object.name = `hero-${asset.slug}`;
    const shadow = shadowMaterial(this.u);
    const materials = { skin: skinMaterial(this.u), hard: hardMaterial(this.u), glass: glassMaterial(this.u) };
    this.materials = [...Object.values(materials), shadow];
    // Gloss of a washed airliner: the lacquer mirrors, the pigment under it hardly does. With the pigment's own broad gleam a tail between us and a low sun turned brown from edge to edge.
    this.coat = isAirliner(asset.slug) ? [0.55, 0.13] : [0.3, 0.18];
    [materials.skin.clearcoat, materials.skin.clearcoatRoughness] = this.coat;
    if (isAirliner(asset.slug)) { materials.skin.specularIntensity = 0.3; this.u.uBelow.value = 0.85; }
    this.level = 0;
    this.sweep = 1; // how far a paint put on in flight has run over the hull
    this.others = []; // the free paints one may try on here: whichever is asked for first, the program made for it draws them all, and the next one runs over the hull at once
    this.mesh = {};
    for (const [name, m] of Object.entries(meshes)) {
      const mesh = new Mesh(m.geometry, materials[name]);
      mesh.name = `hero-${name}`;
      mesh.receiveShadow = name !== 'glass';
      mesh.castShadow = !!m.levels[2];
      mesh.customDepthMaterial = shadow;
      // Shadow maps draw the simplest level of the same buffers.
      mesh.onBeforeShadow = () => m.geometry.setDrawRange(...m.levels[2]);
      mesh.userData.paceRange = true; // PACE: these hooks only change how much is drawn
      mesh.onAfterShadow = mesh.onBeforeRender = () => { this.seen = true; m.geometry.setDrawRange(...m.levels[this.level]); };
      this.mesh[name] = mesh;
      this.object.add(mesh);
    }
    this.mesh.glass.renderOrder = 2;
    this.setSkin();
    this.setLivery(null);
    this.pose({});
  }

  setSkin() {
    const { col, orm, nrm } = this.asset.skin;
    // Two channels, whatever the card holds them in: three builds one program for these and another for three channels, and never notices a change.
    if (nrm[0].format !== RED_GREEN_RGTC2_Format) nrm[0].format = RGFormat;
    const m = this.mesh.skin.material;
    m.map = col[0];
    m.normalMap = nrm[0];
    this.skin = this.asset.skin;
    this.u.uOrm.value = orm[0];
  }

  /** paint: { hull, trim, accent, pattern } as sRGB colours, a row of paints.js, or null for the house colours. */
  setLivery(paint) {
    const { uPaint: { value: p }, uPaintStyle: { value: style }, uSheet: { value: sheet }, uPaintFit: { value: fit }, uPaintCover: { value: cover }, uPaintPlain: { value: plain }, uPaintInk: { value: ink } } = this.u;
    for (let i = 0; i < 4; i++) p[i + 4].copy(p[i]);
    fit[1].copy(fit[0]);
    style.y = style.x;
    sheet.y = sheet.x;
    cover.y = cover.x;
    plain.y = plain.x;
    ink[1].copy(ink[0]);
    const fitted = !!paint?.fit;
    ['hull', 'trim', 'accent', 'more'].forEach((k, i) => { if (fitted) p[i].set(paint[k]); else if (!paint) p[i].fromArray(this.asset.model.house[Math.min(i, 2)]); else lift(p[i].set(paint[k] ?? paint.accent)); });
    style.x = fitted ? styleOf(paint) : PATTERNS[paint?.pattern] ?? 0;
    fit[0].fromArray(paint?.fit ?? [0, 0, 0, 0]);
    cover.x = fitted ? paint.cover : 0;
    sheet.x = fitted ? paint.metal : paint ? 0 : this.asset.model.bare ?? 0;
    plain.x = !wearsPlain(paint) || !this.asset.plain ? 0 : WORN.has(this.asset.slug) ? 2 : 1;
    if (plain.x) this.u.uPlain.value = this.asset.plain;
    ink[0].copy(p.slice(1, 4).reduce((best, c) => (Math.abs(luma(c) - luma(p[0])) > Math.abs(luma(best) - luma(p[0])) ? c : best))); // numbers and roundels: the colour that stands out most from the hull
    if (drawn(paint)) this.drawPaints(paint);
  }

  /**
   * Compiles the drawn paints of this type into the skin. The house colours do without them: a shorter program, sooner there.
   * What has no linked program is kept out of the picture (composer-preflight.js), and that would be the whole hull. So once
   * it has been seen, a twin that draws nothing asks for the longer program, and the hull takes it when it stands (pose).
   */
  drawPaints(paint) {
    const { geometry, material: m } = this.mesh.skin, { defines: has } = this.twin?.material ?? m; // what it draws, or is about to
    const patterns = patternsOf(heroId(this.asset.slug), paint, ...this.others);
    if (this.others.some(wearsPlain)) this.asset.openPlain?.();
    if (Object.keys(patterns).every((k) => k in has)) return; // an airliner has none: its designs are painted
    const defines = { ...has, DRAWN_PAINT: 1, ...patterns };
    this.dropTwin();
    if (!this.seen) { m.defines = defines; m.needsUpdate = true; return; }
    const next = skinMaterial(this.u);
    for (const k of ['map', 'normalMap', 'envMap', 'onBeforeCompile', 'customProgramCacheKey']) next[k] = m[k]; // whatever a hall has taught it
    next.defines = defines;
    next.userData = { ...m.userData };
    const twin = this.twin = new Mesh(geometry, next);
    twin.name = 'hero-skin-next';
    twin.receiveShadow = true;
    twin.onBeforeRender = () => { twin.linkedAt ??= performance.now(); geometry.setDrawRange(0, 0); };
    this.object.add(twin);
  }

  takeProgram() {
    const { twin, mesh: { skin: { material: m } } } = this;
    // Linked is not yet ready to draw: the driver translates it once more, in its own time, and whoever draws at once stands still for half a second.
    if (!(performance.now() - twin.linkedAt > 1200)) return;
    if (m.defines !== twin.material.defines) { m.defines = twin.material.defines; m.needsUpdate = true; this.seen = false; }
    else if (this.seen) this.dropTwin();
  }

  dropTwin() {
    this.twin?.removeFromParent();
    this.twin?.material.dispose();
    this.twin = null;
  }

  /** The first paint is simply there; a later one runs over the hull from nose to tail once it can be drawn. */
  wear(paint) {
    if (!this.worn) { this.worn = true; this.setLivery(paint); return; }
    if (drawn(paint)) this.drawPaints(paint);
    this.next = { paint, plain: wearsPlain(paint) && !this.asset.plain ? this.asset.openPlain?.().then(() => { if (this.next?.paint === paint) this.next.plain = null; }) : null };
  }

  /** 0 shows the paint before, 1 the new one; it runs from nose to tail. */
  setWipe(t) {
    const { min, max } = this.asset.meshes.skin.geometry.boundingBox;
    this.u.uPaintStyle.value.z = t >= 1 ? 1e6 : min.z + (max.z - min.z) * t;
  }

  /** k per drive, see hero-rig.js; dt in seconds moves a paint that is being put on */
  pose(k, dt = 0) {
    if (this.twin) this.takeProgram();
    if (this.next && !this.next.plain && !this.twin) { this.setLivery(this.next.paint); this.next = null; this.setWipe(this.sweep = 0); }
    if (this.sweep < 1) this.setWipe(this.sweep = Math.min(1, this.sweep + dt / 1.4));
    solveParts(this.asset.model.parts, k, this.matrices);
    this.u.uPetals.value = 1 + 0.16 * (k.nozzle ?? 0);
    this.u.uFlex.value.x = k.flex ?? 0;
    if (this.asset.fan) this.u.uFanTurn.value.set(k.beat ?? 0, k.spun ? this.asset.model.fan + 0.9 * (1 - (k.whine ?? 1)) : 0); // whole: its blades, the rest: how slowly it turns
    if (this.skin !== this.asset.skin) this.setSkin();
  }

  /** FOOT: the door its pilot stands in, a look of foot/exit/looks.js, or null: its skin has a hole there. */
  opens(look) { if (this.u.uHoleAt) setHole(this.u, look); }

  /** Rain on the hull: it wets within seconds, and the airflow dries it in half a minute. */
  setRain(rain, dt, speed) {
    const { uWet: { value: w } } = this.u;
    const to = Math.min(1, rain * 1.6);
    w.x += (to - w.x) * (1 - Math.exp(-dt / (to > w.x ? 3 : 12)));
    if (w.x < 0.004) w.x = 0;
    w.y = w.x ? w.y + dt * Math.min(5, 0.2 + speed * 0.05) : 0;
    const { material } = this.mesh.skin;
    material.clearcoat = this.coat[0] + (0.95 - this.coat[0]) * w.x;
    material.clearcoatRoughness = this.coat[1] + (0.05 - this.coat[1]) * w.x;
  }

  /** The burner lights the tail: two lamps behind the nozzles, in view space. */
  setFire(level, matrixWorld, camera) {
    const n = this.asset.model.nozzle;
    if (!n) return;
    const e = seen.multiplyMatrices(camera.matrixWorldInverse, matrixWorld).elements;
    const reach = e[0] * e[0] + e[1] * e[1] + e[2] * e[2]; // view units a metre, squared
    this.u.uFire.value.forEach((v, i) => {
      at.set(i ? -n[0] : n[0], n[1], n[2] + n[3] + 1.1).applyMatrix4(seen);
      v.set(at.x, at.y, at.z, i && !n[0] ? 0 : 26 * level * reach);
    });
  }

  /** Strobes and beacons light the skin beside them: up to four rows [x, y, z in body metres, r, g, b, power] (effects/lamps.js). */
  setFlashes(rows, matrixWorld, camera) {
    const e = matrixWorld.elements;
    const reach = e[0] * e[0] + e[1] * e[1] + e[2] * e[2];
    this.u.uFlash.value.forEach((v, i) => {
      const row = rows?.[i];
      if (!row?.[6]) { v.w = 0; return; }
      at.set(row[0], row[1], row[2]).applyMatrix4(matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      v.set(at.x, at.y, at.z, row[6] * reach);
      this.u.uFlashTint.value[i].set(row[3], row[4], row[5]);
    });
  }

  dispose() {
    this.object.removeFromParent();
    for (const m of this.materials) m.dispose();
    this.dropTwin();
    drop(this.asset.slug);
  }
}
