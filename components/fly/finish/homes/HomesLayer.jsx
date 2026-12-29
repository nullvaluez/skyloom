'use client';
/* eslint-disable react-hooks/immutability -- runtime and the shared uniforms are the scene's imperative bus. */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useAfterFrame } from '@/components/fly/finish/pace/use-after';
import { DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, MathUtils, Mesh, NoColorSpace, RedFormat, RGBAFormat, SRGBColorSpace, Texture, Vector4 } from 'three';
import { registerBuildingLayer } from '@/lib/fly/building-contact';
import { cinemaEnvironment } from '@/lib/fly/cinema-frame';
import { getSatBldgFade } from '@/lib/fly/toy-world/world-bend';
import { mercatorScale } from '@/lib/fly/coords';
import { curveAt, solarHour } from '@/lib/fly/night-rhythm';
import { CITY_UNIFORMS } from '@/lib/fly/finish/city/uniforms';
import { toNative } from '@/lib/fly/finish/image/api';
import { lampsLit, nightPalette } from '@/lib/fly/finish/land/night-palette';
import { SKY_UNIFORMS } from '@/lib/fly/finish/sky/uniforms';
import { coverHalls } from '@/lib/fly/finish/homes/hall-cover';
import { HALLS } from '@/lib/fly/finish/homes/hall-shader';
import { HOUSES } from '@/lib/fly/finish/atlas/houses';
import { factsOf, placeOf } from '@/lib/fly/finish/atlas/index';
import { FAR, FarHomes } from '@/lib/fly/finish/homes/far-homes';
import { FarSupply } from '@/lib/fly/finish/homes/far-supply';
import { TowerStore } from '@/lib/fly/finish/homes/towers/store';
import { HomesEngine, REACH } from '@/lib/fly/finish/homes/homes-engine';
import { createHomeMaterials, createHomeUniforms } from '@/lib/fly/finish/homes/house-material';
import { buildHouse } from '@/lib/fly/finish/homes/house-model';
import { buildWorldHouse } from '@/lib/fly/finish/homes/world/model';
import { HOUSE_PARTS } from '@/lib/fly/finish/homes/house-shader';
import { WORLD_HOUSE, WORLD_PARTS } from '@/lib/fly/finish/homes/world/world-shader';
import { createLampPoints } from '@/lib/fly/finish/homes/lamp-points';
import { buildLights, createLightsMaterial } from '@/lib/fly/finish/homes/lights';
import { HomesMask } from '@/lib/fly/finish/homes/mask';
import { BOXES, FEW, buildThing } from '@/lib/fly/finish/homes/props-model';
import { THING_WORDS } from '@/lib/fly/finish/homes/props';
import { THINGS } from '@/lib/fly/finish/homes/props-shader';
import { YARD_UNIFORMS } from '@/lib/fly/finish/homes/plot-shader';
import { buildQuarter } from '@/lib/fly/finish/homes/quarter/model';
import { QUARTER } from '@/lib/fly/finish/homes/quarter/quarter-shader';
import { breath, createSmoke } from '@/lib/fly/finish/homes/smoke';
import { createGarlands } from '@/lib/fly/finish/homes/garlands';
import { createWraps } from '@/lib/fly/finish/homes/wraps';
import { fetchAgain } from '@/lib/fly/finish/fetch-again';
import { hoursAhead } from '@/lib/fly/finish/newyear/when';
import { holyNight, yearsNight } from '@/lib/fly/finish/homes/nights';
import { LATE, duskOf } from '@/lib/fly/finish/homes/yule';
import { turns } from '@/lib/fly/finish/pace/turns';
import { FINISH_ADDRESS_ON, FINISH_FOOT_ON, FINISH_NUMBERS_CFG, FINISH_NUMBERS_ON } from '@/lib/fly/finish-line';
import { pins } from '@/lib/fly/finish/address/pin';
import { liftAt } from '@/lib/fly/finish/foot/ground/lift';
import { hiddenIn } from '@/lib/fly/finish/numbers/hidden';
import { knownIn } from '@/lib/fly/finish/numbers/known';
import { useFlyStore } from '@/stores/fly-store';

