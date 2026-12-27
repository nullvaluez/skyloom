/** Where they fly from. pad: under the engines; home: where the first stage comes down; deck: how high the pad stands over the sea (m); near, far: km within which the count begins, and within which it is all there. */
export const SITES = [
  { id: 'cape', name: 'Cape Canaveral', pad: [28.6083, -80.6041], home: [28.4858, -80.5444], deck: 14.6, near: 15, far: 60 },
];
const R = 6371, RAD = Math.PI / 180;
export const kmTo = ([lat, lon], a, b) => { const y = (a - lat) * RAD, x = (b - lon) * RAD * Math.cos(lat * RAD); return R * Math.hypot(x, y); };
export const siteNear = (lat, lon) => SITES.find((s) => kmTo(s.pad, lat, lon) < s.far) ?? null;
/** Seconds of the count when somebody comes, and from one launch to the next. */
export const COUNT_S = 75, ROUND_S = 480;
/** ?launch=-5 on a page under review: the count stands there when one arrives. */
export const launchOf = (search) => { const v = new URLSearchParams(search).get('launch'); return v === null || !Number.isFinite(+v) ? null : +v; };
