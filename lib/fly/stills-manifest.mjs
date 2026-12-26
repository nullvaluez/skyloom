import { destinationById } from './destinations.js';
import { computeSun } from './sun-model.js';
import captures from '../../public/stills/manifest.json' with { type: 'json' };

// The original captures are a single 1280px WebP each. Keep the title tour
// and the shell on the same URLs until the matched orbit captures replace them.
export const TOUR_POSTERS = Object.freeze({
  'grand-canyon': '/adventures/canyon-discovery.webp',
  manhattan: '/adventures/manhattan-skyline.webp',
  'swiss-alps': '/adventures/alpine-valley.webp',
  sydney: '/adventures/sydney-harbour.webp',
  yosemite: '/adventures/yosemite-valley.webp',
  napali: '/adventures/napali-coast.webp',
});

// 12 x 7 previews of the credited images in public/adventures/README.md.
const previews = {
  'grand-canyon': 'UklGRjYAAABXRUJQVlA4ICoAAACwAQCdASoMAAcAAsBMJZwCdAEOurkAAOFVugRdNb4NUFEyYckfmQ4AAAA=',
  manhattan: 'UklGRjQAAABXRUJQVlA4ICgAAADQAQCdASoMAAcAAsBMJZwC7AEOuwXvAADh2TeZxncw2YYgrEb+yAAA',
  'swiss-alps': 'UklGRjoAAABXRUJQVlA4IC4AAADQAQCdASoMAAcAAsBMJQBOgCHantzPAADN3EWK/dDG7GVdTYEE5YW0XOORAAAA',
  sydney: 'UklGRjYAAABXRUJQVlA4ICoAAADQAQCdASoMAAcAAsBMJQBOgCPa/LkEgAD99fXgr1RWu25NeKZhXrTEwAA=',
  yosemite: 'UklGRjgAAABXRUJQVlA4ICwAAACwAQCdASoMAAcAAsBMJQBOgCHMsJzkAPi0Pzj6e3XI0zgZ0eMcSXdkii8AAA==',
  napali: 'UklGRjgAAABXRUJQVlA4ICwAAACwAQCdASoMAAcAAsBMJZwAAlJy+XAAAPzVyOnzYUMW5S4QoZrLZ7+Zu9HgAA==',
};
const credit = 'Imagery © Esri, Maxar, Earthstar Geographics · © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium · Terrain © Esri · Flight data © adsb.lol';

function seed(id, url) {
  const { lat, lon, title, headingDeg } = destinationById(id);
  return {
    src: { 640: url, 1280: url, 1920: url },
    blur: 'data:image/webp;base64,' + previews[id],
    credit,
    // Target orbit only. The adventure shutter recorded neither sun nor build.
    pose: { lat, lon, ...title, angleDeg: (headingDeg + 180) % 360, fovDeg: 52, pitchDeg: 16 },
    sunElDeg: null,
    buildId: null,
  };
}

export const STILLS = Object.freeze({
  ...Object.fromEntries(Object.entries(TOUR_POSTERS).map(([id, url]) => [id, { day: seed(id, url) }])),
  ...captures,
});

/** The pictures of a place, each taken at another height of the sun. */
export const hoursOf = (destId) => Object.values(STILLS[destId] ?? {}).filter((s) => s.src);
/** Does the sun climb there now? A low one stands on the other side of the picture in the morning than in the evening. */
export function sunClimbs({ lat, lon }, now = globalThis.window?.__flySunOverride ?? Date.now()) {
  return computeSun(lon, lat, now + 600000).sinEl > computeSun(lon, lat, now).sinEl;
}
/** The one whose sun stood nearest to this one, and on the same side of the sky while it is low. */
export function stillFor(destId, sunElDeg, now) {
  const all = hoursOf(destId);
  if (!Number.isFinite(sunElDeg)) return STILLS[destId]?.day ?? null;
  const low = sunElDeg > -9 && sunElDeg < 15, climbs = low && all.some((s) => s.climbs) && sunClimbs(destinationById(destId), now), off = (s) => Math.abs(sunElDeg - s.sunElDeg) + (low && !!s.climbs !== climbs ? 7 : 0);
  return all.reduce((best, s) => (best && off(best) <= off(s) ? best : s), null);
}
/** For an img or a preload: the files by width, and how wide the picture is laid out where it covers the screen. A wide one (3840) is wider than most. */
export const srcSetOf = (files) => Object.entries(files).map(([w, url]) => `${url} ${w}w`).join(', ');
export const sizesOf = (still) => (still.avif?.[3840] ? 'max(100vw, 356vh)' : '100vw');