/** Share of lit rooms by solar hour: at supper most, past midnight few. */
const EVENING = [[0, 0.16], [2, 0.05], [5, 0.05], [6.5, 0.28], [8, 0.14], [16, 0.16], [17, 0.34], [18.5, 0.5], [20.5, 0.56], [22.5, 0.4], [24, 0.16]];
/** Share of shops and offices with their light on. */
const OPEN = [[0, 0.22], [1, 0.12], [5, 0.16], [7, 0.7], [9, 1], [19.5, 1], [21, 0.8], [22.5, 0.42], [24, 0.22]];
/** Share of the fires that burn, on a day of frost. */
const FIRES = [[0, 0.4], [2, 0.18], [5, 0.2], [7.5, 0.6], [11, 0.5], [15, 0.45], [17.5, 0.85], [20, 1], [22.5, 0.75], [24, 0.4]];
const BANDS = [[0, REACH.near], [REACH.near, REACH.middle], [REACH.middle, REACH.rise[1]]];

/** What the clocks on the towers say, 0 to 12: the time people there go by. */
const clockHour = (lat, lon) => { const ms = window.__flySunOverride ?? Date.now(); return (((ms / 3600000 + hoursAhead(lat, lon, ms)) % 12) + 12) % 12; };

/** The weeks people hang up lights. */
const festive = (ms) => { const d = new Date(ms); return d.getUTCMonth() === 11 || (d.getUTCMonth() === 0 && d.getUTCDate() < 7); };
/** Behind two windows in five somebody is still up. */
const AWAKE = 0.42;
/** Under a high full moon the land is bright: lamps, windows and strings of light burn stronger by as much, or they would drown in it. */
const againstMoon = (light) => 1 + 2.2 * (light ? (0.21 * light.moon[0] + 0.72 * light.moon[1] + 0.07 * light.moon[2]) * Math.max(0, light.moonDir[1]) : 0);

/** Pools are under a sheet: autumn to spring beyond the 34th parallel. */
const coldNow = (lat) => { const m = new Date(window.__flySunOverride ?? Date.now()).getUTCMonth(); return Math.abs(lat) > 34 && (lat > 0 ? m > 8 || m < 4 : m > 3 && m < 10); };

