'use client';

import { CONTRAIL, FLIGHT, HANGAR, PLAYER } from './fly-constants';
import { HANDLING } from './flight-character';
import { flightRecording } from './fleet-recordings';
import { useFlyStore } from '@/stores/fly-store';
import { FINISH_AIRLINERS_ON, FINISH_FLIGHT_ON } from './finish-line';
import { flightSpeeds } from './finish/flight/performance';
import { AIRLINERS, configRow, isAirliner } from './finish/aircraft/airliners.js';
import facts from './finish/aircraft/facts.js';

/**
 * THE PLAYER HANGAR (round 17 "Your Wings") — the selectable fleet.
 *
 * WHY THIS FILE EXISTS SEPARATELY FROM lib/fly/assets.js: the player fleet
 * REUSES GLBs that are already in the FLY_ASSETS manifest (no new downloads, no
 * new CC-BY credits this round — the credits panel and CREDITS.md still render
 * from that one manifest, unchanged). assets.js is also parsed by
 * scripts/verify-fleet.js, which counts `{ url: '/models/` literals to derive
 * the mapped-archetype count, and by scripts/verify-warbirds.mjs, which
 * hard-pins `TRAFFIC_MODELS.length === 13`. Appending nine player entries there
 * would silently move both gates. So: manifest here, credits there.
 *
 * targetLenM and yawFixRad are COPIED VERBATIM from TRAFFIC_MODELS /
 * PLAYER_MODEL. They are measured ground truth (scripts/inspect-glb.mjs prints
 * each GLB's end-slab profile; several of these files were re-axised or
 * levelled offline in round 15), NOT taste — do not "improve" them here without
 * re-measuring the file on disk.
 *
 * NO HELICOPTER. The flight model is a fixed-wing coordinated-turn rig with no
 * hover state, and traffic-helicopter.glb's rotor is static geometry — a
 * "helicopter" you cannot hover in is worse than no helicopter. It needs a
 * `hover` capability flag and a rotor animation, which is a future round.
 *
 * Vector inherits the base FLIGHT envelope, afterburner and contrail.
 * Every airframe has a handling profile in flight-character.js and a
 * recording. aircraftPresentation selects its exterior independently.
 *
 * `unlock: null` is reserved for the future economy round (FLY_ROUND17_PLAN §1:
 * everything is free this round). Nothing reads it yet — deliberately, so the
 * shape is already in place when it does.
 */
