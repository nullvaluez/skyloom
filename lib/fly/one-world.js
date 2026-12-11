/**
 * ONE WORLD (FLY_ONE_WORLD.md): the ONLY reader of the five ONE WORLD flag
 * blocks at the end of lib/fly/fly-constants.js (ONE_WORLD, OW_LIGHT,
 * OW_GROUND, OW_CITY, OW_FLORA).
 *
 * Rules this module holds:
 *
 *  1. Desktop High and Ultra only. The tier answer is LATCHED once per page
 *     from the boot-resolved preset (the store's `qualityPreset`, which the
 *     frame governor never writes) and the device class. A world built for
 *     High stays that world after a governor step. Medium, Low, phones and
 *     tablets get every stream off and keep the previous world.
 *  2. Enhanced satellite only. The style test is live (the player can leave
 *     Enhanced), so `oneWorldOn()` ANDs the latch with cinemaOn(). Call sites
 *     that already hold the resolved style pass it in.
 *  3. A worker has no pins (lib/fly/fly-pins.js). A worker never imports this
 *     module; the main thread sends `oneWorld: oneWorldRequest()` in its build
 *     request, the worldPassRequest() idiom.
 *  4. A stream is a whole world or nothing. There are no sub-switches. A
 *     stream's numbers live in lib/fly/<stream>/config.js and the shared
 *     budgets in lib/fly/world/preset.js.
 *
 * Pins, all read once at the latch:
 *  - `?flags=-ONE_WORLD` (or `window.__flyOneWorldOverride = { enabled: false }`)
 *    is the previous world for one page load.
 *  - `?flags=-OW_CITY` and the like return one stream to the previous world.
 *    `?flags=OW_CITY` turns on a stream that ships off.
 *  - `window.__flyOneWorldTierOverride` (harness / owner): `true` or `false`
 *    forces the tier test; `{ preset: 'medium', mobile: true }` replaces the
 *    inputs instead, so a gate can drive the real test.
 *
 * No React and no per-frame work. Node gates can import it raw.
 */
import { pinned } from './fly-pins.js';
import { ONE_WORLD, OW_LIGHT, OW_GROUND, OW_CITY, OW_FLORA } from './fly-constants.js';
import { isMobileGraphicsClass } from './device-class.js';
import { cinemaOn } from './cinema-policy.js';
import { useFlyStore } from '../../stores/fly-store.js';

/** Stream names, in request and key order. */
export const ONE_WORLD_STREAMS = Object.freeze(['light', 'ground', 'city', 'flora']);

/** Boot presets ONE WORLD is built for (desktop only). */
export const ONE_WORLD_PRESETS = Object.freeze(['high', 'ultra']);

/** The harness / owner pin for the tier test (see the header). */
export const ONE_WORLD_TIER_PIN = '__flyOneWorldTierOverride';

/** Request schema version. Bump when the request shape changes. */
export const ONE_WORLD_REQUEST_VERSION = 1;

/** Each block with its URL / console pin applied. One pinned() reader per block. */
function resolveBlocks() {
  return {
    master: pinned(ONE_WORLD, '__flyOneWorldOverride'),
    light: pinned(OW_LIGHT, '__flyOwLightOverride'),
    ground: pinned(OW_GROUND, '__flyOwGroundOverride'),
    city: pinned(OW_CITY, '__flyOwCityOverride'),
    flora: pinned(OW_FLORA, '__flyOwFloraOverride'),
  };
}

/** The tier verdict from explicit inputs. Pure, so a node gate can table-test it. */
export function oneWorldTierFor(preset, mobile) {
  return !mobile && ONE_WORLD_PRESETS.includes(preset);
}

function tierInputs(win) {
  const pin = win ? win[ONE_WORLD_TIER_PIN] : undefined;
  let store = null;
  try {
    store = useFlyStore.getState();
  } catch {
    store = null;
  }
  const preset = typeof pin?.preset === 'string' ? pin.preset : store?.qualityPreset ?? null;
  let mobile = false;
  try {
    mobile = typeof pin?.mobile === 'boolean' ? pin.mobile : isMobileGraphicsClass();
  } catch {
    mobile = false;
  }
  let forced = null;
  if (pin === true || pin === false) forced = pin;
  else if (pin && typeof pin === 'object' && typeof pin.enabled === 'boolean') forced = pin.enabled;
  return { preset, mobile, forced, phase: store?.phase ?? null };
}