/** One level of the house, or its lights (i = 3): a mesh and the list of homes it draws. The middle level's list serves what of the lights is seen close by, too. */
function makeLevel(uniforms, i, middle = null) {
  const g = new InstancedBufferGeometry(), lights = i === 3, src = lights ? buildLights(false) : buildHouse(i, false, !!TRUTH?.roofs), band = { value: new Vector4(...(lights ? [0, REACH.rise[1]] : BANDS[i]), ...REACH.rise) };
  const { color, depth } = lights ? { color: createLightsMaterial(uniforms, band) } : createHomeMaterials(uniforms, band);
  for (const [name, a] of Object.entries(src.attributes)) g.setAttribute(name, a);
  g.setIndex(src.index); g.instanceCount = 0;
  const mesh = new Mesh(g, color), level = { mesh, all: 0, shade: 0, guests: [] };
  Object.assign(mesh, { name: lights ? 'homes-lights' : `homes-${i}`, frustumCulled: false, receiveShadow: !lights, visible: false, raycast() {} });
  level.room = (n) => { // the list's array, with space for n
    const a = g.attributes.aHome;
    if (!a || a.count < n) { g.dispose(); level.shadow?.geometry.dispose(); level.worldShadow?.geometry.dispose(); g.setAttribute('aHome', new InstancedBufferAttribute(new Float32Array(Math.ceil(n * 1.3) + 64), 1).setUsage(DynamicDrawUsage)); }
    level.shadow?.geometry.setAttribute('aHome', g.attributes.aHome);
    level.worldShadow?.geometry.setAttribute('aHome', g.attributes.aHome);
    for (const q of level.guests) if (q.attributes.aHome !== g.attributes.aHome) { q.dispose(); q.setAttribute('aHome', g.attributes.aHome); }
    return g.attributes.aHome.array;
  };
  if (!lights) { // the houses of the world: the same list, a model and a program of their own, each folding away what is the other's; and near by a program each for what stands on and before the houses
    const own = createHomeMaterials(uniforms, band, WORLD_HOUSE), dressed = (src_) => { const q = new InstancedBufferGeometry(); for (const [name, a] of Object.entries(src_.attributes)) q.setAttribute(name, a); q.setIndex(src_.index); q.instanceCount = 0; return q; }, w = dressed(buildWorldHouse(i)); level.guests.push(w);
    level.world = Object.assign(new Mesh(w, own.color), { name: `homes-world-${i}`, frustumCulled: false, receiveShadow: true, visible: false, raycast() {} }); level.world.userData.warmForLaunch = true; level.own = own;
    const more = (name, how, q) => { const { color, depth } = createHomeMaterials(uniforms, band, how); depth.dispose(); level.guests.push(q); const part = Object.assign(new Mesh(q, color), { name: `${name}-${i}`, frustumCulled: false, receiveShadow: true, visible: false, raycast() {} }); part.userData.warmForLaunch = true; return part; };
    if (i < 2) Object.assign(level, { parts: more('homes-parts', HOUSE_PARTS, dressed(buildHouse(i, true))), worldParts: more('homes-world-parts', WORLD_PARTS, dressed(buildWorldHouse(i, true))) });
    if (i === 1) { const box = dressed(buildWorldHouse(2)); level.worldShadow = Object.assign(new Mesh(box, own.color), { name: 'homes-world-shadow', frustumCulled: false, castShadow: true, customDepthMaterial: own.depth, visible: false, raycast() {}, onBeforeShadow() { box.instanceCount = level.shade; }, onAfterShadow() { box.instanceCount = 0; } }); level.worldShadow.userData.paceRange = true; }
  }
  if (i === 1) { // a box with its roof throws the same shadow: the far level casts for near and middle, nearest first, and is never seen itself
    const box = new InstancedBufferGeometry(), far = buildHouse(2, false, !!TRUTH?.roofs); for (const [name, a] of Object.entries(far.attributes)) box.setAttribute(name, a);
    box.setIndex(far.index); box.instanceCount = 0; const shadow = level.shadow = new Mesh(box, color);
    Object.assign(shadow, { name: 'homes-shadow', frustumCulled: false, castShadow: true, customDepthMaterial: depth, visible: false, raycast() {}, onBeforeShadow() { box.instanceCount = level.shade; }, onAfterShadow() { box.instanceCount = 0; } }); shadow.userData.paceRange = true;
  }
  if (lights) {
    const near = new InstancedBufferGeometry(), src_ = buildLights(true); for (const [name, a] of Object.entries(src_.attributes)) near.setAttribute(name, a); near.setIndex(src_.index); near.instanceCount = 0;
    middle.guests.push(near); level.near = Object.assign(new Mesh(near, color), { name: 'homes-lights-near', frustumCulled: false, visible: false, raycast() {} });
  }
  level.write = (n, shade = 0) => { const a = g.attributes.aHome; for (const q of level.guests) q.instanceCount = n; level.all = g.instanceCount = n; level.shade = shade; a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; };
  /** kinds: 1 there are homes of North America among them, 2 of the world. */
  level.show = (kinds) => { mesh.visible = level.all > 0 && (kinds & 1) > 0; level.world.visible = level.all > 0 && (kinds & 2) > 0; if (level.parts) { level.parts.visible = mesh.visible; level.worldParts.visible = level.world.visible; } if (level.shadow) { level.shadow.visible = level.shade > 0 && (kinds & 1) > 0; level.worldShadow.visible = level.shade > 0 && (kinds & 2) > 0; } };
  level.dispose = () => { for (const q of [g, level.shadow?.geometry, level.near?.geometry, level.world?.geometry, level.parts?.geometry, level.parts?.material, level.worldParts?.geometry, level.worldParts?.material, level.worldShadow?.geometry, color, depth, level.own?.color, level.own?.depth]) q?.dispose(); };
  return level;
}

/** The lots of old quarters, wall to wall: near, middle, far. The far shape throws the shadow for what is near. */
function makeTown(uniforms) {
  const bands = [[0, REACH.town[0]], REACH.town, [REACH.town[1], REACH.rise[1]]], dressed = (l) => { const src = buildQuarter(l), g = new InstancedBufferGeometry(); for (const [name, a] of Object.entries(src.attributes)) g.setAttribute(name, a); g.setIndex(src.index); g.instanceCount = 0; return g; };
  const levels = bands.map((b, i) => {
    const { color, depth } = createHomeMaterials(uniforms, { value: new Vector4(...b, ...REACH.rise) }, QUARTER), g = dressed(i), mesh = Object.assign(new Mesh(g, color), { name: `homes-town-${i}`, frustumCulled: false, receiveShadow: true, visible: false, raycast() {} }), level = { mesh, all: 0 }; mesh.userData.warmForLaunch = true;
    if (i === 1) { const box = dressed(2); level.shadow = Object.assign(new Mesh(box, color), { name: 'homes-town-shadow', frustumCulled: false, castShadow: true, customDepthMaterial: depth, visible: false, raycast() {}, onBeforeShadow() { box.instanceCount = level.all; }, onAfterShadow() { box.instanceCount = 0; } }); level.shadow.userData.paceRange = true; }
    level.room = (n) => { if (!g.attributes.aHome || g.attributes.aHome.count < n) { g.dispose(); level.shadow?.geometry.dispose(); g.setAttribute('aHome', new InstancedBufferAttribute(new Float32Array(Math.ceil(n * 1.3) + 64), 1).setUsage(DynamicDrawUsage)); level.shadow?.geometry.setAttribute('aHome', g.attributes.aHome); } return g.attributes.aHome.array; };
    level.write = (n) => { level.all = g.instanceCount = n; mesh.visible = n > 0; if (level.shadow) level.shadow.visible = n > 0; const a = g.attributes.aHome; if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; } };
    level.dispose = () => { g.dispose(); level.shadow?.geometry.dispose(); color.dispose(); depth.dispose(); };
    return level;
  });
  return levels;
}

