/**
 * The thirteen's counterparts in the books. kt, m/s, m, kg, m2, N. m and S are those of the counterpart for the number next to them.
 * Where a number comes from: A a document of the maker, the operator or a flight test, read for this table; B another open source, read;
 * C known by heart and not looked up again.
 *
 *   vs, vs1    stall clean and ready to land      ref    approach          low, mach   top speed near the ground (kt) and up high
 *   climb      at sea level, m/s                  off    take-off run      stop        landing run
 *   stallM, offM, refM   the mass that number was for, where it is another one (the mark on a sailplane's dial knows no mass: ours)
 */
export const PUBLISHED = Object.freeze({
  fighter: { like: 'Su-35S', src: 'A KnAAPO table in Air Power Australia APA-2009-01', m: 25300, S: 62, T: 284400, low: 756, mach: 2.25, climb: 280, off: 425, stop: 650 },
  military: { like: 'Rafale C', src: 'A dassault-aviation.com, specifications', m: 14500, S: 45.7, low: 750, ref: 120, stop: 450 },
  'warbird-jet': { like: 'F-5E', src: 'B milavia.net, aerocorner.com', m: 7142, S: 17.28, T: 44400, mach: 1.63, climb: 175, off: 610, stop: 762 },
  f35: { like: 'F-35A', src: 'A af.mil and Lockheed Martin fact sheets', S: 42.7, mach: 1.6 },
  'warbird-prop': { like: 'P-51D', src: 'A test of 44-15342, June 1945; stall B', m: 4427, S: 21.8, low: 326, high: 384, climb: 18.3, vs: 88.6, vs1: 82.5, stallM: 4082, off: 361, offM: 4536, offSrc: 'C' },
  prop: { like: 'Cessna 172S', src: 'A pilot\'s handbook', m: 1157, S: 16.2, low: 126, vs: 53, vs1: 48, ref: 61, climb: 3.7, off: 293, stop: 175 },
  glider: { like: 'LS8-18', src: 'A flight manual, 2011; glide ratio B (ASG 29)', m: 525, S: 11.4, vs1: 43, ref: 48.6, refM: 428, glide: 50 },
  bizjet: { like: 'Falcon 2000LXS', src: 'A dassaultfalcon.com; climb B', m: 13200, S: 49, ref: 105, mach: 0.86, climb: 22.1 },
  airliner: { like: 'Boeing 787-8', src: 'A Boeing, approach speeds of 2016; Mach C', m: 172365, S: 361, ref: 145, mach: 0.9 },
  cargo: { like: 'Boeing 747-400', src: 'A Boeing, approach speeds of 2016; Mach C', m: 285764, S: 541, ref: 153, mach: 0.92 },
  'flying-wing': { like: 'B-2A', src: 'A af.mil fact sheet; approach C', m: 152634, S: 478 },
  c17: { like: 'C-17A', src: 'B skybrary.aero; A Boeing', m: 158000, S: 353, ref: 115, mach: 0.77 },
  concorde: { like: 'Concorde', src: 'A heritageconcorde.com', m: 111130, S: 358, ref: 162, mach: 2.04 },
});
