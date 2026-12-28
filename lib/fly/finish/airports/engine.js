import { Box3, BufferAttribute, BufferGeometry, Group, Matrix4, Vector2, Vector3 } from 'three';
import { collectPlaced, placedBuilding, registerBuildingLayer } from '../../building-contact.js';
import { airportById, airportFrame, findAirportSurface, OPERATIONS_AIRPORTS, registerAirport } from '../../operations-airports.js';
import { loungeVariant } from '../../ops-flags.js';
import { loadRunwayRegion, runwayIndex } from '../../runway-catalog.js';
import { shareBendUniforms } from '../../toy-world/world-bend.js';
import { budgetK } from '../../harness-budget.js';
import { picture, toNative } from '../image/api.js';
import { frameData } from '../image/frame-block.js';
import { WET_STREETS_ON } from '../light/gate.js';
import { openTexturePack } from '../texture-pack.js';
import { Apron } from './apron.js';
import { BACK } from './balcony.js';
import { fromHalf } from './half.js';
import { actorMesh, airframe, farFleet, finer, fleetShared, fromWorker, NEAR, nearFleet, parkedShown } from './fleet.js';
import { buildingsMesh } from './buildings-shader.js';
import { gradeAt } from './grade.js';
import { runwayAt } from './layout.js';
import { LAP } from './life.js';
import { kitOf, lifeMesh } from './life-shader.js';
import { Plays } from './plays.js';
import { LAMPS_EACH, writeRideLamps } from './ride-lamps.js';
import { nearTexture } from './near.js';
import { createKit, edgeTexture, fieldUniforms, floodOf, groundTexture, lampMeshes, lifeLampMeshes, marksMesh, pavedTagMesh, rideLampMeshes, sheetMesh, toneTexture, traceOf } from './meshes.js';
import { advance, firstDraws, geometryStep, textureStep } from './slices.js';
import { gradeTile, tilesUnder } from './terrain.js';
import { later } from '../pace/later.js';

/**
 * Keeps the airports round the player: asks the worker for them, nearest first, uploads a piece a frame, puts the
 * terrain on their height and answers what lies under a wheel. runtime.airfields is what other areas read.
 */
