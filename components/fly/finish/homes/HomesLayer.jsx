'use client';
/* eslint-disable react-hooks/immutability -- runtime and the shared uniforms are the scene's imperative bus. */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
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
import { FarHomes } from '@/lib/fly/finish/homes/far-homes';
import { HomesEngine, REACH } from '@/lib/fly/finish/homes/homes-engine';
import { createHomeMaterials, createHomeUniforms } from '@/lib/fly/finish/homes/house-material';
import { buildHouse } from '@/lib/fly/finish/homes/house-model';
import { createLampPoints } from '@/lib/fly/finish/homes/lamp-points';
import { buildLights, createLightsMaterial } from '@/lib/fly/finish/homes/lights';
import { HomesMask } from '@/lib/fly/finish/homes/mask';
import { BOXES, FEW, buildThing } from '@/lib/fly/finish/homes/props-model';
import { THING_WORDS } from '@/lib/fly/finish/homes/props';
import { THINGS } from '@/lib/fly/finish/homes/props-shader';
import { createSmoke } from '@/lib/fly/finish/homes/smoke';
import { createGarlands } from '@/lib/fly/finish/homes/garlands';
import { createWraps } from '@/lib/fly/finish/homes/wraps';
import { fetchAgain } from '@/lib/fly/finish/fetch-again';
import { useFlyStore } from '@/stores/fly-store';

/** Share of lit rooms by solar hour: at supper most, past midnight few. */
const EVENING = [[0, 0.16], [2, 0.05], [5, 0.05], [6.5, 0.28], [8, 0.14], [16, 0.16], [17, 0.34], [18.5, 0.5], [20.5, 0.56], [22.5, 0.4], [24, 0.16]];
/** Share of shops and offices with their light on. */
const OPEN = [[0, 0.22], [1, 0.12], [5, 0.16], [7, 0.7], [9, 1], [19.5, 1], [21, 0.8], [22.5, 0.42], [24, 0.22]];
/** Share of the fires that burn, on a day of frost. */
const FIRES = [[0, 0.4], [2, 0.18], [5, 0.2], [7.5, 0.6], [11, 0.5], [15, 0.45], [17.5, 0.85], [20, 1], [22.5, 0.75], [24, 0.4]];
const BANDS = [[0, REACH.near], [REACH.near, REACH.middle], [REACH.middle, REACH.rise[1]]];

/** The weeks people hang up lights. */
const festive = (ms) => { const d = new Date(ms); return d.getUTCMonth() === 11 || (d.getUTCMonth() === 0 && d.getUTCDate() < 7); };
/** From noon on 24 December to noon on the 26th by the place's own sun: strings of light burn through the night as in all these weeks, and behind two windows in five somebody is still up. */
const holyNight = (ms, lon) => { const h = (ms + lon * 240000 - Date.UTC(new Date(ms).getUTCFullYear(), 11, 24, 12)) / 3600000; return h > 0 && h < 48; };
const AWAKE = 0.42;
/** Under a high full moon the land is bright: lamps, windows and strings of light burn stronger by as much, or they would drown in it. */
const againstMoon = (light) => 1 + 2.2 * (light ? (0.21 * light.moon[0] + 0.72 * light.moon[1] + 0.07 * light.moon[2]) * Math.max(0, light.moonDir[1]) : 0);

/** Pools are under a sheet: autumn to spring beyond the 34th parallel. */
const coldNow = (lat) => { const m = new Date(window.__flySunOverride ?? Date.now()).getUTCMonth(); return Math.abs(lat) > 34 && (lat > 0 ? m > 8 || m < 4 : m > 3 && m < 10); };

