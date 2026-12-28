/**
 * How one gets out of each aircraft, and when one may. Written by art/finish/foot/exits/build.mjs: read, neighbour, reckoned or ours says the end of every line; the pages stand in facts.json there.
 *   way     'cockpit' over the side, 'mustang' on one's back, 'cessna' off the step, 'glider' over the rim, 'liner' a cabin door, 'stairs' one that falls open, 'ramp', 'hatch' in the floor; seat: there is one that flies
 *   move    how door or canopy goes; door: m wide, high
 *   open    kt it may be opened at; leaves: kt the aircraft slows to; top: ft over the sea, least: ft over the ground
 *   psi     the air in the cabin at most over that outside; cabin: ft it feels like at cruise
 *   db      closed, open; hz: how the cabin hums with the door open, how the torn air rolls over the opening; blow: g the wind meets one with
 */
export const TABLE = Object.freeze({
  fighter: { way: 'cockpit', move: 'lifts', seat: 1, open: 250, leaves: 139, top: 50000, least: 250, psi: 5, cabin: 8000, door: [1.15, 0.72], eng: 'ab', db: [102, 117], hz: [57, 23.7], blow: 2.4 }, // F-15C/E Eagle, ACES II seat | open ours | leaves read 0 to 600 | psi read | door ours | closed dB ours | open dB, Hz, blow reckoned
  military: { way: 'cockpit', move: 'lifts', seat: 1, open: 250, leaves: 138, top: 50000, least: 250, psi: 5, cabin: 8000, door: [1.15, 0.72], eng: 'ab', db: [102, 117], hz: [56.6, 23.6], blow: 2.3 }, // F-16C, ACES II seat, bubble canopy | open ours | leaves read 0 to 600 | psi read | door ours | closed dB ours | open dB, Hz, blow reckoned
  'warbird-jet': { way: 'cockpit', move: 'slides', seat: 1, open: 250, leaves: 150, top: 50000, least: 250, psi: 5, cabin: 7000, door: [1.15, 0.72], eng: 'ab', db: [102, 119], hz: [61, 25.4], blow: 2.7 }, // A-4 Skyhawk (Escapac seat) and MiG-21 (KM-1 seat) | open ours | leaves read 0 to 225 | psi neighbour | door ours | closed dB ours | open dB, Hz, blow reckoned
  'warbird-prop': { way: 'mustang', move: 'slides', open: 130, leaves: 110, top: 14000, least: 500, psi: 0, cabin: 7000, door: [1.15, 0.72], eng: 'prop', db: [102, 111], hz: [46.1, 19.2], blow: 1.5 }, // P-51D Mustang | open read | leaves ours | psi neighbour | door ours | closed dB ours | open dB, Hz, blow reckoned
  prop: { way: 'cessna', move: 'wing', open: 78, leaves: 74, top: 14000, least: 700, psi: 0, cabin: 7000, door: [0.92, 0.98], eng: 'prop', db: [90, 102], hz: [29.2, 16.6], blow: 0.7 }, // Cessna 172 / Cessna 182 jump aircraft | open ours | leaves read 70 to 78 | psi read | door ours | closed dB ours | open dB, Hz, blow reckoned
  glider: { way: 'glider', move: 'gone', open: 108, leaves: 55, top: 14000, least: 660, psi: 0, cabin: 7000, door: [1.5, 0.6], eng: 'none', db: [66, 95], hz: [18.5, 7.7], blow: 0.4 }, // Modern single-seat sailplane (Discus, LS4; tests made on an LS4 cockpit) | open ours | leaves ours | psi read | door ours | closed dB ours | open dB, Hz, blow reckoned
  bizjet: { way: 'stairs', move: 'falls', open: 178, leaves: 130, top: 14000, least: 700, psi: 10.7, cabin: 4100, door: [0.86, 1.83], eng: 'fan', db: [62, 115], hz: [11.1, 29.9], blow: 2.1 }, // Gulfstream G650 | open ours | leaves ours | psi read | door ours | closed dB ours | open dB, Hz, blow reckoned
  airliner: { way: 'liner', move: 'up', open: 178, leaves: 167, top: 14000, least: 700, psi: 8.6, cabin: 7000, door: [1.07, 1.83], eng: 'fan', db: [74, 121], hz: [2.7, 30], blow: 3.4 }, // Boeing 767-300 | open ours | leaves ours | psi read | door read | closed dB ours | open dB, Hz, blow reckoned
  cargo: { way: 'liner', move: 'swings', open: 178, leaves: 170, top: 14000, least: 700, psi: 8.6, cabin: 7000, door: [1.07, 1.93], eng: 'fan', db: [74, 122], hz: [2.7, 30.5], blow: 3.5 }, // Boeing 747 freighter | open ours | leaves ours | psi neighbour | door ours | closed dB ours | open dB, Hz, blow reckoned
  'flying-wing': { way: 'hatch', move: 'floor', seat: 1, open: 250, leaves: 170, top: 14000, least: 500, psi: 5, cabin: 7000, door: [0.75, 0.95], eng: 'fan', db: [82, 122], hz: [16.9, 43.5], blow: 3.5 }, // B-2A Spirit | open ours | leaves read 0 to 600 | psi neighbour | door ours | closed dB ours | open dB, Hz, blow reckoned
  f35: { way: 'cockpit', move: 'nose', seat: 1, open: 250, leaves: 154, top: 50000, least: 250, psi: 5, cabin: 7000, door: [1.15, 0.72], eng: 'ab', db: [102, 119], hz: [62.4, 26], blow: 2.9 }, // F-35A, Martin-Baker US16E (Mk16 family) seat | open ours | leaves read 0 to 600 | psi neighbour | door ours | closed dB ours | open dB, Hz, blow reckoned
  c17: { way: 'ramp', move: 'ramp', open: 180, leaves: 130, top: 25000, least: 500, psi: 8.6, cabin: 7000, door: [5.5, 3.8], eng: 'fan', db: [97, 115], hz: [4.9, 6.8], blow: 2.1 }, // C-17A Globemaster III | open ours | leaves read 127 to 133 | psi neighbour | door ours | closed dB ours | open dB, Hz, blow reckoned
  concorde: { way: 'liner', move: 'out', open: 195, leaves: 190, top: 14000, least: 700, psi: 10.7, cabin: 5500, door: [0.76, 1.67], eng: 'ab', db: [74, 124], hz: [4.7, 47.2], blow: 4.4 }, // Aerospatiale/BAC Concorde | open ours | leaves ours | psi read | door read | closed dB ours | open dB, Hz, blow reckoned
  bane: { way: 'hatch', move: 'slide', open: 250, leaves: 200, top: 14000, least: 500, psi: 5, cabin: 7000, door: [0.8, 1.3], eng: 'fan', db: [82, 125], hz: [14.9, 46.9], blow: 4.9 }, // Invented 2060 flying-wing bomber; sisters B-2A, Avro Vulcan / Handley Page Victor rear crew, B-52 lower deck | open read | leaves read 200 to 250 | psi neighbour | door ours | closed dB ours | open dB, Hz, blow reckoned
  shrike: { way: 'cockpit', move: 'lifts', seat: 1, open: 250, leaves: 156, top: 50000, least: 250, psi: 5, cabin: 7000, door: [1.15, 0.72], eng: 'ab', db: [102, 119], hz: [63.1, 26.3], blow: 3 }, // F-22A (sister of an invented twin-engine stealth fighter), ACES II seat, one-piece canopy | open ours | leaves read 0 to 600 | psi neighbour | door ours | closed dB ours | open dB, Hz, blow reckoned
  a220: { way: 'liner', move: 'out', open: 178, leaves: 150, top: 14000, least: 700, psi: 8.6, cabin: 7000, door: [0.86, 1.83], eng: 'fan', db: [74, 119], hz: [4.8, 34], blow: 2.7 }, // Airbus A220-300 | open ours | leaves ours | psi neighbour | door ours | closed dB ours | open dB, Hz, blow reckoned
  a320: { way: 'liner', move: 'out', open: 178, leaves: 152, top: 14000, least: 700, psi: 8.6, cabin: 7000, door: [0.81, 1.85], eng: 'fan', db: [82, 119], hz: [4.6, 36.5], blow: 2.8 }, // Airbus A320neo | open ours | leaves ours | psi read | door read | closed dB read | open dB, Hz, blow reckoned
  a330: { way: 'liner', move: 'out', open: 178, leaves: 158, top: 14000, least: 700, psi: 9.25, cabin: 8000, door: [1.07, 1.83], eng: 'fan', db: [71.3, 120], hz: [2.7, 28.6], blow: 3 }, // Airbus A330-900 | open ours | leaves ours | psi read | door read | closed dB read | open dB, Hz, blow reckoned
  a350: { way: 'liner', move: 'out', open: 178, leaves: 160, top: 14000, least: 700, psi: 9.4, cabin: 6000, door: [1.07, 1.83], eng: 'fan', db: [74.9, 120], hz: [2.5, 28.9], blow: 3.1 }, // Airbus A350-900 | open ours | leaves ours | psi read | door read | closed dB read | open dB, Hz, blow reckoned
  b737: { way: 'liner', move: 'swings', open: 178, leaves: 163, top: 14000, least: 700, psi: 9.1, cabin: 7000, door: [0.86, 1.83], eng: 'fan', db: [74, 121], hz: [4.7, 36.5], blow: 3.2 }, // Boeing 737 MAX 8 | open ours | leaves ours | psi read | door ours | closed dB ours | open dB, Hz, blow reckoned
  b757: { way: 'liner', move: 'out', open: 178, leaves: 152, top: 14000, least: 700, psi: 8.6, cabin: 7000, door: [0.86, 1.83], eng: 'fan', db: [74, 119], hz: [4.3, 34.4], blow: 2.8 }, // Boeing 757-200 | open ours | leaves ours | psi neighbour | door ours | closed dB ours | open dB, Hz, blow reckoned
  b767: { way: 'liner', move: 'up', open: 178, leaves: 158, top: 14000, least: 700, psi: 8.6, cabin: 7000, door: [1.07, 1.83], eng: 'fan', db: [74, 120], hz: [3.2, 28.6], blow: 3 }, // Boeing 767-300ER | open ours | leaves ours | psi read | door read | closed dB ours | open dB, Hz, blow reckoned
  b777: { way: 'liner', move: 'out', open: 178, leaves: 170, top: 14000, least: 700, psi: 9.1, cabin: 8000, door: [1.07, 1.83], eng: 'fan', db: [74.1, 122], hz: [2.3, 30.5], blow: 3.5 }, // Boeing 777-300ER | open ours | leaves ours | psi read | door read | closed dB read | open dB, Hz, blow reckoned
  b787: { way: 'liner', move: 'out', open: 178, leaves: 165, top: 14000, least: 700, psi: 9.4, cabin: 6000, door: [1.07, 1.83], eng: 'fan', db: [72.7, 121], hz: [2.6, 29.7], blow: 3.3 }, // Boeing 787-9 | open ours | leaves ours | psi read | door read | closed dB read | open dB, Hz, blow reckoned
  business: { way: 'stairs', move: 'falls', open: 178, leaves: 141, top: 14000, least: 700, psi: 8.8, cabin: 7000, door: [0.86, 1.83], eng: 'fan', db: [62, 117], hz: [10.1, 32.1], blow: 2.4 }, // Bombardier Challenger 650 | open ours | leaves ours | psi read | door ours | closed dB ours | open dB, Hz, blow reckoned
  crj: { way: 'stairs', move: 'falls', open: 178, leaves: 158, top: 14000, least: 700, psi: 8.7, cabin: 7000, door: [0.91, 1.78], eng: 'fan', db: [62, 120], hz: [6.9, 33.6], blow: 3 }, // Bombardier CRJ900 | open ours | leaves read 122 to 178 | psi read | door read | closed dB ours | open dB, Hz, blow reckoned
  ejet: { way: 'liner', move: 'out', open: 178, leaves: 148, top: 14000, least: 700, psi: 8.6, cabin: 7000, door: [0.86, 1.83], eng: 'fan', db: [74, 118], hz: [6.1, 33.6], blow: 2.7 }, // Embraer E190-E2 | open ours | leaves ours | psi neighbour | door ours | closed dB ours | open dB, Hz, blow reckoned
});
export const rowOf = (id) => TABLE[id] ?? TABLE.fighter;
/** Where the door is painted on the model, body metres: [half the hull's width at its sill, y of the sill, z of its middle, width, height]; hull: the circle it stands in, its radius and how high over the sill its middle is. */
export const PLACES = Object.freeze({
  bizjet: { door: [0.891,-0.78,-5.05, 0.8, 1.56], hull: [1.492, 0.778] },
  airliner: { door: [2.776,-0.62,-21.05, 1.06, 1.88], hull: [2.476, 0.555] },
  cargo: { door: [3.189,-0.55,-25.795, 1.07, 1.95], hull: [4.929, 0.634] },
  concorde: { door: [1.204,-0.72,-20.56, 0.8, 1.64], hull: [2.019, 0.506] },
  a220: { door: [1.719,-0.685,-15.355, 0.83, 1.88], hull: [1.771, 0.655] },
  a320: { door: [1.869,-0.662,-14.235, 0.81, 1.88], hull: [2.497, 0.682] },
  a330: { door: [2.781,-0.33,-25.83, 1.07, 1.88], hull: [3.462, 0.211] },
  a350: { door: [2.922,-0.359,-27.001, 1.07, 1.88], hull: [3.131, 0.359] },
  b737: { door: [1.747,-0.682,-16.185, 0.86, 1.88], hull: [2.384, 0.658] },
  b757: { door: [1.73,-0.682,-19.76, 0.86, 1.88], hull: [2.184, 0.695] },
  b767: { door: [2.415,-0.471,-22.47, 1.07, 1.88], hull: [3.003, 0.43] },
  b777: { door: [3.057,-0.345,-30.029, 1.07, 1.88], hull: [4.511, 0.184] },
  b787: { door: [2.783,-0.374,-25.505, 1.07, 1.88], hull: [2.722, 0.314] },
  business: { door: [1.018,-0.7,-7.86, 0.72, 1.554], hull: [1.523, 0.679] },
  crj: { door: [1.104,-0.793,-15.1, 0.8, 1.749], hull: [1.653, 0.798] },
  ejet: { door: [1.438,-0.503,-14.72, 0.8, 1.88], hull: [2.077, 0.497] },
});