/** What stands round the homes: near (i = 0) with all its parts, farther out with the first few. */
function makeThings(uniforms, i) {
  const g = new InstancedBufferGeometry(), src = buildThing(i ? FEW : BOXES), { color, depth } = createHomeMaterials(uniforms, { value: new Vector4(...(i ? REACH.things : [0, REACH.things[0]]), ...REACH.rise) }, THINGS);
  g.setAttribute('position', src.attributes.position); g.setIndex(src.index); g.instanceCount = 0;
  const mesh = new Mesh(g, color), level = { mesh, all: 0 };
  Object.assign(mesh, { name: `homes-things-${i}`, frustumCulled: false, receiveShadow: true, castShadow: i === 0, customDepthMaterial: depth, visible: false, raycast() {} });
  level.room = (n) => { const a = g.attributes.aThing; if (!a || a.count < n) { g.dispose(); g.setAttribute('aThing', new InstancedBufferAttribute(new Float32Array(Math.ceil(n * 1.3 + 256) * THING_WORDS), THING_WORDS).setUsage(DynamicDrawUsage)); } return g.attributes.aThing.array; };
  level.write = (n) => { const a = g.attributes.aThing; level.all = g.instanceCount = n; mesh.visible = n > 0; a.clearUpdateRanges(); a.addUpdateRange(0, n * THING_WORDS); a.needsUpdate = true; };
  level.dispose = () => { g.dispose(); color.dispose(); depth.dispose(); };
  return level;
}

/** Shops, schools, sheds and flats of all tiles (hall-store.js): one mesh, its shadow near by only. */
function makeHalls(uniforms, geometry) {
  const { color, depth } = createHomeMaterials(uniforms, { value: new Vector4(0, 1e6, 0, 0) }, HALLS, { value: new Vector4(0, 1100, 0, 0) }), mesh = new Mesh(geometry, color);
  Object.assign(mesh, { name: 'homes-halls', frustumCulled: false, castShadow: true, receiveShadow: true, customDepthMaterial: depth, visible: false, raycast() {} });
  mesh.userData.warmForLaunch = 'first'; // composer-preflight.js: shown only once there are some, but asked for at once
  return { mesh, dispose() { color.dispose(); depth.dispose(); } };
}
/** A sheet of small pictures: the letters of the signs (glyphs.js), the lit figures on the lawns (lights.js). Until it is here they are blank. */
function loadSheet(name, slot, what) {
  const t = new Texture(); Object.assign(t, { flipY: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 4 }, what);
  fetchAgain(`/finish/homes/${name}.png`, 'blob').then((b) => createImageBitmap(b, { colorSpaceConversion: 'none' })).then((image) => { t.image = image; t.needsUpdate = true; slot.value = t; }).catch(() => {});
  return t;
}

/** The heads of the street lamps: one mesh, written when a tile has come. */
function makeLamps(uniforms) {
  const { geometry, material, tint, write } = createLampPoints(uniforms), mesh = new Mesh(geometry, material);
  Object.assign(mesh, { name: 'homes-lamps', frustumCulled: false, visible: false, raycast() {} });
  return { mesh, tint, write, get all() { return geometry.instanceCount; }, dispose() { geometry.dispose(); material.dispose(); } };
}

/** Trees wound with small lights, garlands in the streets: one mesh each, written with the lamps. */
function makeFestive(name, { geometry, material, write, high, dispose = () => { geometry.dispose(); material.dispose(); } }) {
  const mesh = Object.assign(new Mesh(geometry, material), { name, frustumCulled: false, visible: false, raycast() {} });
  return { mesh, write, high, dispose, get all() { return geometry.instanceCount; } };
}

