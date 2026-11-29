// Living Observatory coordinator. The existing watch remains the only owner
// of selection, optics and the camera; the walk runtime owns every movement.
import { airportFrame } from './operations-airports.js';
import { airportRunways, peekAirfieldFeatures, loadAirfieldFeatures } from './airfield/airfield-data.js';
import { loungeApertureFrom } from './lounge-site.js';
import { roomBlockers } from './lounge/room-build.js';
import { ndcDirection, fovForMag, DEG } from './airport-watch-camera.mjs';
import { getTrueScaleK } from './true-scale.js';
import { getBend, bendDrop } from './toy-world/world-bend.js';
import { observatoryStations, stationState, stationPrompt, stationOnRay } from './lounge/observatory-stations.mjs';
import { compassDegrees, observationContacts, observationRunways, observationBuildingFeatures, renderedOcclusionReady, sampledTerrainSightline, createSuggestionMemory, windowSuggestions, listeningActivity } from './lounge/observatory-model.mjs';
import { loungeSmooth, loungeSmoothOn } from './lounge-smooth.js';

const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

/**
 * LOUNGE_SMOOTH: the legacy traffic order (selected first, then distance from
 * the site) with each key computed ONCE per track instead of per comparison.
 * The comparator returns the very same values the legacy one does for every
 * pair (including NaN distances), and Array#sort is stable and deterministic
 * in its comparison results, so the output order is identical. Scratch typed
 * arrays are reused across refreshes.
 */
export function orderTracksExact(items, selected, sx, sz, scratch = { idx: [], dist: new Float64Array(0), sel: new Uint8Array(0) }) {
  const n = items.length;
  if (scratch.dist.length < n) {
    const cap = Math.max(n, scratch.dist.length * 2, 64);
    scratch.dist = new Float64Array(cap);
    scratch.sel = new Uint8Array(cap);
  }
  const { idx, dist, sel } = scratch;
  idx.length = n;
  for (let i = 0; i < n; i++) {
    const t = items[i];
    dist[i] = Math.hypot(t.rx - sx, t.rz - sz);
    sel[i] = t.hex === selected ? 1 : 0;
    idx[i] = i;
  }
  idx.sort((a, b) => (sel[b] - sel[a]) || (dist[a] - dist[b]));
  const out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = items[idx[i]];
  return out;
}

/** A bounded ring of refresh events: { at, ms, cause, contacts }. */
export function createRefreshHistory(size = 64) {
  const ring = new Array(size);
  let head = 0, count = 0;
  return {
    push(at, ms, cause, contacts) {
      const e = ring[head] ?? (ring[head] = { at: 0, ms: 0, cause: '', contacts: 0 });
      e.at = at; e.ms = ms; e.cause = cause; e.contacts = contacts;
      head = (head + 1) % size;
      if (count < size) count++;
    },
    list() {
      const out = [];
      for (let i = count; i > 0; i--) out.push({ ...ring[(head - i + size) % size] });
      return out;
    },
  };
}

/** Install on an entered watch. `drawnPoint` is injected by airport-watch to
 * share its render-time bend without a circular module dependency. The other
 * hooks permit deterministic tests without a network or DOM.
 */