const FINE = 140, WAGONS = 1400, APRON = 1500, SOON = 9000, LOW = 300, NEAR_M = 27000, SMALL_M = 15000, FREE_M = 34000, MOST = 6, LAMPS_BY_DAY_M = 9000, R = 6378137, RAD = Math.PI / 180;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createAirports({ gl, runtime, engine, parent }) {
  const fields = new Map(), graded = [], air = { uDark: { value: 0 }, uMist: { value: 0 }, uShut: { value: 1 }, uTime: { value: 0 }, uRain: { value: 0 }, uStep: { value: 0.22 }, uSize: { value: new Vector2(2560, 1440) } };
  shareBendUniforms(air);
  const kit = createKit();
  let shared = null, wagons = null, near = null; // the models of all vehicles, from the worker; the detailed kit for what stands near the eye
  const hulls = new Map(); // type of aircraft -> its triangles from the worker, null while they are on their way
  const trips = new Map(); let asks = 0, spent = 0, worst = 0; // ways asked of the worker; what update() takes, in the middle and at its worst
  let index = null, worker = null, busy = null, asked = -1e9, gone = false, around = null, held = null; // around: the airports chosen last, and from where; held: one wanted from afar
  const askIndex = () => runwayIndex().then((i) => { index = i; }, () => { if (!gone) setTimeout(() => !gone && askIndex(), 10000); }); // one broken request left the whole visit without airports, and each curtain waited for them
  askIndex();
  openTexturePack('/finish/airports/ground/pack.json', gl).then((p) => { kit.uKit.value = p.maps.ground; return p.request(); }).catch((e) => console.warn('[airports]', e));

  // ---- which airports ------------------------------------------------------------
  const choose = (x, z, now) => {
    if (!index || now - asked < 1) return;
    asked = now;
    const lat = (2 * Math.atan(Math.exp(-z / R)) - Math.PI / 2) / RAD, lon = x / R / RAD, east = 111320 * Math.cos(lat * RAD), near = new Map();
    const see = (ident, la, lo, length, row) => { if (Math.abs(la - lat) > 0.4) return; const d = Math.hypot((la - lat) * 111320, (lo - lon) * east) - length / 2; if (d > (length > 1400 ? NEAR_M : SMALL_M)) return; const e = near.get(ident) ?? { ident, d: Infinity, length: 0, rows: [] }; e.d = Math.min(e.d, d); e.length = Math.max(e.length, length); e.rows.push(row); near.set(ident, e); };
    for (const r of index) see(r.ident, r.lat, r.lon, r.length ?? 800, r);
    for (const a of OPERATIONS_AIRPORTS) if (a.authored !== false) see(a.id, (a.a.lat + a.b.lat) / 2, (a.a.lon + a.b.lon) / 2, 3000, a);
    const wanted = [...near.values()].sort((a, b) => a.d - Math.min(6000, a.length * 1.5) - (b.d - Math.min(6000, b.length * 1.5))).slice(0, MOST);
    if (held && now < held.until && !wanted.some((w) => w.ident === held.ident)) {
      held.rows ??= [...index.filter((r) => r.ident === held.ident), ...OPERATIONS_AIRPORTS.filter((a) => a.authored !== false && a.id === held.ident)];
      if (held.rows.length) wanted.unshift({ ident: held.ident, d: Infinity, length: 3000, rows: held.rows });
    }
    around = { x, z, wanted };
    for (const f of fields.values()) { f.wanted = wanted.some((w) => w.ident === f.ident); if (!f.wanted && f.state !== 'building' && f.far > FREE_M) drop(f); if (f.data) for (const r of f.data.rows) if (!airportById(r.id)) registerAirport(r); }
    const next = !busy && wanted.find((w) => !fields.has(w.ident) || (fields.get(w.ident).state === 'error' && now - fields.get(w.ident).at > 20));
    if (next) ask(next, now);
  };
  const ask = async (w, now) => {
    const f = { ident: w.ident, state: 'building', at: now, far: w.d, wanted: true, steps: [] };
    fields.set(w.ident, f);
    busy = f;
    try {
      let rows = w.rows.filter((r) => r.a);
      if (!rows.length) { const ids = new Set(w.rows.map((r) => r.id)); rows = (await Promise.all([...new Set(w.rows.map((r) => r.region))].map(loadRunwayRegion))).flat().filter((r) => ids.has(r.id)); }
      if (!rows.length) throw new Error('no runway');
      if (gone) return;
      worker ??= Object.assign(new Worker(new URL('./field.worker.js', import.meta.url), { type: 'module' }), { onmessage: ({ data }) => { if (data.kit) wagons = kitOf(data.kit); else if (data.trip !== undefined) { trips.get(data.trip)?.(data.way); trips.delete(data.trip); } else if (data.near) { const texture = nearTexture(data.near); near = { kit: data.near, texture, step: textureStep(gl, texture) }; } else if (data.hull !== undefined) hulls.set(data.hull, data.baked ? fromWorker(data.baked) : null); else landed(data); }, onerror: (e) => { if (busy) landed({ id: busy.ident, error: e.message || 'worker' }); } });
      if (wagons === null) { wagons = false; worker.postMessage({ kit: true }); }
      worker.postMessage({ id: w.ident, rows: JSON.parse(JSON.stringify(rows)) });
    } catch (e) { landed({ id: w.ident, error: String(e?.message ?? e) }); }
  };
  const landed = ({ id, field, error }) => {
    const f = fields.get(id);
    if (busy?.ident === id) busy = null;
    if (!f || gone) return;
    if (!field) { f.state = 'error'; f.error = error; return; }
    f.data = field; f.state = 'loading'; f.steps = steps(f);
  };

  // ---- from arrays to the card, a piece a frame ------------------------------------
  const covered = () => !!runtime.worldLoading, together = () => (covered() ? 6 : 1); // behind the curtain nobody sees a long picture, and everybody waits for the field
  const sent = (mesh) => { let step = null; return () => (mesh() ? (step ??= geometryStep(gl, mesh().geometry))() : undefined); };
  const steps = (f) => {
    const d = f.data, group = new Group(), u = (f.uniforms = fieldUniforms(d, kit));
    group.name = `airport-${f.ident}`; group.position.set(d.x0, 0, d.z0); group.scale.set(d.k, 1, d.k); group.visible = false;
    f.group = group; f.flood = { value: new Vector3() };
    const maps = [['uEdge', edgeTexture], ['uTone', toneTexture], ['uGround', groundTexture]].map(([k, make]) => textureStep(gl, (u[k].value = make(d))));
    return [
      ...maps,
      () => { f.sheet = add(f, sheetMesh(d, u), 21); },
      () => { f.marks = add(f, marksMesh(d, u, f.sheet.geometry.boundingSphere), 20); },
      () => {
        f.release = []; f.lit = lampsOf(f, lampMeshes(d, air, u, f.sheet.geometry.boundingSphere), 'lamps'); [f.lamps] = f.lit;
        f.tag = add(f, pavedTagMesh(f.sheet, u, air), 18); f.tag.visible = false;
      },
      () => { if (d.built.index.length) f.built = add(f, buildingsMesh(d.built, u), 0); if (f.built) f.built.receiveShadow = true; },
      solids(f),
      sent(() => f.built),
      () => { if (d.parked) { f.parked = add(f, farFleet(d.parked, f.flood), 0); f.parked.receiveShadow = true; f.parked.userData.flySunLimit = 1.1; } },
      sent(() => f.parked),
      () => { // the terrain of the tiles already here, a few a frame
        f.tiles ??= (graded.push(gradeOf(f)), tilesUnder(engine, gradeOf(f)));
        if (f.tiles.length) gradeTile(f.tiles.pop(), engine, graded);
        return f.tiles.length ? 'more' : undefined;
      },
      () => { parent.add(group); group.visible = true; f.state = 'ready'; f.come = 0; delete f.tiles; },
    ];
  };
  /** What the eye will need at the stands (full airframes, vehicles, the detailed kit), made on the way there and kept hidden until it is due. */
  const soon = (f) => {
    const d = f.data, types = [...new Set(d.fleet.map((p) => p.family))];
    f.hulls = []; shared ??= fleetShared();
    return [
      () => { if (near === null) { near = false; worker.postMessage({ near: true }); } return !near ? 'wait' : near.step?.() || void (near.step = null); },
      () => { f.apron = new Apron(d, near.kit, near.texture, f.uniforms); f.group.add(f.apron.group); },
      firstDraws(gl, () => [f.apron.near.solid, f.apron.near.glass], together),
      () => { if (d.life.still.length + d.life.movers.length === 0) return undefined; if (!wagons) return 'wait'; goods(f); return undefined; },
      firstDraws(gl, () => (f.life ? [f.life.mesh] : []), together),
      () => { // a type a frame, as they come
        for (const t of types) if (!hulls.get(t)) { const a = airframe(t); if (a) hulls.set(t, a); else if (a === undefined && !hulls.has(t)) { hulls.set(t, null); worker.postMessage({ hull: t }); } }
        const come = types.findIndex((t) => hulls.get(t));
        if (come >= 0) { const [t] = types.splice(come, 1), h = nearFleet(d.fleet, t, hulls.get(t), shared, f.uniforms); h.name = `${f.group.name}-type`; h.userData.family = t; h.visible = false; f.group.add(h); f.hulls.push(h); }
        return types.length ? (come >= 0 ? 'part' : 'wait') : undefined;
      },
      firstDraws(gl, () => f.hulls, together),
      () => { f.full = true; },
    ];
  };
  /** The detailed kit round the eye: asked for when an airport comes near, handed to the one the eye is at. */
  const stand = (f, x, y, z, now) => {
    const lands = f.full && f.data.bridges.length ? incoming(f) : null, on = !!lands || (!!f.full && f.far < (f.apron.group.visible ? APRON * 1.3 : APRON));
    if (on || runtime.airfields.moving === f.actors) runtime.airfields.moving = on ? f.actors : null; // LIGHT: they have a shadow map of their own
    if (!on) { if (f.plays) quit(f); if (f.full) f.apron.group.visible = false; return 0; }
    f.apron.group.visible = true;
    if (!f.plays && f.data.bridges.length) begin(f);
    if (lands) f.plays?.greet(...lands).catch((e) => console.warn('[airports]', e));
    f.plays?.update({ x, z, now, wind: [runtime.sky?.windX ?? 3, runtime.sky?.windZ ?? 0], quiet: quiet(f), clear: (k) => clear(f, k) });
    const riding = f.rides ? lampsShown(f.rides, writeRideLamps(f.rides[0], f.plays.lamps) > 0, f.far) : 0;
    if (f.apron?.update(x, y, z, now)) f.looked = -1;
    return f.apron ? 2 + riding + (f.actors ? [...f.actors.values()].filter((h) => h?.visible).length : 0) : 0;
  };
  /** Aircraft that come and go at the stands round the eye (plays.js). */
  const begin = (f) => {
    const d = f.data, acts = (f.actors = new Map()), actors = (family) => {
      if (acts.get(family)) return acts.get(family);
      let a = airframe(family, 'hero'); if (a === undefined) { a = hulls.get(family); if (!a && !hulls.has(family)) { hulls.set(family, null); worker.postMessage({ hull: family }); } }
      if (!a || f.made === air.uTime.value) return null; // one a frame
      f.made = air.uTime.value; const h = actorMesh(family, a, shared, f.uniforms, 4); h.name = `${f.group.name}-type-moves`; acts.set(family, h); f.group.add(h); return h;
    };
    actors.each = (go) => { for (const h of acts.values()) go(h); };
    f.plays = new Plays({ d, apron: f.apron, actors, ask: (stand, runway, end) => new Promise((done) => { trips.set(++asks, done); worker.postMessage({ id: f.ident, trip: { no: asks, stand, runway, end } }); }), still: (p, on) => { const h = f.hulls.find((q) => q.userData.family === p.family); if (h) parkedShown(h, d.fleet, p, on); }, shade: (p, k) => traceOf(f.marks, f.lamps, p, k), families: (cls) => [...new Set(d.fleet.filter((p) => d.stands[p.stand].cls === cls).map((p) => p.family))] });
    f.rides = lampsOf(f, rideLampMeshes(air, f.uniforms, LAMPS_EACH * 8), 'ride-lamps');
  };
  const quit = (f) => { f.plays?.dispose(); f.plays = null; for (const h of f.actors?.values() ?? []) { h.removeFromParent(); h.geometry.dispose(); h.material.dispose(); h.customDepthMaterial?.dispose(); } f.actors = null; for (const m of f.rides ?? []) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } f.rides = null; };
  /** Nobody but scenery on the runways or near them: neither the player nor live traffic. */
  const quiet = (f) => {
    const d = f.data, low = d.runways[0].ya + 700, close = (px, py, pz) => py < low && Math.hypot((px - d.x0) / d.k, (pz - d.z0) / d.k) < 9000, p = runtime.flight;
    if (p && !runtime.airportWatch?.active && close(p.pos.x, p.pos.y, p.pos.z)) return false;
    for (const t of runtime.traffic?.items ?? []) if (close(t.rx, t.ry, t.rz)) return false;
    return true;
  };
  /** The player over a runway's frame: m before its end he comes in over, m beside it, m over it. end: as in trips.js. */
  const seenFrom = (d, r, end, p) => { const [s, c] = runwayAt(r, (p.pos.x - d.x0) / d.k, (p.pos.z - d.z0) / d.k); return [end ? s - r.len : -s, c, p.pos.y - r.ya]; };
  /** The runway he is about to land on: [number, end], or null. */
  const incoming = (f) => {
    const d = f.data, p = runtime.flight; if (!p || runtime.airportWatch?.active || f.far > 6500) return null;
    for (const [k, r] of d.runways.entries()) if (r.len > 1500) for (const end of [0, 1]) { const w = end ? -1 : 1, [before, side, high] = seenFrom(d, r, end, p); if (before > 150 && before < 7000 && Math.abs(side) < 60 + before * 0.06 && high > 5 && high < before * 0.14 + 150 && (Math.sin(p.heading) * r.ux - Math.cos(p.heading) * r.uz) * w > 0.96) return [k, end]; }
    return null;
  };
  /** He stands off that runway, or is far above and beside it, and nobody else is low near it. */
  const clear = (f, k) => {
    const d = f.data, r = d.runways[k], p = runtime.flight; if (!p) return false;
    const [, side, high] = seenFrom(d, r, 0, p); if (Math.abs(side) < (high < 40 ? 70 : 900)) return false;
    return !(runtime.traffic?.items ?? []).some((t) => t.ry < r.ya + 700 && Math.hypot((t.rx - d.x0) / d.k, (t.rz - d.z0) / d.k) < 9000);
  };
  /** Vehicles and people near the eye, chosen twice a second; the lamps on them by night. */
  const goods = (f) => {
    const l = (f.life = lifeMesh(f.data, wagons, f.uniforms)); l.mesh.name = `${f.group.name}-type-life`; l.mesh.userData.flySunLimit = 0.6; l.mesh.visible = false; f.group.add(l.mesh); f.looked = -1;
    if (f.data.life.lamps.length) f.beacons = lampsOf(f, lifeLampMeshes(f.data, air, l.uniforms, f.sheet.geometry.boundingSphere), 'life-lamps');
  };
  const drive = (f, x, z, now) => {
    if (!f.full || !f.life) return 0;
    const on = f.far < WAGONS;
    if (on && now - f.looked > 0.5) { f.looked = now; f.life.near(x, z, wagons.uReach.value.x, f.apron?.taken); }
    f.life.mesh.visible = on;
    return +on + (f.beacons ? lampsShown(f.beacons, on && air.uDark.value > 0.1, f.far) : 0);
  };
  /** Halls, bridges and masts as things one can fly into: the drawn triangles, a box round each. Forty at a time. */
  const solids = (f) => {
    const d = f.data, at = new Matrix4().makeScale(d.k, 1, d.k).setPosition(d.x0, 0, d.z0), position = new BufferAttribute(d.built.position, 3), out = [], one = ({ from, count, box }) => {
      const g = new BufferGeometry();
      g.setAttribute('position', position); g.setIndex(new BufferAttribute(d.built.index.subarray(from, from + count), 1));
      g.boundingBox = new Box3(new Vector3(...box.slice(0, 3)), new Vector3(...box.slice(3)));
      return placedBuilding(g, at, 0, 0);
    };
    return () => { for (const s of d.built.solids.slice(out.length, out.length + 40)) out.push(one(s)); if (out.length < d.built.solids.length) return 'more'; f.solids = out; return undefined; };
  };
  const leave = registerBuildingLayer(runtime, (columns, x, z, radius, bottom) => { for (const f of fields.values()) if (f.solids && f.state === 'ready') collectPlaced(columns, f.solids, x, z, radius, bottom); });
  /** The three drawings of a set of lamps (meshes.js): the points and their image in the wet after the picture is rebuilt, their light on the ground in the world, over paving and paint: the largest order is drawn first. */
  const lampsOf = (f, set, name) => set.map((m, i) => { add(f, m, i === 1 ? 19 : 0); m.name = `${f.group.name}-${name}${i || ''}`; m.visible = false; if (i !== 1) f.release.push(toNative(m)); return m; });
  const mirrored = () => WET_STREETS_ON && frameData.wet[1] > 0.02;
  const lampsShown = ([points, pools, mirrors], on, far) => { points.visible = on; pools.visible = on && far < 1500 && air.uDark.value > 0.1; mirrors.visible = on && far < 2600 && air.uDark.value > 0.05 && mirrored(); return +on + pools.visible + mirrors.visible; };
  const add = (f, mesh, order) => { mesh.renderOrder = order; mesh.receiveShadow = order > 0; mesh.name = `${f.group.name}-${order || 'lamps'}`; f.group.add(mesh); return mesh; };
  const gradeOf = (f) => ({ ident: f.ident, grade: f.data.grade, x0: f.data.x0, z0: f.data.z0, k: f.data.k });
  const onTile = (e) => { if (graded.length) (e.tile?.model ?? e.tile)?.traverse?.((m) => gradeTile(m, engine, graded)); };
  engine.map.addEventListener('tile-loaded', onTile);
  const drop = (f) => {
    fields.delete(f.ident);
    const i = graded.findIndex((g) => g.ident === f.ident);
    if (i >= 0) graded.splice(i, 1);
    for (const r of f.release ?? []) r?.();
    f.life?.dispose(); quit(f); f.apron?.dispose();
    f.group?.removeFromParent();
    f.group?.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); m.customDepthMaterial?.dispose(); } });
    for (const k of ['uEdge', 'uTone', 'uGround']) f.uniforms?.[k].value?.dispose();
  };

  /** Full airframes while a stand is near, the one mesh of all of them otherwise. */
  const park = (f, x, y, z, now) => {
    const full = f.far < NEAR && f.data.fleet.some((p) => Math.hypot(p.x - x, p.z - z) < NEAR);
    f.parked.visible = !full;
    for (const h of f.hulls) h.visible = full;
    if (full && now - (f.judged ?? 0) > 0.5) { // on the ground and in the lounge: a nose without corners
      f.judged = now;
      for (const h of f.hulls) finer(h, f.data.fleet.some((p) => p.family === h.userData.family && Math.hypot(p.x - x, p.z - z, y - f.data.runways[0].ya) < (h.userData.finer ? FINE * 1.3 : FINE)));
    }
    if (shared) { const n = air.uDark.value; shared.uFleetNight.value.set(n * 2.4, n * 1.6, 0.4 + n * 3, 0); }
  };

  // ---- what lies under a point ------------------------------------------------------
  const spot = { h: 0, w: 0 }, find = (x, z) => { for (const g of graded) if (gradeAt(g.grade, (x - g.x0) / g.k, (z - g.z0) / g.k, spot) && spot.w > 0) return g; return null; };
  const provider = (x, z) => (find(x, z) && spot.w > 0.996 ? { elev: spot.h, tileZ: 18 } : null);
  const edgeAt = (d, x, z) => { const e = d.edge, i = Math.round((x - e.x0) / e.step), j = Math.round((z - e.z0) / e.step); return i < 0 || j < 0 || i >= e.nx || j >= e.nz ? 99 : fromHalf(e.data[j * e.nx + i]); };
  const ground = {
    surfaceAt(x, z) {
      const hit = findAirportSurface(x, z), g = find(x, z);
      if (!g) return hit;
      if (hit) return { ...hit, height: spot.h };
      const d = fields.get(g.ident)?.data, airport = d && airportById(d.runways[0].id);
      return airport && edgeAt(d, (x - d.x0) / d.k, (z - d.z0) / d.k) < 0 ? { kind: 'taxiway', airport, height: spot.h, along: 0, cross: 0 } : null;
    },
    placementHeight: (x, z) => (find(x, z) && spot.w > 0.996 ? spot.h : findAirportSurface(x, z)?.height ?? null),
  };
  /** Somebody points at this airport in a list: it is built now and kept for two minutes, wherever the player is. */
  const ahead = (ident) => { if (held?.ident !== ident) asked = -1e9; held = { ident, until: performance.now() / 1000 + 120, rows: held?.ident === ident ? held.rows : null }; };
  /**
   * The lounge's place at an airport as lounge-site.js would give it, once the field is known: on the roof it is best
   * watched from (balcony.js). Null when it does not come, or cancelled() says that nobody wants it any more.
   */
  const lounge = async (airport, cancelled = () => false, waitMs = 30000) => {
    const ident = airport.ident || String(airport.id).split(':')[0], until = performance.now() + waitMs;
    ahead(ident);
    while (!gone && !cancelled() && performance.now() < until) {
      const f0 = fields.get(ident), d = f0?.data, q = d?.balcony;
      if ((d && !q) || f0?.state === 'error') return null;
      if (q) {
        const runway = airportById(d.runways[q.runway].id) || airport, f = airportFrame(runway), x = (q.x - q.nx * BACK) * d.k + d.x0, z = (q.z - q.nz * BACK) * d.k + d.z0, dx = (x - f.x) / f.k, dz = (z - f.z) / f.k, along = dx * f.ux + dz * f.uz, cross = -dx * f.uz + dz * f.ux;
        return Object.freeze({ airportId: airport.id, runwayId: runway.id, ident, authored: false, source: 'field', k: f.k, along, cross, side: Math.sign(cross) || 1, x, z, groundY: q.foot, floorM: q.top + 0.06 - q.foot, heading: Math.atan2(-q.nx, -q.nz), runwayDistance: Math.abs(cross), variant: loungeVariant(), rearSet: false });
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    return null;
  };
  /** The airport's own aircraft with running engines, scene units, for the sound in the lounge (../../airport-audio.js). */
  const heard = () => [...fields.values()].flatMap((f) => (f.plays?.heard ?? []).map((o) => ({ ...o, x: o.x * f.data.k + f.data.x0, z: o.z * f.data.k + f.data.z0, vx: o.vx * f.data.k, vz: o.vz * f.data.k })));
  runtime.airfields = { fields, lounge, ahead, heard, heightAt: (x, z) => provider(x, z)?.elev ?? null, kindAt: (x, z) => ground.surfaceAt(x, z)?.kind ?? null,
    /** Metres to the next paving of an airport, under 0 on it, 99 where there is none. */
    toPaving: (x, z) => { if (findAirportSurface(x, z)) return -1; const g = find(x, z), d = g && fields.get(g.ident)?.data; return d ? edgeAt(d, (x - d.x0) / d.k, (z - d.z0) / d.k) : 99; }, stats: {} };

  /** The first picture (../pace/arrivals.js): the airports before the eye or under it stand, and near the stands the aircraft have their full shape. */
  const arrived = runtime.arrivals?.expect('airports', (v) => {
    if (!v || !index) return !v;
    const k = 1 / Math.max(0.1, Math.cos(v.latDeg * RAD));
    if (!around || Math.hypot(around.x - v.x, around.z - v.z) > 2500 * k) return false;
    return around.wanted.every((w) => {
      const f = fields.get(w.ident), d = f?.data;
      if (!d) return w.d > 9000 || f?.state === 'error';
      const dx = (d.x0 - v.x) / k, dz = (d.z0 - v.z) / k, l = Math.hypot(dx, dz), ahead = (dx * Math.sin(v.heading) - dz * Math.cos(v.heading)) / (l || 1);
      return w.d > 9000 || (w.d > 1500 && ahead < 0.4) || (f.state === 'ready' && (w.d > 3500 || !!f.full));
    });
  }, { waitMs: 15000 });

  return {
    update(dt, camera) {
      const anchor = runtime.origin?.anchor, flight = runtime.flight;
      if (!anchor || !flight) return;
      const now = performance.now() / 1000, x = camera.position.x + anchor.x, z = camera.position.z + anchor.z;
      if (engine._groundProvider !== provider) engine.setGroundProvider(provider);
      if (runtime.operations && runtime.operations.ground !== ground) runtime.operations.ground = ground;
      choose(flight.pos.x, flight.pos.z, now);
      const sun = Math.asin(Math.min(1, Math.max(-1, runtime.sun?.sinEl ?? 1))) / RAD, sky = runtime.sky, wet = sky?.wetness ?? 0;
      air.uDark.value = smooth(4, -7, sun); air.uMist.value = 1.5e-5 + 0.02 * (sky?.air?.inCloud ?? 0) + 2.2e-3 * (sky?.air?.rain ?? 0) * 0.25 + 3e-3 * (sky?.air?.snow ?? 0) * 0.25;
      air.uShut.value = 1 / (picture.exposure || 1); air.uTime.value = now % 1000; air.uRain.value = sky?.air?.rain ?? 0; gl.getDrawingBufferSize(air.uSize.value);
      kit.uWeather.value.set(wet, runtime.season?.snow ?? 0, 0.8 * air.uDark.value, runtime.season?.green ?? 0.5);
      kit.uWind.value.set(sky?.windX ?? 3, sky?.windZ ?? 0, now % 1000, 0);
      kit.uLap.value = now % LAP; if (wagons) wagons.uLap.value = kit.uLap.value;
      let draws = 0, worked = false;
      const ms = covered() ? 10 : 1.2 * budgetK(), low = !runtime.worldLoading && !runtime.airportWatch?.active && flight.agl < LOW && flight.speed > 30; // on short final nothing new is made
      for (const f of fields.values()) {
        const d = f.data;
        if (!d) continue;
        const ex = (x - d.x0) / d.k, ez = (z - d.z0) / d.k, wide = (d.sheet.cell * Math.sqrt(d.sheet.index.length / 6)) / 2;
        f.far = Math.hypot(ex, ez) - wide;
        if (f.steps.length) { if (kit.uKit.value && !worked) { worked = true; later('airport parts', () => { if (fields.get(f.ident) === f) advance(f.steps, ms, covered()); }); } continue; }
        if (f.state !== 'ready') continue;
        const u = f.uniforms, high = Math.max(1, camera.position.y - d.runways[0].ya);
        u.uShow.value = Math.min(1, u.uShow.value + dt * 1.6);
        u.uEye.value.set(ex, camera.position.y, ez);
        u.uPull.value.x = (0.02 + 0.003 * high) / high;
        // From the air at night an airport is the brightest place of its town; standing on it, the eye has got used to that.
        const flood = 1 + smooth(400, 3000, Math.hypot(Math.max(0, f.far), high));
        u.uFlood.value.set(...floodOf(d)).multiplyScalar(flood); f.flood.value.copy(u.uFlood.value).multiplyScalar(1.2 * air.uDark.value);
        const come = ++f.come; // the first frames bring one kind of thing each: their triangles go to the card when they are first drawn
        f.marks.visible = come > 1 && f.far < 9000;
        if (f.built) f.built.visible = come > 3;
        f.tag.visible = mirrored() && !d.runways.some((r) => r.grass);
        const lamps = lampsShown(f.lit, come > 2 && (air.uDark.value > 0.02 || f.far < LAMPS_BY_DAY_M), f.far);
        if (f.far < SOON && !f.soon) f.soon = soon(f);
        if (f.soon?.length && !low && !worked) { worked = true; later('airport parts', () => { if (fields.get(f.ident) === f) advance(f.soon, ms, covered()); }); }
        if (f.parked) { if (f.full) park(f, ex, camera.position.y, ez, now); else f.parked.visible = come > 4; }
        const carts = stand(f, ex, camera.position.y, ez, now) + drive(f, ex, ez, now);
        draws += 1 + !!f.built + f.marks.visible + f.tag.visible + lamps + (f.parked ? (f.parked.visible ? 1 : f.hulls?.length ?? 0) : 0) + carts;
      }
      const took = performance.now() - now * 1000;
      spent += (took - spent) * 0.03; worst = Math.max(worst * 0.998, took);
      runtime.airfields.stats = { fields: fields.size, ready: graded.length, draws, building: busy?.ident ?? null, ms: +spent.toFixed(3), worst: +worst.toFixed(1), now: took };
    },
    dispose() {
      gone = true;
      leave?.();
      arrived?.();
      engine.map.removeEventListener('tile-loaded', onTile);
      if (engine._groundProvider === provider) engine.setGroundProvider(null);
      if (runtime.operations?.ground === ground) runtime.operations.ground = null;
      for (const f of [...fields.values()]) drop(f);
      worker?.terminate();
      kit.uGlyphs.value.dispose();
      delete runtime.airfields;
    },
  };
}