/** Smoke from the chimneys: hangs in the air, so it is drawn after the picture is rebuilt. */
function makeSmoke(uniforms) {
  const { geometry: g, material, uniforms: own } = createSmoke(uniforms), mesh = new Mesh(g, material), off = toNative(mesh), level = { mesh, own, all: 0 };
  Object.assign(mesh, { name: 'homes-smoke', frustumCulled: false, visible: false, raycast() {} });
  level.room = (n) => { if (!g.attributes.aHome || g.attributes.aHome.count < n) { g.dispose(); g.setAttribute('aHome', new InstancedBufferAttribute(new Float32Array(Math.ceil(n * 1.3) + 64), 1).setUsage(DynamicDrawUsage)); } return g.attributes.aHome.array; };
  level.write = (n) => { const a = g.attributes.aHome; level.all = g.instanceCount = n; a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; };
  level.dispose = () => { off(); g.dispose(); material.dispose(); };
  return level;
}

/** How much of CITY's detailed ring stands in a tile, 0..1. */
function cityNear(runtime, { tx, ty }) { let k = 0; runtime.satBuildings?.forEachArchitectureCoverage(({ x, y }, _, birth) => { if (x === tx && y === ty) k = Math.max(k, birth); }); return k * getSatBldgFade(); }

/** How much of NATURE's trees stands in a z14 tile between two distances (true metres), 0..1: single ones and those of our gardens near by, those of its far ring beyond, which without its land cover has none in a town. */
function woodNear({ forest, homes }, { tx, ty }, from, to) {
  if (!forest) return 1;
  const grown = (q) => (q?.state === 'live' ? q.birth : q?.state === 'empty' && q.known ? 1 : 0), [a, b] = forest.hand, own = homes.tiles.get(`${tx}/${ty}`);
  const garden = from < REACH.trees[0] * 0.9 && own?.state !== 'none' && !(own?.state === 'live' && !own.trees) ? grown(forest.tiles.get(`guest/homes/${tx}/${ty}`)) : 1; // the trees of the gardens come with the true homes
  const near = from < a ? Math.min(garden, Math.max(grown(forest.tiles.get(`near/${tx}/${ty}`)), grown(forest.tiles.get(`near/${tx}/${ty}~`)))) : 1, far = to > b ? grown(forest.tiles.get(`far/${tx >> 2}/${ty >> 2}`)) : 1;
  return Math.min(near, far, forest.weight * 1.02);
}
/** Everything a level draws. */
const drawn = (l) => [l.mesh, l.shadow, l.near, l.world, l.parts, l.worldParts, l.worldShadow].filter(Boolean);
const mixed = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
/** What the simple trees round the far houses look like in this place today. */
function dressCrowns({ uniforms: U }, runtime, lat, lon) {
  const { trees, firs } = factsOf(HOUSES, placeOf(lat, lon)), { leaf = 1, autumn = 0 } = runtime.season ?? {};
  U.uFarCrown.value.set(...trees); U.uFarFir.value.set(firs, 1 - leaf); U.uFarLeaf.value.set(...mixed([0.128, 0.104, 0.082], mixed([0.044, 0.07, 0.026], [0.13, 0.078, 0.028], autumn), leaf));
}

/** FINISH_NUMBERS, for the workers, which know no switches: the open data say which houses there are, nothing is said of those the player hides, and what he knows of a house goes before the dice. */
const TRUTH = FINISH_NUMBERS_ON && FINISH_NUMBERS_CFG.homes ? { signs: FINISH_NUMBERS_CFG.signs || FINISH_NUMBERS_CFG.doors, roofs: !!FINISH_NUMBERS_CFG.roofs, hidden: hiddenIn, known: FINISH_ADDRESS_ON ? (tx, ty) => [...knownIn(tx, ty), ...pins().saidIn(tx, ty)] : knownIn } : null;