export function attachLoungeObservatory(watch, runtime, {
  drawnPoint = (t, _flight, out) => Object.assign(out, { x: t.rx, y: t.ryd ?? t.ry, z: t.rz }),
  featuresOf = peekAirfieldFeatures, loadFeatures = loadAirfieldFeatures,
  recordsOf = airportRunways, frameOf = airportFrame, blockersOf = roomBlockers,
  apertureFrom = loungeApertureFrom,
  terrainSightline = null,
} = {}) {
  watch.observatory?.dispose?.();
  let disposed = false, active = null, readouts = false, night = false, bearing = 0, cue = null, listeningFollowsView = true;
  let time = 0, refreshIn = 0, epoch = null, stations = [], blockers = [], features = null;
  let geometryReady = false;
  let preparedGeometry = null;
  let contacts = [], runways = [], suggestions = { front: null, back: null }, memory = createSuggestionMemory();
  let listening = null;
  const terrainCache = new Map();
  let terrainBudget = 0;
  const point = {};
  // LOUNGE_SMOOTH (flag): the exact keyed ordering plus a bounded refresh-event
  // history. Resolved once per attach; flag off leaves every path as before.
  const smooth = loungeSmoothOn();
  const orderScratch = smooth ? { idx: [], dist: new Float64Array(64), sel: new Uint8Array(64) } : null;
  const smoothCfg = smooth ? loungeSmooth() : null;
  const history = smooth ? createRefreshHistory(smoothCfg.historySize ?? 64) : null;
  let pendingCause = null;
  const seen = { mag: null, selected: undefined, posture: undefined, ex: NaN, ez: NaN };
  const noteCause = (cause) => { if (smooth && !pendingCause) pendingCause = cause; };
  const publish = () => watch.publish?.();
  const eye = () => watch.eyeLocal ?? { x: 0, y: 1.18, z: 0 };
  const states = () => stations.map((s) => stationState(s, { eye: eye(), yaw: watch.yaw, active: watch.active && !disposed, validated: watch.validated, posture: watch.posture, blockers }));
  const current = () => stations.find((s) => s.id === active);

  function acceptFeatures(value) {
    if (!value || value === features) return;
    const ready = renderedOcclusionReady(value);
    // A later base-cache read cannot replace already verified enrichment.
    if (!geometryReady || ready) { features = value; geometryReady = ready; }
  }

  function ensureSite() {
    if (!watch.site || disposed) return false;
    const key = `${watch.site.ident}:${watch.siteEpoch ?? 0}:${watch.site.variant}`;
    if (epoch === key) return true;
    epoch = key;
    noteCause('site');
    release();
    stations = observatoryStations(watch.site.variant);
    blockers = blockersOf(watch.site.variant);
    features = null; geometryReady = false; preparedGeometry = null;
    acceptFeatures(featuresOf(watch.site.ident, { occluders: true }) ?? featuresOf(watch.site.ident));
    runways = observationRunways(recordsOf(watch.site.ident), frameOf, watch.site);
    contacts = []; suggestions = { front: null, back: null }; memory = createSuggestionMemory();
    cue = null; refreshIn = 0;
    terrainCache.clear();
    // The data service shares/caches this request with the airfield. A late
    // completion from an old airport never changes the current room.
    if (!geometryReady && loadFeatures) {
      const requestEpoch = epoch, requestSite = watch.site;
      Promise.resolve().then(() => loadFeatures(requestSite, { occluders: true })).then((value) => {
        if (!disposed && epoch === requestEpoch) { acceptFeatures(value); refreshIn = 0; noteCause('streaming'); }
      }).catch(() => { /* Missing geometry stays explicitly unverified. */ });
    }
    return true;
  }

  function refresh() {
    if (!watch.active || !ensureSite()) return;
    const t0 = smooth ? nowMs() : 0;
    // A registry upgrade can finish after the lounge opens. Read it with the
    // same cadence as contacts rather than permanently drawing an old runway.
    acceptFeatures(featuresOf(watch.site.ident, { occluders: true }) ?? featuresOf(watch.site.ident));
    runways = observationRunways(recordsOf(watch.site.ident), frameOf, watch.site, features?.runwayLines ?? []);
    const sightlineSite = watch.validated && Number.isFinite(watch.floorY)
      ? { ...watch.site, floorM: watch.floorY - watch.site.groundY } : watch.site;
    const set = runtime.airportSet?.site === watch.site ? runtime.airportSet : null;
    const apronY = set?.apronY?.() ?? watch.site.groundY;
    if (!preparedGeometry || preparedGeometry.features !== features || preparedGeometry.site !== watch.site
      || preparedGeometry.plan !== set?.plan || preparedGeometry.apronY !== apronY
      || preparedGeometry.floorM !== sightlineSite.floorM || preparedGeometry.groundY !== sightlineSite.groundY) {
      preparedGeometry = { features, site: watch.site, plan: set?.plan, apronY, floorM: sightlineSite.floorM, groundY: sightlineSite.groundY,
        value: observationBuildingFeatures(features, sightlineSite, set?.plan, apronY) };
    }
    const occlusionFeatures = preparedGeometry.value;
    terrainBudget = 256;
    const bend = getBend(), anchor = runtime.origin?.anchor ?? { x: 0, z: 0 };
    const terrainSample = (x, z) => {
      if (!runtime.engine?.worldToGeo || !runtime.engine?.getGroundAt) return null;
      const key = `${Math.round(x)}:${Math.round(z)}`;
      const cached = terrainCache.get(key);
      let sample = cached && time - cached.at < 1 ? cached.sample : undefined;
      if (sample === undefined) {
        if (terrainBudget-- <= 0) return null;
        const geo = runtime.engine.worldToGeo({ x, y: 0, z });
        sample = runtime.engine.getGroundAt(geo.x, geo.y);
        terrainCache.delete(key); terrainCache.set(key, { sample: sample ?? null, at: time });
        if (terrainCache.size > 4096) terrainCache.delete(terrainCache.keys().next().value);
      }
      if (!sample || !Number.isFinite(sample.elev)) return null;
      const d = Math.hypot(x - anchor.x - bend.cx, z - anchor.z - bend.cz);
      return { elev: sample.elev - bendDrop(d, bend.k), tileZ: sample.tileZ };
    };
    const orderedTracks = smooth ? orderTracksExact(runtime.traffic?.items ?? [], watch.selected, watch.site.x, watch.site.z, orderScratch)
      : [...(runtime.traffic?.items ?? [])].sort((a, b) => Number(b.hex === watch.selected) - Number(a.hex === watch.selected)
      || Math.hypot(a.rx - watch.site.x, a.rz - watch.site.z) - Math.hypot(b.rx - watch.site.x, b.rz - watch.site.z));
    contacts = observationContacts(orderedTracks, {
      site: sightlineSite, eye: eye(), selected: watch.selected, runways: watch.runways ?? [], features: occlusionFeatures,
      pointOf: (track) => drawnPoint(track, runtime.flight?.pos, point), apertureFrom,
      terrainSightline: terrainSightline ?? ((from, to) => sampledTerrainSightline(from, to, terrainSample, { k: watch.site.k || 1 })),
    });
    suggestions = windowSuggestions(contacts, memory, time, { eyeSide: eye().z > 7 ? 'back' : 'front' });
    if (cue) {
      const contact = contacts.find((c) => c.hex === cue.hex);
      if (!contact) cue = null;
      else cue = { ...cue, label: contact.label, bearing: contact.bearing, roomBearing: contact.roomBearing, side: contact.bestView, viewLabel: contact.bestViewLabel };
    }
    if (smooth) recordRefresh(t0);
  }

  // LOUNGE_SMOOTH: attribute this refresh to what triggered it (zoom, seat,
  // selection/promotion, streaming, site) and keep it when caused or long.
  function recordRefresh(t0) {
    const ms = nowMs() - t0, e = eye(), mag = watch.optics?.mag ?? 1;
    let cause = pendingCause;
    if (!cause && seen.mag !== null && mag !== seen.mag) cause = 'zoom';
    if (!cause && seen.selected !== undefined && watch.selected !== seen.selected) cause = 'promotion';
    if (!cause && seen.posture !== undefined && (watch.posture !== seen.posture || Math.hypot(e.x - seen.ex, e.z - seen.ez) > 0.5)) cause = 'seat';
    pendingCause = null;
    seen.mag = mag; seen.selected = watch.selected; seen.posture = watch.posture; seen.ex = e.x; seen.ez = e.z;
    if (cause || ms >= (smoothCfg.longMs ?? 8)) history.push(time, ms, cause ?? 'cadence', contacts.length);
  }

  function updateListening() {
    const s = current();
    if (s?.kind === 'listen' && listeningFollowsView) bearing = compassDegrees(-(watch.yaw || 0) / DEG);
    listening = s?.kind === 'listen' ? {
      side: s.side, stationId: s.id, bearing,
      followsView: listeningFollowsView,
      worldBearing: compassDegrees(bearing - (watch.roomHeading || 0) / DEG),
      level: listeningActivity(contacts, bearing),
    } : null;
  }

  function release() {
    const changed = active !== null;
    active = null; listening = null;
    if (changed) publish();
    return changed;
  }

  function activate(id, { remote = false } = {}) {
    if (disposed || !watch.active || !ensureSite()) return false;
    const s = states().find((item) => item.id === id);
    if (!s?.available || (!remote && !s.nearby)) return false;
    if (id === active && s.kind !== 'night') { release(); return true; }
    // Opening a panel while a key is held ends that stride. A later movement
    // key still releases the instrument through the existing watch hook.
    watch.setMoveKeys?.(0, 0, false);
    watch.walk?.halt?.();
    watch.walk?.closeInspect?.(); // the pier's décor card gives way to the instrument
    release();
    active = id;
    if (s.kind === 'listen') listeningFollowsView = true;
    if (s.kind === 'night') night = !night;
    if (s.kind === 'support') {
      // Raising at a rail never acquires or follows a target by surprise.
      // A tracking session already in progress retains its selected aircraft.
      watch.binoculars?.(true, { acquire: false });
      runtime.airportAudio?.cue?.('support');
    }
    updateListening(); publish();
    return true;
  }

  function selectContact(hex) {
    if (disposed || !watch.active) return false;
    noteCause('select');
    refresh();
    if (!contacts.some((c) => c.hex === hex)) return false;
    const ok = watch.select?.(hex, { follow: false, binoculars: false });
    refresh(); publish();
    return ok !== false;
  }

  const observatory = {
    // The contact list is already sorted with the selection first.
    get selectedIsVisible() { return !!watch.selected && contacts[0]?.hex === watch.selected && contacts[0].visibility === 'verified-airfield'; },
    get supported() { return current()?.kind === 'support' && watch.posture === 'standing' && !disposed; },
    get listening() { return listening; },
    get night() { return night; },
    get readouts() { return readouts; },
    snapshot() {
      ensureSite();
      const currentStates = states();
      return {
        stations: currentStates, prompt: stationPrompt(currentStates), active, contacts, runways, suggestions,
        listening, supported: observatory.supported, readouts, night, cue,
        visibilityBasis: 'room apertures, rendered airfield building volumes and sampled refined terrain (250 m spacing; 16 km range)',
        geometryReady,
      };
    },
    activate, release, selectContact,
    setBearing(deg) {
      if (disposed || current()?.kind !== 'listen' || !Number.isFinite(deg)) return false;
      listeningFollowsView = false; bearing = compassDegrees(deg); updateListening(); publish(); return true;
    },
    setReadouts(value) { if (!disposed) { readouts = !!value; publish(); } },
    toggleNight() { if (disposed || !watch.active) return false; night = !night; publish(); return night; },
    showDirection(hex) {
      if (hex == null) { cue = null; publish(); return true; }
      if (!selectContact(hex)) return false;
      const c = contacts.find((item) => item.hex === hex);
      if (!c) return false;
      cue = { hex, label: c.label, bearing: c.bearing, roomBearing: c.roomBearing, side: c.bestView, viewLabel: c.bestViewLabel, remainingSec: 12 };
      publish(); return true;
    },
    stationAt(u, v) {
      if (disposed || !watch.active || !watch.validated || !Number.isFinite(u) || !Number.isFinite(v) || !ensureSite()) return null;
      const camera = runtime.camera, tanV = Math.tan(((camera?.fov ?? fovForMag(watch.optics?.mag ?? 1)) * DEG) / 2);
      const d = ndcDirection(watch.yaw, watch.pitch, u, v, tanV * (camera?.aspect || 16 / 9), tanV, {});
      const pitch = Math.atan(((watch.frame?.k || 1) / (getTrueScaleK() || 1)) * Math.tan(d.pitch));
      return stationOnRay(stations, eye(), { x: -Math.sin(d.yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(d.yaw) * Math.cos(pitch) }, blockers);
    },
    tick(dt) {
      if (disposed) return;
      if (!watch.active) { release(); cue = null; return; }
      if (!ensureSite()) return;
      const elapsed = Number.isFinite(dt) ? Math.max(0, dt) : 0;
      time += elapsed; refreshIn -= elapsed;
      // Proximity release runs every frame, independently of the low-rate
      // contact model. Leaving, sitting or gliding cannot retain support/audio.
      if (active) {
        const s = states().find((item) => item.id === active);
        if (!s?.available || ((s.kind === 'support' || s.kind === 'listen') && !s.nearby)) release();
      }
      if (cue) { cue = { ...cue, remainingSec: cue.remainingSec - elapsed }; if (cue.remainingSec <= 0) cue = null; }
      if (refreshIn <= 0) { refresh(); refreshIn = .25; }
      updateListening();
    },
    dispose() {
      if (disposed) return;
      release(); disposed = true; contacts = []; runways = []; cue = null;
      stations = []; blockers = []; features = null; geometryReady = false; preparedGeometry = null; suggestions = { front: null, back: null };
      terrainCache.clear();
      if (watch.observatory === observatory) watch.observatory = null;
    },
  };
  if (smooth) observatory.smoothHistory = () => history.list();
  watch.observatory = observatory;
  ensureSite(); refresh();
  return () => observatory.dispose();
}