let _latch = null;

/** Resolve pins and the tier test once; every export reads this. */
function latch() {
  if (_latch) return _latch;
  const win = globalThis.window;
  const blocks = resolveBlocks();
  const inp = tierInputs(win);
  const allowed = inp.forced ?? oneWorldTierFor(inp.preset, inp.mobile);
  const tier = inp.preset === 'ultra' ? 'ultra' : 'high';
  const master = allowed && blocks.master.enabled === true;
  const streams = {};
  let bits = 0;
  ONE_WORLD_STREAMS.forEach((s, i) => {
    streams[s] = master && blocks[s].enabled === true;
    if (streams[s]) bits |= 1 << i;
  });
  const any = bits !== 0;
  const request = Object.freeze({
    v: ONE_WORLD_REQUEST_VERSION,
    key: any ? `ow${ONE_WORLD_REQUEST_VERSION}-${tier}-${bits.toString(36)}` : `ow${ONE_WORLD_REQUEST_VERSION}-0`,
    any,
    tier: any ? tier : null,
    ...streams,
  });
  const state = Object.freeze({
    allowed,
    master,
    tier: allowed ? tier : null,
    preset: inp.preset,
    mobile: inp.mobile,
    streams: Object.freeze({ ...streams }),
    latchedPhase: inp.phase,
    latchedAtMs: typeof performance !== 'undefined' ? Math.round(performance.now()) : null,
  });
  const tune = {};
  for (const name of ONE_WORLD_STREAMS) {
    const { enabled: _enabled, ...rest } = blocks[name];
    tune[name] = Object.freeze(rest);
  }
  _latch = { state, request, tune };
  if (win) {
    try {
      (win.__flyStats ??= {}).oneWorld = { state, request };
    } catch {
      /* diagnostics only */
    }
  }
  return _latch;
}

function streamName(stream) {
  if (!ONE_WORLD_STREAMS.includes(stream)) throw new Error(`one-world: unknown stream "${stream}"`);
  return stream;
}

/**
 * Is a stream on for this page load AND is the live style Enhanced satellite?
 * `style` is optional: `{ mapStyle, visuals }` as the caller resolved them
 * (FlyScene passes its own resolved pair); without it the store is read.
 *   oneWorldOn('city'), oneWorldOn('light', { mapStyle, visuals })
 */
export function oneWorldOn(stream, style) {
  if (!latch().request[streamName(stream)]) return false;
  return style ? cinemaOn(style) : cinemaOn();
}

/**
 * The latched answer alone, with no style test. For code that is only ever
 * reached on the Enhanced satellite path (a streaming engine that mounts only
 * there) or that must not read the store.
 */
export function oneWorldLatched(stream) {
  return latch().request[streamName(stream)];
}

/** 'high' | 'ultra' when ONE WORLD is allowed on this page, else null. */
export function oneWorldTier() {
  return latch().state.tier;
}

/**
 * The frozen build-request field every ONE WORLD worker job carries:
 *   { v: 1, key, any, tier: null|'high'|'ultra', light, ground, city, flora }
 */
export function oneWorldRequest() {
  return latch().request;
}

/** A short stable string for bundle identity: 'ow1-0' with nothing on. */
export function oneWorldKey() {
  return latch().request.key;
}

/**
 * Owner / harness tuning for one page load: the extra keys of a stream's pin,
 * e.g. `window.__flyOwLightOverride = { enabled: true, taa: false }` gives
 * `oneWorldTune('light').taa === false`. A stream reads a tunable as
 * `oneWorldTune('light').taa ?? CONFIG.taa`. Constants never carry tunables
 * (they live in lib/fly/<stream>/config.js), so this is {} in production.
 */
export function oneWorldTune(stream) {
  return latch().tune[streamName(stream)];
}

/** The latched state, for the device report and gates. */
export function oneWorldState() {
  return latch().state;
}

/** Test seam only: drop the latch so a node gate can run both arms in one process. */
export function __resetOneWorldLatchForTests() {
  _latch = null;
}
