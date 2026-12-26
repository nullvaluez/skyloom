import { useEffect, useState } from 'react';
import { sunClimbs } from '../../stills-manifest.mjs';
import { photoCamera } from '../image/shutter.js';
import { hoursAhead, sinceMidnight } from '../newyear/when.js';
import { FRESH_MS } from './own-still-age.js';

/**
 * The title opens on one's OWN photograph: the last picture this PC drew of the place, with the aircraft one flies over it, in
 * the very pose in which its live title begins. It is on the screen before anything of the game is loaded, also over places
 * nobody has taken a picture of (one's own town). Kept in the browser's cache, on this PC only; the newest few places, each at
 * up to three heights of the sun.
 */
const STORE = 'skyloom-own-stills-1', INDEX = 'fly-own-stills-v1', MOST = 24, WIDE = 3840;
const clock = () => globalThis.window?.__flySunOverride ?? Date.now();
const read = () => { try { const list = JSON.parse(localStorage.getItem(INDEX)); return Array.isArray(list) ? list : []; } catch { return []; } };
const write = (list) => { try { localStorage.setItem(INDEX, JSON.stringify(list)); } catch { /* a full or closed store: the shipped picture then */ } };

/** Two suns under which a place looks the same. High up and deep below the edge of the world a few degrees change little. */
const alike = (a, b) => Math.abs(Math.max(-14, Math.min(22, a)) - Math.max(-14, Math.min(22, b))) <= 5;

/** One start of the title and another, a kilometre or two apart, are the same place. */
const near = (a, b) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180)) * 111.3 < 2;

/** What is kept of this place under this sun, of this season, with this aircraft, for a screen of this shape; null: nothing that would do. first-paint.js asks the same in its own words. Pure. */
export function pick(list, { lat, lon, el, craft, aspect, climbs = false, now }) {
  const fits = list.filter((e) => near(e, { lat, lon }) && Math.abs(now - e.at) < FRESH_MS && e.craft === craft && e.aspect >= aspect * 0.98 && Number.isFinite(el) && alike(e.el, el) && (Math.abs(el) > 15 || !!e.climbs === climbs));
  return fits.sort((a, b) => Math.abs(a.el - el) - Math.abs(b.el - el))[0] ?? null;
}
/** The list with one more picture in it, and what has to go for it. Pure. */
export function added(list, entry) {
  const gone = list.filter((e) => e.url === entry.url || (near(e, entry) && e.craft === entry.craft && alike(e.el, entry.el) && !!e.climbs === !!entry.climbs)), kept = [entry, ...list.filter((e) => !gone.includes(e))];
  return { list: kept.slice(0, MOST), gone: [...gone, ...kept.slice(MOST)].filter((e) => e.url !== entry.url) };
}

/** Whether a photograph of the place, one's own or ours, stands on the title: only then may the world take its time behind it. */
export const wall = { photo: false };
const PATIENCE_MS = 75000;
/** For how long the title goes on without its live world, ms. waits: somebody has chosen where to go. */
export const patience = (capMs, waits) => (wall.photo && !waits ? PATIENCE_MS : capMs);

/** The photograph for the title: null when there is none, { blur } while it is being fetched, then { src, blur }. */
export function useOwnStill(at, el, craft, place) {
  // Read once for every stop of the tour: a picture that is taken while the live world stands there is for the next time one comes, and the one it replaces is gone by then.
  const first = globalThis.window?.__flyFirstPhoto; // what first-paint.js has put on the screen stays at hand for as long as the page lives
  const stop = [place, craft].join('/'), [kept, setKept] = useState(() => { const list = read(); return { stop, list, first: list.find((e) => e.url === first?.url) }; });
  if (kept.stop !== stop) setKept({ ...kept, stop, list: read() });
  const [fetched, setSrc] = useState({}), ask = Number.isFinite(at?.lat) && Number.isFinite(at.lon) ? { lat: at.lat, lon: at.lon, el, craft, climbs: sunClimbs(at), aspect: window.innerWidth / Math.max(1, window.innerHeight), now: clock() } : null;
  // What hangs there goes on hanging while it is right: the same place is called by another name when the tour has arrived.
  const found = ask && (pick([fetched.entry, kept.first].filter(Boolean), ask) ?? pick(kept.list, ask)), url = found?.url;
  const src = url && first?.url === url ? first : fetched;
  useEffect(() => {
    if (!url || window.__flyFirstPhoto?.url === url) return undefined;
    let live = true, made = null;
    globalThis.caches?.open(STORE).then((c) => c.match(url)).then((r) => r?.blob()).then((blob) => { if (!live) return; made = blob && URL.createObjectURL(blob); setSrc({ url, src: made ?? null, entry: made ? found : null }); }, () => live && setSrc({ url, src: null }));
    return () => { live = false; setSrc({}); if (made) setTimeout(() => URL.revokeObjectURL(made), 4000); };
  }, [url]); // eslint-disable-line react-hooks/exhaustive-deps -- the address says which one it is
  if (!found || !globalThis.caches) return null;
  return src.url !== url ? { blur: found.blur } : src.src ? { src: src.src, blur: found.blur } : null;
}

const taken = new Map();
/** The live title stands in its first pose, whole: keep the next picture of it. Asked in every frame, does it once a visit for a place, an aircraft and a light. */
export function keepOwnStill({ id, lat, lon, el, craft, ship }) { // ship: the id of the aircraft, craft: its name
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !craft || !Number.isFinite(el) || !globalThis.caches || !globalThis.OffscreenCanvas || photoCamera.snap) return;
  const now = clock(), year = sinceMidnight(now, hoursAhead(lat, lon, now)); if (year > -1800 && year < 3600) return; // the shells of the night of the year would stand over the place on any evening after
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}/${craft}`, last = taken.get(key); if (last != null && alike(last, el)) return;
  taken.set(key, el);
  photoCamera.snap = (canvas) => {
    const aspect = canvas.width / canvas.height;
    createImageBitmap(canvas).then((picture) => {
      const worker = new Worker(new URL('./own-still.worker.js', import.meta.url), { type: 'module' }), url = `/own-still/${encodeURIComponent(key)}/${Date.now()}`;
      worker.onmessage = ({ data }) => {
        worker.terminate(); if (!data.blur) return;
        const { list, gone } = added(read(), { id, lat, lon, el: Math.round(el * 10) / 10, climbs: sunClimbs({ lat, lon }), at: now, craft, ship, aspect, url, blur: data.blur }); write(list);
        caches.open(STORE).then((c) => gone.forEach((e) => c.delete(e.url)));
      };
      worker.onerror = () => worker.terminate();
      worker.postMessage({ picture, width: Math.min(WIDE, canvas.width), store: STORE, url }, [picture]);
    }).catch(() => { /* the shipped picture then */ });
  };
}