/** One level of the house, or its lights (i = 3): a mesh and the list of homes it draws. The middle level's list serves what of the lights is seen close by, too. */
function makeLevel(uniforms, i, middle = null) {
  const g = new InstancedBufferGeometry(), lights = i === 3, src = lights ? buildLights(false) : buildHouse(i), band = { value: new Vector4(...(lights ? [0, REACH.rise[1]] : BANDS[i]), ...REACH.rise) };
  const { color, depth } = lights ? { color: createLightsMaterial(uniforms, band) } : createHomeMaterials(uniforms, band);
  for (const [name, a] of Object.entries(src.attributes)) g.setAttribute(name, a);
  g.setIndex(src.index); g.instanceCount = 0;
  const mesh = new Mesh(g, color), level = { mesh, all: 0, shade: 0, guests: [] };
  Object.assign(mesh, { name: lights ? 'homes-lights' : `homes-${i}`, frustumCulled: false, receiveShadow: !lights, visible: false, raycast() {} });
  level.room = (n) => { // the list's array, with space for n
    const a = g.attributes.aHome;
    if (!a || a.count < n) { g.dispose(); level.shadow?.geometry.dispose(); g.setAttribute('aHome', new InstancedBufferAttribute(new Float32Array(Math.ceil(n * 1.3) + 64), 1).setUsage(DynamicDrawUsage)); }
    level.shadow?.geometry.setAttribute('aHome', g.attributes.aHome);
    for (const q of level.guests) if (q.attributes.aHome !== g.attributes.aHome) { q.dispose(); q.setAttribute('aHome', g.attributes.aHome); }
    return g.attributes.aHome.array;
  };
  if (i === 1) { // a box with its roof throws the same shadow: the far level casts for near and middle, nearest first, and is never seen itself
    const box = new InstancedBufferGeometry(), far = buildHouse(2); for (const [name, a] of Object.entries(far.attributes)) box.setAttribute(name, a);
    box.setIndex(far.index); box.instanceCount = 0; const shadow = level.shadow = new Mesh(box, color);
    Object.assign(shadow, { name: 'homes-shadow', frustumCulled: false, castShadow: true, customDepthMaterial: depth, visible: false, raycast() {}, onBeforeShadow() { box.instanceCount = level.shade; }, onAfterShadow() { box.instanceCount = 0; } }); shadow.userData.paceRange = true;
  }
  if (lights) {
    const near = new InstancedBufferGeometry(), src_ = buildLights(true); for (const [name, a] of Object.entries(src_.attributes)) near.setAttribute(name, a); near.setIndex(src_.index); near.instanceCount = 0;
    middle.guests.push(near); level.near = Object.assign(new Mesh(near, color), { name: 'homes-lights-near', frustumCulled: false, visible: false, raycast() {} });
  }
  level.write = (n, shade = 0) => { const a = g.attributes.aHome; for (const q of level.guests) q.instanceCount = n; level.all = g.instanceCount = n; level.shade = shade; if (!lights) mesh.visible = n > 0; if (level.shadow) level.shadow.visible = shade > 0; a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; };
  level.dispose = () => { g.dispose(); level.shadow?.geometry.dispose(); level.near?.geometry.dispose(); color.dispose(); depth?.dispose(); };
  return level;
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
function makeFestive(name, { geometry, material, write, dispose = () => { geometry.dispose(); material.dispose(); } }) {
  const mesh = Object.assign(new Mesh(geometry, material), { name, frustumCulled: false, visible: false, raycast() {} });
  return { mesh, write, dispose, get all() { return geometry.instanceCount; } };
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

/** The homes of suburbs and villages where the map has none (lib/fly/finish/homes/). */
export function HomesLayer({ runtime, flight }) {
  const gl = useThree((s) => s.gl), group = useRef(null), homes = useMemo(() => ({ engine: null, uniforms: createHomeUniforms(), levels: [], vel: [0, 0], last: null, ground: null }), []);
  useEffect(() => {
    const parent = group.current, engine = (homes.engine = new HomesEngine()), far = (homes.far = engine.far = new FarHomes(REACH.rise));
    parent.add(far.mesh, far.sun);
    homes.uniforms.uHomeRows.value = engine.rows; homes.mask = new HomesMask(engine.rows);
    const sheets = [loadSheet('letters', homes.uniforms.uLetters, { colorSpace: NoColorSpace, format: RedFormat }), loadSheet('figures', homes.uniforms.uFigures, { colorSpace: SRGBColorSpace, format: RGBAFormat })];
    const restored = () => { engine.reset(); far.reset(); homes.mask?.reset(); };
    gl.domElement.addEventListener('webglcontextrestored', restored);
    // The ground at the house's own place. groundMaps.range() knows whole terrain tiles only: below a cliff their highest point made a wall of air 380 m tall of every cabin.
    const heightAt = (x, z) => runtime.engine?.getElevationAt(MathUtils.RAD2DEG * (x / 6378137), MathUtils.RAD2DEG * Math.atan(Math.sinh(-z / 6378137))) ?? null;
    const off = registerBuildingLayer(runtime, (columns, x, z, radius, bottom) => engine.collect(columns, x, z, radius, bottom, heightAt));
    runtime.homes = { get ready() { return engine.settled; }, stats: engine.stats, get tiles() { return engine.tiles; }, get lamps() { return homes.levels[4]; } }; // lamps: LIGHT mirrors them in wet streets
    const arrived = runtime.arrivals?.expect('homes', () => engine.arrived(flight.pos.x, flight.pos.z, flight.heading, mercatorScale(flight.latDeg ?? 0)), { waitMs: 16000 }); // nine to ten seconds on a full PC
    return () => { off?.(); arrived?.(); gl.domElement.removeEventListener('webglcontextrestored', restored); for (const l of homes.levels) { parent?.remove(l.mesh); if (l.shadow) parent?.remove(l.shadow); if (l.near) parent?.remove(l.near); l.dispose(); } homes.levels = []; homes.ground = null; parent?.remove(far.mesh, far.sun); far.dispose(); homes.far = null; if (runtime.satSkyline?.homes === far) runtime.satSkyline.homes = null; engine.dispose(); homes.engine = null; homes.mask.dispose(); homes.mask = null; for (const t of sheets) t.dispose(); delete runtime.homes; };
  }, [flight, gl, homes, runtime]);

  // Streaming, with the other ground layers.
  useFrame(({ clock, camera }, dt) => {
    const t0 = performance.now(), { engine, vel } = homes, to = camera.matrixWorld.elements, p = flight.pos, k = mercatorScale(flight.latDeg ?? 0), last = homes.last;
    if (!engine) return;
    if (last && dt > 1e-4) { const vx = (p.x - last[0]) / dt, vz = (p.z - last[1]) / dt, jump = Math.hypot(vx, vz) > 4000 * k, a = Math.min(1, dt / 0.4); vel[0] = jump ? 0 : vel[0] + (vx - vel[0]) * a; vel[1] = jump ? 0 : vel[1] + (vz - vel[1]) * a; }
    homes.last = [p.x, p.z];
    engine.update({ x: p.x, z: p.z, vx: vel[0], vz: vel[1], heading: flight.heading, look: Math.atan2(-to[8], to[10]), k, agl: p.y - (flight.groundElev ?? 0), now: clock.elapsedTime, dt, curtain: !!runtime.worldLoading, photo: homes.photo ??= runtime.engine?.imagerySource?.getUrl?.(0, 0, 1)?.replace(/\/tile\/\d+\/\d+\/\d+/, '/tile/{z}/{y}/{x}') });
    if (runtime.land?.canvas && engine.canvas !== runtime.land.canvas) engine.paintInto(runtime.land.canvas);
    if (runtime.satSkyline) runtime.satSkyline.homes = homes.far; // CITY's far worker reads every tile and finds the homes in it
    if (window.__flyStats) window.__flyStats.homes = engine.stats;
    homes.spent = performance.now() - t0;
  }, -45);

  // After every camera rig and NATURE's height maps, before the shadow maps.
  useFrame(({ camera, clock }, dt) => {
    const t0 = performance.now(), { engine, uniforms: U, levels } = homes, anchor = runtime.origin?.anchor, ground = runtime.groundMaps;
    if (!engine || !anchor || !ground?.ready || !group.current) return;
    if (homes.ground !== ground) { // the materials share the height maps' uniforms
      homes.ground = ground; Object.assign(U, ground.uniforms); homes.far.dress(U);
      for (const l of levels) { group.current.remove(l.mesh); if (l.shadow) group.current.remove(l.shadow); if (l.near) group.current.remove(l.near); l.dispose(); }
      homes.levels = [0, 1, 2].map((i) => makeLevel(U, i)); homes.levels.push(makeLevel(U, 3, homes.levels[1])); homes.levels.push(makeLamps(U), makeThings(U, 0), makeThings(U, 1), makeHalls(U, engine.halls.geometry), makeFestive('homes-wraps', createWraps(U)), makeSmoke(U), makeFestive('homes-garlands', createGarlands(U))); for (const l of homes.levels) { group.current.add(l.mesh); if (l.shadow) group.current.add(l.shadow); if (l.near) group.current.add(l.near); }
      engine.version++;
    }
    const k = mercatorScale(flight.latDeg ?? 0);
    engine.upload(gl, runtime.worldLoading);
    engine.lists(camera.position.x + anchor.x, camera.position.z + anchor.z, k, { near: homes.levels[0], middle: homes.levels[1], far: homes.levels[2], lights: homes.levels[3], lamps: homes.levels[4], wraps: homes.levels[8], smoke: homes.levels[9], garlands: homes.levels[10] });
    homes.far.update(gl, camera, anchor, k, { dt, curtain: !!runtime.worldLoading, near: (t) => (t.dense ? cityNear(runtime, t) : engine.shown(`${t.tx}/${t.ty}`)), ground: flight.groundElev ?? 0 }); engine.stats.far = homes.far.stats; coverHalls(engine, flight.pos.x, flight.pos.z, anchor, SPAN, 16384);
    engine.things(camera.position.x + anchor.x, camera.position.z + anchor.z, k, homes.levels.slice(5, 7)); homes.levels[7].mesh.visible = engine.halls.n > 0;
    const far = homes.levels[2];
    if (far.all) homes.mask.update(gl, engine, far.mesh.geometry.attributes.aHome, far.all, flight.pos.x, flight.pos.z, k, anchor);
    engine.lend(flight.pos.x, flight.pos.z, k, { forest: runtime.forest, park: runtime.landPark, fair: homes.fair });
    group.current.position.set(anchor.x, 0, anchor.z); // rows are relative to the floating origin: this cancels the parent's shift
    U.uHomeEye.value.copy(camera.position); U.uHomeK.value = k;
    engine.slots.forEach((t, i) => { const v = U.uHomeTile.value[i]; if (t) v.set((t.tx - 8192) * SPAN - anchor.x, (t.ty - 8192) * SPAN - anchor.z, SPAN, t.birth); else v.w = 0; });
    const hour = solarHour(runtime.sun, runtime.geo?.y ?? flight.latDeg ?? 40), when = window.__flySunOverride ?? Date.now(), holy = holyNight(when, (flight.pos.x / (Math.PI * 6378137)) * 180), lit = lampsLit(cinemaEnvironment); // lamps, windows, strings and candles come on together, with the streets
    U.uHomeNight.value.set(lit * againstMoon(runtime.sky?.light), Math.max(curveAt(EVENING, hour), holy ? AWAKE : 0), SKY_UNIFORMS.uSkyWet.value, clock.elapsedTime % 3600);
    U.uHallOpen.value = curveAt(OPEN, hour); homes.fair = U.uHomeFestive.value > 0 && hour > 14 && hour < 23;
    const [, , , lights, lamps, , , , wraps, smoke, garlands] = homes.levels, dark = U.uHomeNight.value.x > 0.02; U.uHomeFestive.value = holy ? 2 : festive(when) ? 1 : 0;
    for (const l of [lights, wraps, garlands]) { l.mesh.visible = dark && l.all > 0 && U.uHomeFestive.value > 0; l.mesh.userData.warmForLaunch = dark && U.uHomeFestive.value > 0; } // over a city none hangs, but the next jump may go to a suburb: their programs are asked for by then
    lights.near.visible = lights.mesh.visible; lamps.mesh.visible = dark && lamps.all > 0;
    const wx = runtime.weather?.wx, known = (v, usual) => (Number.isFinite(v) ? v : usual), cold = MathUtils.clamp((13 - known(wx?.tempC, runtime.season?.tempC ?? 8)) / 10, 0, 1), low = 0.38; // between houses and trees the wind is a third of what it is above
    smoke.own.uSmoke.value.set(known(wx?.windX, 3) * low, known(wx?.windZ, 1.5) * low, clock.elapsedTime % 3600, cold * curveAt(FIRES, hour)); smoke.mesh.visible = smoke.all > 0 && smoke.own.uSmoke.value.w > 0.01;
    smoke.own.uGlow.value.copy(lamps.tint).multiplyScalar(0.10 * lit);
    CITY_UNIFORMS.uCitySnow.value = runtime.season?.snow ?? 0; // the roofs CITY draws lie under the same snow
    if (homes.tinted !== engine.version) { homes.tinted = engine.version; U.uThingCold.value = coldNow(flight.latDeg ?? 0) ? 1 : 0; lamps.tint.fromArray(nightPalette(flight.latDeg ?? 0, (flight.pos.x / (Math.PI * 6378137)) * 180).lamp); }
    const ms = homes.spent + performance.now() - t0, stats = engine.stats; Object.assign(stats, { ms, hitMs: engine.hitMs, looks: engine.looks, asks: engine.asks }); engine.hitMs = engine.looks = engine.asks = 0; stats.frameMs += (ms - stats.frameMs) * 0.03; stats.worstMs = runtime.worldLoading ? 0 : Math.max(stats.worstMs, ms); // all of HOMES on the main thread, and its worst frame since the curtain
  }, -0.82);
  return <group ref={group} />;
}
const SPAN = (2 * Math.PI * 6378137) / 2 ** 14;
