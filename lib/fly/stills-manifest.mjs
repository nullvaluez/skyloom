import { destinationById } from './destinations.js';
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

export function stillFor(destId, sunElDeg) {
  const stop = STILLS[destId];
  if (!stop?.day) return null;
  const { day, night } = stop;
  if (!night || !Number.isFinite(sunElDeg)) return day;
  return Math.abs(sunElDeg - night.sunElDeg) < Math.abs(sunElDeg - day.sunElDeg) ? night : day;
}