/** The homes of suburbs and villages where the map has none (lib/fly/finish/homes/). */
export function HomesLayer({ runtime, flight }) {
  const gl = useThree((s) => s.gl), group = useRef(null), homes = useMemo(() => ({ engine: null, uniforms: createHomeUniforms(), levels: [], vel: [0, 0], last: null, ground: null }), []), choice = turns.of('far homes');
  useEffect(() => {
    const parent = group.current, engine = (homes.engine = new HomesEngine()), far = (homes.far = engine.far = new FarHomes(REACH.rise));
    const towers = (homes.towers = new TowerStore()), supply = (homes.supply = new FarSupply(far, towers)); parent.add(far.mesh, far.crowns, far.sun, far.flashes);
    homes.uniforms.uHomeRows.value = engine.rows; homes.mask = new HomesMask(engine.rows);
    const sheets = [loadSheet('letters', homes.uniforms.uLetters, { colorSpace: NoColorSpace, format: RedFormat }), loadSheet('figures', homes.uniforms.uFigures, { colorSpace: SRGBColorSpace, format: RGBAFormat })];
    const restored = () => { engine.reset(); far.reset(); homes.mask?.reset(); if (towers.mesh) parent.remove(towers.mesh); towers.reset(); supply.again(); homes.ground = null; };
    gl.domElement.addEventListener('webglcontextrestored', restored);
    // The ground at the house's own place. groundMaps.range() knows whole terrain tiles only: below a cliff their highest point made a wall of air 380 m tall of every cabin.
    const heightAt = (x, z) => { const h = runtime.engine?.getElevationAt(MathUtils.RAD2DEG * (x / 6378137), MathUtils.RAD2DEG * Math.atan(Math.sinh(-z / 6378137))) ?? null, a = runtime.origin?.anchor; return h == null || !a ? h : h + liftAt(x - a.x, z - a.z); }; // on foot the land stands up by a kerb
    const off = registerBuildingLayer(runtime, (columns, x, z, radius, bottom) => { engine.collect(columns, x, z, radius, bottom, heightAt); towers.collect(columns, x, z, radius, bottom, heightAt); });
    runtime.homes = { get ready() { return engine.settled; }, stats: engine.stats, get tiles() { return engine.tiles; }, get lamps() { return homes.levels[4]; }, far, supply, towers, engine, get uniforms() { return homes.uniforms; } }; // lamps: LIGHT mirrors them in wet streets; engine, uniforms: the numbers stand on the same rows and heights
    const arrived = runtime.arrivals?.expect('homes', () => engine.arrived(flight.pos.x, flight.pos.z, flight.heading, mercatorScale(flight.latDeg ?? 0)), { waitMs: 16000 }), housed = runtime.arrivals?.expect('houses', () => !!homes.ground?.ready && supply.arrived(0.5), { waitMs: 25000 }); // the true ones, nine to ten seconds on a full PC; and simple ones in the nearer half of the view, for which nothing but the map must come
    return () => { off?.(); arrived?.(); housed?.(); supply.dispose(); homes.supply = null; if (towers.mesh) parent?.remove(towers.mesh); towers.dispose(); homes.towers = null; gl.domElement.removeEventListener('webglcontextrestored', restored); for (const l of homes.levels) { parent?.remove(...drawn(l)); l.dispose(); } homes.levels = []; homes.ground = null; parent?.remove(far.mesh, far.crowns, far.sun, far.flashes); far.dispose(); homes.far = null; engine.dispose(); homes.engine = null; homes.mask.dispose(); homes.mask = null; for (const t of sheets) t.dispose(); delete runtime.homes; };
  }, [flight, gl, homes, runtime]);

  // Streaming, with the other ground layers.
  useAfterFrame(({ clock, camera }, dt) => {
    const t0 = performance.now(), { engine, vel } = homes, to = camera.matrixWorld.elements, p = flight.pos, k = mercatorScale(flight.latDeg ?? 0), last = homes.last;
    if (!engine) return;
    if (last && dt > 1e-4) { const vx = (p.x - last[0]) / dt, vz = (p.z - last[1]) / dt, jump = Math.hypot(vx, vz) > 4000 * k, a = Math.min(1, dt / 0.4); vel[0] = jump ? 0 : vel[0] + (vx - vel[0]) * a; vel[1] = jump ? 0 : vel[1] + (vz - vel[1]) * a; }
    homes.last = [p.x, p.z];
    engine.update({ x: p.x, z: p.z, vx: vel[0], vz: vel[1], heading: flight.heading, look: Math.atan2(-to[8], to[10]), k, agl: p.y - (flight.groundElev ?? 0), now: clock.elapsedTime, dt, curtain: !!runtime.worldLoading, truth: TRUTH, roofs: FINISH_FOOT_ON, feet: !!runtime.foot?.on, photo: homes.photo ??= runtime.engine?.imagerySource?.getUrl?.(0, 0, 1)?.replace(/\/tile\/\d+\/\d+\/\d+/, '/tile/{z}/{y}/{x}') });
    if (runtime.land?.canvas && engine.canvas !== runtime.land.canvas) engine.paintInto(runtime.land.canvas);
    if (engine.low) homes.supply.update({ x: p.x, z: p.z, vx: vel[0], vz: vel[1], heading: flight.heading, look: Math.atan2(-to[8], to[10]), k, reach: FAR.gone, photo: homes.photo, now: clock.elapsedTime });
    if (window.__flyStats) window.__flyStats.homes = engine.stats;
    homes.spent = performance.now() - t0;
  }, -45, 'homes');

  // After every camera rig and NATURE's height maps, before the shadow maps.
  useFrame(({ camera, clock }, dt) => {
    const t0 = performance.now(), { engine, uniforms: U, levels } = homes, anchor = runtime.origin?.anchor, ground = runtime.groundMaps;
    if (!engine || !anchor || !ground || !group.current) return;
    if (homes.ground !== ground) { // the materials share the height maps' uniforms. They are made before the heights are there: their programs take the compiler up to ten seconds.
      homes.ground = ground; Object.assign(U, ground.uniforms); homes.far.dress(U); group.current.add(homes.towers.open(gl, U));
      for (const l of levels) { group.current.remove(...drawn(l)); l.dispose(); }
      homes.levels = [0, 1, 2].map((i) => makeLevel(U, i)); homes.levels.push(makeLevel(U, 3, homes.levels[1])); homes.levels.push(makeLamps(U), makeThings(U, 0), makeThings(U, 1), makeHalls(U, engine.halls.geometry), makeFestive('homes-wraps', createWraps(U)), makeSmoke(U), makeFestive('homes-garlands', createGarlands(U))); homes.levels.push(...makeTown(U)); for (const l of homes.levels) group.current.add(...drawn(l));
      // What a first picture over any suburb shows is asked for now, with its shadow, not when the heights have come and the first house stands: ten seconds later, and four to seven seconds long (composer-preflight.js).
      for (const o of group.current.children) if (/^homes-(\d|shadow$|parts-|things-)/.test(o.name)) o.userData.warmForLaunch = 'first';
      engine.version++;
    }
    if (!ground.ready) return;
    const k = mercatorScale(flight.latDeg ?? 0);
    engine.upload(gl, runtime.worldLoading);
    engine.lists(camera.position.x + anchor.x, camera.position.z + anchor.z, k, { near: homes.levels[0], middle: homes.levels[1], far: homes.levels[2], lights: homes.levels[3], lamps: homes.levels[4], wraps: homes.levels[8], smoke: homes.levels[9], garlands: homes.levels[10], town: homes.levels.slice(11, 14) });
    const choose = choice.due(camera, homes.ground, dt); // the towers go by the same eye
    if (choose) homes.far.update(gl, choice.eye, anchor, k, { loose: choice.m, dt: choice.dt, curtain: !!runtime.worldLoading, near: (t) => (t.dense ? cityNear(runtime, t) : engine.shown(`${t.tx}/${t.ty}`)), wood: (t, from, to) => woodNear(runtime, t, from, to), ground: flight.groundElev ?? 0, sky: runtime.sky?.field, sunUp: cinemaEnvironment.sunDir[1], night: cinemaEnvironment.night }); engine.stats.far = homes.far.stats; engine.stats.towers = homes.towers.stats; coverHalls(engine, flight.pos.x, flight.pos.z, anchor, SPAN, 16384);
    homes.towers.update({ keep: !choose, loose: choice.m, eye: camera.position, anchor, frustum: homes.far.frustum, k, clock: clock.elapsedTime, hour: clockHour(flight.latDeg ?? 0, (flight.pos.x / (Math.PI * 6378137)) * 180), curtain: !!runtime.worldLoading, ground: flight.groundElev ?? 0 });
    engine.things(camera.position.x + anchor.x, camera.position.z + anchor.z, k, homes.levels.slice(5, 7)); homes.levels[7].mesh.visible = engine.halls.n > 0;
    const far = homes.levels[2]; for (let i = 0; i < 3; i++) homes.levels[i].show(engine.kinds);
    if (far.all) homes.mask.update(gl, engine, far.mesh.geometry.attributes.aHome, far.all, flight.pos.x, flight.pos.z, k, anchor);
    engine.lend(flight.pos.x, flight.pos.z, k, { forest: runtime.forest, park: runtime.landPark, fair: homes.fair });
    group.current.position.set(anchor.x, 0, anchor.z); // rows are relative to the floating origin: this cancels the parent's shift
    U.uHomeEye.value.copy(camera.position); U.uHomeK.value = k;
    engine.slots.forEach((t, i) => { const v = U.uHomeTile.value[i]; if (t) v.set((t.tx - 8192) * SPAN - anchor.x, (t.ty - 8192) * SPAN - anchor.z, SPAN, t.birth); else v.w = 0; });
    const hour = solarHour(runtime.sun, runtime.geo?.y ?? flight.latDeg ?? 40), when = window.__flySunOverride ?? Date.now(), lon = (flight.pos.x / (Math.PI * 6378137)) * 180, holy = holyNight(when, lon), up = holy || yearsNight(when, hoursAhead(flight.latDeg ?? 0, lon, when)), lit = lampsLit(cinemaEnvironment); // lamps, windows, strings and candles come on together, with the streets
    U.uHomeNight.value.set(lit * againstMoon(runtime.sky?.light), Math.max(curveAt(EVENING, hour), up ? AWAKE : 0), SKY_UNIFORMS.uSkyWet.value, clock.elapsedTime % 3600);
    const yule = U.uHomeYule?.value; yule?.set(duskOf(cinemaEnvironment.sunDir[1]), up ? 1.01 : curveAt(LATE, hour), (0.35 + 0.65 * lit) * againstMoon(runtime.sky?.light), clock.elapsedTime % 3600); // FINISH_XMAS: each home by its own hour
    U.uHallOpen.value = curveAt(OPEN, hour); homes.fair = U.uHomeFestive.value > 0 && hour > 14 && hour < 23;
    const [, , , lights, lamps, , , , wraps, smoke, garlands] = homes.levels, dark = U.uHomeNight.value.x > 0.02; U.uHomeFestive.value = holy ? 2 : festive(when) ? 1 : 0;
    for (const l of [lights, wraps, garlands]) { const on = (yule && l !== garlands ? yule.x > 0 : dark) && U.uHomeFestive.value > 0; l.mesh.visible = on && l.all > 0; l.mesh.userData.warmForLaunch = on; } // over a city none hangs, but the next jump may go to a suburb: their programs are asked for by then
    if (wraps.mesh.visible) wraps.high(camera.position.y - (flight.groundElev ?? 0));
    lights.near.visible = lights.mesh.visible; lamps.mesh.visible = dark && lamps.all > 0;
    const wx = runtime.weather?.wx, known = (v, usual) => (Number.isFinite(v) ? v : usual), cold = MathUtils.clamp((13 - known(wx?.tempC, runtime.season?.tempC ?? 8)) / 10, 0, 1), low = 0.38; // between houses and trees the wind is a third of what it is above
    smoke.own.uSmoke.value.set(known(wx?.windX, 3) * low, known(wx?.windZ, 1.5) * low, clock.elapsedTime % 3600, cold * curveAt(FIRES, hour)); smoke.mesh.visible = smoke.all > 0 && smoke.own.uSmoke.value.w > 0.01; smoke.own.uBreath.value = breath(known(wx?.tempC, 2), known(wx?.report?.humidityPct, 72), Math.hypot(smoke.own.uSmoke.value.x, smoke.own.uSmoke.value.y));
    smoke.own.uGlow.value.copy(lamps.tint).multiplyScalar(0.10 * lit);
    CITY_UNIFORMS.uCitySnow.value = runtime.season?.snow ?? 0; // the roofs CITY draws lie under the same snow
    if (homes.tinted !== engine.version) { homes.tinted = engine.version; YARD_UNIFORMS.uYardMean.value.w = runtime.season?.leaf ?? 1; dressCrowns(homes.far, runtime, flight.latDeg ?? 0, (flight.pos.x / (Math.PI * 6378137)) * 180); U.uThingCold.value = coldNow(flight.latDeg ?? 0) ? 1 : 0; lamps.tint.fromArray(nightPalette(flight.latDeg ?? 0, (flight.pos.x / (Math.PI * 6378137)) * 180).lamp); }
    const ms = homes.spent + performance.now() - t0, stats = engine.stats; Object.assign(stats, { ms, hitMs: engine.hitMs, looks: engine.looks, asks: engine.asks }); engine.hitMs = engine.looks = engine.asks = 0; stats.frameMs += (ms - stats.frameMs) * 0.03; stats.worstMs = runtime.worldLoading ? 0 : Math.max(stats.worstMs, ms); // all of HOMES on the main thread, and its worst frame since the curtain
  }, -0.82);
  return <group ref={group} />;
}
const SPAN = (2 * Math.PI * 6378137) / 2 ** 14;