export const PLAYER_AIRCRAFT = [
  {
    id: 'fighter',
    rollRateDeg: 125,
    name: 'Vector',
    blurb: 'The house jet. Silly fast, turns on a thought, lights the burner.',
    url: '/models/player-jet.glb',
    targetLenM: 20,
    yawFixRad: Math.PI,
    // Materials in this GLB are named by hex color, so the generic
    // /canopy|glass|cockpit/i match cannot find the canopy — name it.
    canopyMaterial: '80DEEA',
    unlock: null,
  },
  {
    id: 'military',
    rollRateDeg: 118,
    name: 'Talon',
    blurb: 'Heavier fighter, more authority in the pitch, same top end.',
    url: '/models/traffic-military.glb',
    targetLenM: 17,
    yawFixRad: Math.PI,
    forceVertexColors: true, // R15 baked its texture to COLOR_0
    unlock: null,
  },
  {
    id: 'warbird-jet',
    rollRateDeg: 135,
    name: 'Dart',
    blurb: 'Little delta from the jet age. Short legs, enormous grin.',
    url: '/models/traffic-warbird-jet.glb',
    targetLenM: 12,
    yawFixRad: Math.PI,
    forceVertexColors: true,
    unlock: null,
  },
  {
    id: 'warbird-prop',
    rollRateDeg: 95,
    name: 'Mustang',
    blurb: 'Low-wing piston fighter. Rolls like nothing else in the hangar.',
    url: '/models/traffic-warbird-prop.glb',
    targetLenM: 10,
    yawFixRad: Math.PI,
    forceVertexColors: true,
    unlock: null,
  },
  {
    id: 'prop',
    name: 'Skylark',
    blurb: 'A little single. Slow enough to actually look at the world.',
    url: '/models/traffic-prop.glb',
    targetLenM: 9,
    yawFixRad: 0,
    unlock: null,
  },
  {
    id: 'glider',
    name: 'Whisper',
    blurb: 'No engine at all — just airflow, a long wing and patience.',
    url: '/models/traffic-glider.glb',
    targetLenM: 8,
    yawFixRad: Math.PI,
    forceVertexColors: true,
    unlock: null,
  },
  {
    id: 'bizjet',
    name: 'Meridian',
    blurb: 'Business jet. Smooth, quiet, quick — the civilised way to travel.',
    url: '/models/traffic-jet.glb',
    targetLenM: 20,
    yawFixRad: Math.PI / 2,
    unlock: null,
  },
  {
    id: 'airliner',
    name: 'Stratoliner',
    blurb: 'Widebody. Ponderous, majestic, and it draws real contrails.',
    url: '/models/traffic-airliner.glb',
    targetLenM: 57,
    yawFixRad: Math.PI,
    unlock: null,
  },
  {
    id: 'cargo',
    name: 'Leviathan',
    blurb: 'The 747. Seventy metres of freight hauler. Plan your turns.',
    url: '/models/traffic-cargo.glb',
    targetLenM: 70,
    yawFixRad: 0,
    forceVertexColors: true,
    unlock: null,
  },
  {
    // Original first-party airframe (scripts/build-flying-wing.mjs), so its url
    // is its own hero GLB, credited `file:`-only in FLY_ASSETS. It is authored
    // nose -Z at exactly 18 m, hence yawFixRad 0 and no re-measure.
    id: 'flying-wing',
    name: 'Umbra',
    blurb: 'A tailless flying wing with a muted engine note and long, sweeping turns.',
    url: '/models/player-umbra-hero-v1.glb',
    targetLenM: 18,
    yawFixRad: 0,
    unlock: null,
  },
  {
    id: 'f35', name: 'F-35A',
    rollRateDeg: 145,
    blurb: 'Lightning II. A compact stealth fighter with a gold canopy, sharp turns and a single powerful afterburner.',
    url: '/models/player-f35-hero-v1.glb', targetLenM: 15.7, yawFixRad: 0, unlock: null,
  },
  {
    id: 'c17', name: 'C-17',
    blurb: 'Globemaster III. Four engines, a towering T-tail and room to carry a world. Take the scenic route in a heavy lifter.',
    url: '/models/player-c17-hero-v1.glb', targetLenM: 53, yawFixRad: 0, unlock: null,
  },
  {
    id: 'concorde', name: 'Concorde',
    blurb: 'The supersonic icon. A slender nose, sweeping delta wing and four engines built for the horizon.',
    url: '/models/player-concorde-hero-v1.glb', targetLenM: 61.66, yawFixRad: 0, unlock: null,
  },
  {
    id: 'bane', name: 'B-9 BANE', hex: 'B4NE',
    blurb: 'A 2060 flying wing. Ease into long turns and carry your speed through the exit.',
    url: '/models/player-bane-mobile-v5.glb', targetLenM: 26, yawFixRad: 0, unlock: null,
  },
  {
    id: 'shrike', name: 'S-48 Shrike', rollRateDeg: 136,
    blurb: 'Two engines, a quick roll and a broad lifting body. Pull hard, then light the burners to regain speed.',
    url: '/models/player-shrike-mobile-v5.glb', targetLenM: 20.8, yawFixRad: 0, unlock: null,
  },
  // The airliners of live traffic (finish/aircraft/airliners.js). They have no older model: without the new ones they are not offered.
  ...(FINISH_AIRLINERS_ON ? Object.entries(AIRLINERS).map(([id, r]) => ({ id, name: r.name, blurb: r.blurb, url: '/models/traffic-airliner.glb', targetLenM: facts[id].lengthM, yawFixRad: Math.PI, unlock: null })) : []),
];

export const AIRCRAFT_KEY = 'fly-aircraft';
export const DEFAULT_AIRCRAFT_ID = 'fighter';

const BY_ID = new Map(PLAYER_AIRCRAFT.map((a) => [a.id, a]));

/** True if `id` names a real hangar aircraft. */
export function isAircraftId(id) {
  return typeof id === 'string' && BY_ID.has(id);
}

/**
 * The aircraft a saved or shared id stands for here: an airliner flown on High is the Stratoliner on Medium, Low and a phone
 * (resolveAircraft draws it so). Null for an id nobody knows.
 */
export function playableId(id) {
  return isAircraftId(id) ? id : typeof id === 'string' && isAirliner(id) ? 'airliner' : null;
}

/** Display name for an id — used by the PauseMenu button label. */
export function aircraftName(id) {
  return BY_ID.get(id)?.name ?? BY_ID.get(DEFAULT_AIRCRAFT_ID).name;
}

// resolveAircraft is called from render paths (a useMemo in FlyScene, the
// hangar's card list) — memoize so the frozen configs are also STABLE
// identities, which keeps the FlyScene setConfig effect from re-firing.
const _resolved = new Map();

