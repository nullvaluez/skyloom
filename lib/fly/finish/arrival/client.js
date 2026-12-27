import { FINISH_ARRIVAL_CFG, FINISH_ARRIVAL_ON } from '../../finish-line.js';
import { Calm } from './calm.js';
import { Wind } from './wind.js';
import './workers.js';

/**
 * The page's side of the fall to Earth (first-fall.js has begun it, fall.js draws it): it says how far the world has come and where the
 * first picture of the game will stand, and hears when the cloud is white, so that the game's own eye comes out of it still falling.
 */
const it = () => (FINISH_ARRIVAL_ON ? globalThis.window?.__flyFall ?? null : null);
const now = () => performance.timeOrigin + performance.now();
const OUT_MS = 3000, WHITE_MS = 300, PATIENCE_MS = 4000, QUIET_MS = 250, AFTER_MS = 3000; // the eye comes to rest; the cloud is whole (fall.js WHITE); so long one waits for the game to settle; so long all that one sees must have stood; the first seconds of the game
/** How much higher, further off and wider the game's eye stands in the white than where its first picture comes to rest: degrees, a share, degrees. */
const ABOVE = { el: 14, dist: 0.75, fov: 5 }, descent = (x) => (x >= 1 ? 0 : (1 - x) ** 3 * (1 + 0.6 * x));
/** The fall stands before the game. */
export const falling = () => { const f = it(); return !!f && !f.over && !f.gone; };
/** The live title need not stand still under a photograph first: there was none. */
export const fell = () => { const f = it(); return !!f && !f.still && !f.lost; };

/** True progress, 0..1. What came before the engine is a seventh of it. */
export function fallProgress(share) { it()?.post({ p: 0.14 + 0.86 * share }); }
/** The game stands there and waits behind the fall: its own first picture begins in the cloud. */
export const waiting = () => { const f = it(); return falling() && !f.white && fell(); };

let renderer = null;
/** Who draws the game (jump.js is told). */
export const drawnBy = (r) => { renderer = r; };
/**
 * From the first moment until the first seconds of the game are over nobody asks for the programs of what is not to be seen (composer-preflight.js): the hall, the
 * weather on the canopy, houses for another height. They used to be asked for as the curtain went up, thirty of them, and that was the moment of the plunge.
 */
export const quiet = () => { const f = it(); return !!f && !f.lost && !f.still && (f.white ? now() - f.white < AFTER_MS : !f.gone); };
/** All that one sees has its program, and one's own cockpit too: the question the curtain itself asks (pace/mounts.jsx). Whoever comes and goes by himself, another type in the traffic, holds nobody back. */
function prepared(runtime) {
  const s = renderer?.__flyMainDraw?.preflight, seen = !s?.required || s.status === 'failed' || (!s.heldSeen && !s.initialPending && !s.postPending && !renderer.__flyPace?.left);
  return seen && runtime.cockpitPreparation?.status !== 'compiling';
}

/**
 * The world stands. While one still glides, the game draws itself behind the fall until three pictures in a row have come without a hang and all that one sees
 * is prepared. Then one plunges, and it rests until the cloud is white: the pictures of both go through one graphics process, and whatever holds up the
 * one holds up the other. Without a worker, or for somebody who wants no motion, the picture gives way softly.
 */
