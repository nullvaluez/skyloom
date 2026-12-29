import { kmTo } from '../rocket/sites.js';

/**
 * Waters over which one may meet something. at: the middle, [lat, lon]; heading: where the fire boat steams, degrees; route: its track of 1,170 m
 * and what swims beside it is open water without a bridge; air: nobody lands, takes off or races through the lights.
 * scripts/finish/verify-encounters-sites.mjs proves both from the map. One is at home at the nearest only: no two within 26 km of one another.
 */
export const SITES = [
  { id: 'oshaughnessy', name: "O'Shaughnessy Reservoir", at: [40.17, -83.1289], heading: 0, route: true, air: true },
  { id: 'hudson', name: 'the Hudson off Battery Park City', at: [40.706, -74.0225], heading: 8, route: true, air: false },
  { id: 'chicago', name: 'the Chicago lakefront', at: [41.8862, -87.5852], heading: 0, route: true, air: true },
  { id: 'sanfrancisco', name: 'San Francisco Bay below Alcatraz', at: [37.8165, -122.425], heading: 80, route: true, air: true },
  { id: 'miami', name: 'Biscayne Bay off downtown Miami', at: [25.768, -80.1719], heading: 115, route: true, air: true },
  { id: 'hongkong', name: 'Victoria Harbour', at: [22.2898, 114.1673], heading: 105, route: false, air: true },
  { id: 'sydney', name: 'Rose Bay in Sydney Harbour', at: [-33.8642, 151.2622], heading: 25, route: false, air: true },
  { id: 'auckland', name: "Auckland's Waitemata Harbour", at: [-36.8359, 174.7637], heading: 115, route: false, air: true },
  { id: 'istanbul', name: 'the Bosphorus off the Golden Horn', at: [41.0166, 28.9936], heading: 165, route: false, air: true },
  { id: 'rio', name: 'the Lagoa in Rio', at: [-22.9772, -43.2047], heading: 0, route: false, air: true },
  { id: 'busan', name: 'Gwangalli Beach in Busan', at: [35.1482, 129.1243], heading: 0, route: false, air: true },
  { id: 'doha', name: 'Doha Bay', at: [25.3002, 51.5298], heading: 95, route: false, air: true },
];
/** Km from the middle within which its code is loaded; within which the lights are seen, and the boat: all of it, nothing any more. */
export const NEAR_KM = 13, SEEN = { lights: [8.5, 11.5], salute: [3.9, 5.5], parade: [3.9, 5.5] };
export const siteNear = (lat, lon) => { let best = null, near = NEAR_KM; for (const s of SITES) { const d = kmTo(s.at, lat, lon); if (d < near) { near = d; best = s; } } return best; };
export { kmTo };
/** ?meet=lights:92 on a page under review holds that second of it, whatever the hour; ?meet=lights:run lets it run, again and again. */
export const meetOf = (search) => { const [kind, at] = (new URLSearchParams(search).get('meet') ?? '').split(':'); return ['lights', 'parade', 'salute'].includes(kind) ? { kind, t: Number.isFinite(parseFloat(at)) ? parseFloat(at) : null } : null; };