/**
 * The one runtime shape every consumer reads: manifest entry + HANGAR numbers,
 * merged and frozen.
 *
 *   .cfg            FLIGHT-shaped envelope (+ cameraOffsetScale) — FlightModel,
 *                   ChaseCamera, Autopilot and the warp seeding all read this
 *                   via `flight.cfg`, never the FLIGHT import.
 *   .afterburner    {enabled, startMps, fullMps, scale}
 *   .contrail       {enabled, twin, engineSpanM, backM}
 *   .shadowRadiusM  satellite contact-blob radius
 *   .audio          FlyAudio profile with a three-layer recording descriptor
 *   .entry          the manifest entry (url / targetLenM / yawFixRad / …)
 *
 * An unknown id resolves to the fighter rather than throwing: this runs on the
 * boot path, and a corrupt storage value must not brick the session.
 */
export function resolveAircraft(id) {
  const key = BY_ID.has(id) ? id : isAirliner(id) ? 'airliner' : DEFAULT_AIRCRAFT_ID;
  const cached = _resolved.get(key);
  if (cached) return cached;

  const entry = BY_ID.get(key);
  const over = HANGAR.byId[key] ?? (isAirliner(key) ? configRow(AIRLINERS[key], facts[key]) : {});
  const ab = PLAYER.afterburner;
  const handling = HANDLING[key];

  const resolved = Object.freeze({
    id: entry.id,
    name: entry.name,
    blurb: entry.blurb,
    entry: Object.freeze({ ...entry }),
    cfg: Object.freeze({
      ...FLIGHT,
      cameraOffsetScale: HANGAR.defaults.cameraOffsetScale,
      ...(over.flight ?? null),
      aircraftId: entry.id,
      handling,
      bankLambda: handling.bank,
      rateLambda: handling.rate,
      highSpeedTurnCutover: handling.cutover,
      unpowered: key === 'glider',
      rollControl: !!entry.rollRateDeg,
      fighterJet: key === 'fighter' || key === 'military' || key === 'warbird-jet' || key === 'f35' || key === 'shrike',
      maxRollRateDeg: entry.rollRateDeg ?? FLIGHT.maxRollRateDeg,
      lengthM: entry.targetLenM,
      speeds: Object.freeze({ ...FLIGHT.speeds, ...(over.flight?.speeds ?? null), ...(FINISH_FLIGHT_ON ? flightSpeeds(key) : null) }),
    }),
    // Fighter defaults ARE the round-16 constants — no numbers restated here.
    afterburner: Object.freeze(
      over.afterburner ?? {
        enabled: true,
        startMps: ab.startMps,
        fullMps: ab.fullMps,
        scale: HANGAR.defaults.afterburnerScale,
      }
    ),
    contrail: Object.freeze(
      over.contrail ?? {
        enabled: true,
        twin: CONTRAIL.twin,
        engineSpanM: CONTRAIL.engineSpanM,
        backM: CONTRAIL.backM,
      }
    ),
    shadowRadiusM: over.shadowRadiusM ?? PLAYER.groundShadow.blobRadiusM,
    audio: Object.freeze({ mode: 'jet', hzMul: 1, gainMul: 1, subMul: 1, ...over.audio,
      recording: flightRecording(key, over.audio?.recording) }),
  });
  _resolved.set(key, resolved);
  return resolved;
}

/**
 * Resolve the persisted aircraft pick into the fly store BEFORE the canvas
 * mounts (FlyMode's spawn effect, beside resolveInitialMapStyle /
 * resolveInitialSettings). Same pattern, same reasons: the FlightModel and the
 * PlayerPlane GLB should be built for the aircraft the player actually chose
 * instead of building the fighter and hot-swapping a frame later (the round-11
 * boot-hot-swap lesson).
 *
 * Unknown / corrupt / absent values are IGNORED — the store default ('fighter')
 * stands and is NEVER written back. A default is not a choice; only the hangar's
 * "Fly this" button writes storage. Idempotent under StrictMode's double mount
 * (it compares before setting), and a silent no-op when storage is blocked or
 * HANGAR.enabled is false (the one-line rollback).
 */
export function resolveInitialAircraft() {
  if (typeof window === 'undefined') return;
  if (!HANGAR.enabled) return;
  let saved = null;
  try {
    saved = window.localStorage.getItem(AIRCRAFT_KEY);
  } catch {
    // storage blocked — the store default (the fighter) stands
    return;
  }
  const id = playableId(saved);
  if (!id) return;
  const store = useFlyStore.getState();
  if (store.aircraftId !== id) store.setAircraftId(id);
}

/** Persist a PLAYER-CHOSEN aircraft (the hangar's "Fly this" button only). */
export function saveAircraft(id) {
  if (typeof window === 'undefined' || !BY_ID.has(id)) return;
  try {
    window.localStorage.setItem(AIRCRAFT_KEY, id);
  } catch {
    // storage full/blocked — the pick still applies to this session
  }
}