export function fallReady(runtime) {
  const f = it(); if (!f || f.asked) return; f.asked = now(); f.runtime = runtime;
  if (f.lost || f.still || !f.alive) { f.post({ ready: true }); document.documentElement.setAttribute('data-fall', 'gone'); setTimeout(end, 800); return; }
  window.addEventListener('sk-fall', hear); setTimeout(end, 20000);
  const calm = new Calm(), from = performance.now(); let seen = runtime.framesRendered, settled = false, since = from;
  const look = () => {
    if (f.gone) return; const t = performance.now(), n = runtime.framesRendered;
    if (n !== seen) { seen = n; settled = calm.picture(t); } if (!prepared(runtime)) since = t;
    if ((settled && t - since > QUIET_MS) || t - from > PATIENCE_MS) { f.ready = now(); f.left = { programs: (renderer?.info.programs ?? []).filter((p) => !p.isReady()).map((p) => p.name || p.type || 'program').slice(0, 12), of: renderer?.info.programs.length, seat: runtime.cockpitPreparation?.status, settled }; runtime.lastPictureUntil = Infinity; f.post({ ready: true }); } else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}
function hear({ detail }) { if (detail.dive) it().runtime.lastPictureUntil = detail.cloud - performance.timeOrigin; if (detail.over || detail.error) end(); }
/** Everything of it goes: a tenth of a gigabyte on the card. */
function end() {
  const f = it(); if (!f || f.gone) return; f.gone = true; f.over ||= now(); if (f.runtime) f.runtime.lastPictureUntil = 0; window.removeEventListener('sk-fall', hear); document.documentElement.removeAttribute('data-fall');
  const canvas = document.querySelector('#sk-fall canvas'); setTimeout(() => { f.worker?.postMessage({ stop: true }); setTimeout(() => f.worker?.terminate(), 300); canvas?.remove(); }, f.white && !f.lost ? 5000 : 0); // not in the first seconds of the game: a card needs a while to let go of it
  window.dispatchEvent(new CustomEvent('sk-fall', { detail: { gone: true } }));
}
/** Another place, chosen while one falls. */
export function fallTo(place) {
  const f = it(); if (!f || f.gone || f.asked || !place || !Number.isFinite(place.lat) || (Math.abs(place.lat - f.place.lat) < 1e-3 && Math.abs(place.lon - f.place.lon) < 1e-3)) return;
  f.place = { id: place.id, lat: place.lat, lon: place.lon, heading: place.title?.faceDeg ?? place.headingDeg ?? 0 }; f.post({ go: f.place });
}
/** The shot as the game's eye has it while it still comes down out of the cloud. */
export const lifted = (shot, down) => ({ ...shot, el: shot.el + ABOVE.el * down, dist: shot.dist * (1 + ABOVE.dist * down), fov: shot.fov + ABOVE.fov * down });
/** How the game will show itself when the cloud tears: its bearing, and its aircraft in the same place, the same size, the same bank and the same light. Told whenever it changes, until the cloud is white. */
export function fallLand(shot, { heading, bank, ft, light }) {
  const f = it(); if (!f || f.gone || f.white) return; const torn = lifted(shot, descent(WHITE_MS / OUT_MS)), h = (fov) => Math.tan((fov * Math.PI) / 360);
  const land = { heading, az: shot.az, el: torn.el, nx: shot.nx, ny: shot.ny, bank, ft, fov: torn.fov, fill: (shot.fill * shot.dist * h(shot.fov)) / (torn.dist * h(torn.fov)) }, key = [...Object.values(land), light?.sun?.[0] ?? 0, light?.sky?.[2] ?? 0].map((v) => Math.round(v * 20)).join();
  if (key === f.landKey) return; f.landKey = key; f.post({ land: { ...land, light: light?.sun && { sun: [...light.sun], sky: [...light.sky], ground: [...light.ground] } } });
}
/** How far the game's own eye still has to come down, 1..0; it slows down as it comes to rest. */
export function comingDown() { const f = it(); return waiting() ? 1 : f?.white && !f.still ? descent((now() - f.white) / OUT_MS) : 0; }

// How bright it is behind the words, in the cloud and out of it; once the game stands there word-ink.js measures it. They keep one ink.
let shade = 0;
if (FINISH_ARRIVAL_ON && globalThis.window) window.addEventListener('sk-fall', ({ detail: { bright } }) => { if (bright != null && Math.abs(bright - shade) > 0.04) document.documentElement.style.setProperty('--shade', (shade = bright).toFixed(2)); });

// The wind, from the first touch on.
let wind = null;
const silent = () => { try { return localStorage.getItem('fly-sound-on') === '0'; } catch { return false; } };
function touched() {
  if (!falling() || wind || silent()) return; try { wind = new Wind(); } catch { return; }
  let white = false; const f = it(), say = ({ detail }) => { if (detail.s != null) wind.hear(detail); if (detail.white && !white) { white = true; wind.thump(); } if (detail.over || detail.gone) { window.removeEventListener('sk-fall', say); wind.end(); } }; window.addEventListener('sk-fall', say); if (f.last?.s != null) wind.hear(f.last);
}
if (FINISH_ARRIVAL_ON && FINISH_ARRIVAL_CFG.sound && globalThis.window) for (const kind of ['pointerdown', 'keydown']) window.addEventListener(kind, touched, { once: true, capture: true });
