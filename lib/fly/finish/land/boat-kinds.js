/** What the kinds of vessel are and how large, without three.js: workers read this too, and a worker that imports three dies in the built game. */
export const KIND = { ferry: 0, container: 1, tug: 2, sail: 3, yacht: 4, fast: 5, bulk: 6, harbour: 7 }; // the last two only lie at quays (ports.js)
/** length and beam (m), cruising speed (m/s), water it needs on either side (m). */
export const VESSELS = [
  { long: 94, beam: 21, speed: 8, room: 150 }, { long: 292, beam: 42, speed: 6.2, room: 420 }, { long: 122, beam: 18, speed: 4, room: 170 },
  { long: 13, beam: 4, speed: 2.9, room: 110 }, { long: 28, beam: 6.6, speed: 10.5, room: 120 }, { long: 27, beam: 8.4, speed: 13, room: 130 },
  { long: 190, beam: 32, speed: 0, room: 1e9 }, { long: 29, beam: 10, speed: 0, room: 1e9 },
];
