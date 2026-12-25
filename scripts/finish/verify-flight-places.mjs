/** Every place sounds like itself (lib/fly/finish/atlas/sound.js, flight/audio/places.js): what one hears belongs there, to that season and hour; and all of it is a sound we made. */
import { readFileSync, existsSync } from 'node:fs';
import { imp } from './fixtures/flight-stage.mjs';

const { factsOf, placeOf } = await imp('finish/atlas/index.js');
const { SOUND } = await imp('finish/atlas/sound.js');
const { bedsOf, callsOf, nearness, strokes } = await imp('finish/flight/audio/places.js');
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; process.exitCode = bad ? 1 : 0; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && `: ${detail}`}`); };
const dir = new URL('../../public/finish/flight/audio/', import.meta.url);
const table = JSON.parse(readFileSync(new URL('places.json', dir), 'utf8'));
const LAND = { water: 0, shore: 0, salt: 0, wood: 0, field: 0.8, town: 0.05, dense: 0, waterSide: 0, townSide: 0, warm: 15, day: 1, wind: 4, hour: 13 };
const heard = (lat, lon, more) => {
  const here = { ...LAND, ...more, facts: factsOf(SOUND, placeOf(lat, lon)) };
  const beds = Object.entries(bedsOf(here)).filter(([, v]) => v > 0.12).map(([k]) => k);
  const calls = callsOf(here);
  return { beds, calls, facts: here.facts };
};
const names = new Set(Object.values(SOUND).flatMap((f) => ['open', 'wood', 'night', 'summer'].map((k) => f[k])).filter(Boolean).concat('surf', 'city', 'dawn'));
check('every bed is there', [...names].every((n) => table.loops[n] && existsSync(new URL(`place-${n}.ogg`, dir))), [...names].join(' '));
const voices = new Set(Object.values(SOUND).flatMap((f) => ['bell', 'dusk', 'train', 'siren', 'farm', 'wild'].map((k) => f[k])).filter(Boolean).concat('gull-1', 'gull-2', 'gull-3', 'honk-1', 'honk-2', 'honk-3', 'dog', 'dog-big', 'rooster', 'owl', 'ship', 'tram'));
check('every voice is there', [...voices].every((n) => table.cues[n]?.sec > 0), `${voices.size}`);
const COAST = { water: 0.5, shore: 1, salt: 1, field: 0.3 };
const TEN = [
  ['a beach in Sydney at noon', heard(-33.89, 151.28, { ...COAST, town: 0.4, warm: 25 }), (h) => h.beds.includes('surf') && h.calls.gull > 4],
  ['the Amazon at noon', heard(-3.5, -62, { wood: 0.9, field: 0, town: 0, warm: 29 }), (h) => h.beds.includes('jungle') && !h.beds.includes('birds')],
  ['Provence on a hot day', heard(43.7, 5.4, { warm: 30 }), (h) => h.beds.includes('cicadas') && h.facts.bell === 'bell-campanile'],
  ['the Alps in June', heard(46.6, 8.0, { warm: 14 }), (h) => h.facts.farm === 'cowbells' && h.calls.farm > 1 && h.facts.train === 'train-eu'],
  ['the Sahara', heard(24, 10, { field: 0, town: 0, warm: 33, wind: 9 }), (h) => h.beds.join() === 'dunes' && h.calls.farm === 0],
  ['Manhattan', heard(40.755, -73.985, { town: 1, dense: 1, field: 0 }), (h) => h.beds.join() === 'city' && h.calls.honk > 8 && h.calls.siren > 1],
  ['Mumbai', heard(19.05, 72.85, { town: 1, dense: 0.9, field: 0, warm: 31 }), (h) => h.calls.honk > 14],
  ['Kyoto in August', heard(35.0, 135.77, { warm: 32, wood: 0.4 }), (h) => h.beds.includes('semi') && h.facts.dusk === 'bell-temple' && h.facts.siren === 'siren-rise'],
  ['a rice plain in Bengal by night', heard(23.5, 90, { day: 0, hour: 22, warm: 26 }), (h) => h.beds.includes('frogs')],
  ['the Yukon by night in winter', heard(63.5, -136, { day: 0, hour: 23, warm: -20, wood: 0.7, town: 0, field: 0.2 }), (h) => h.beds.join() === 'firs' && h.calls.wild > 0.1],
];
for (const [name, h, ok] of TEN) check(name, ok(h), `${h.beds.join(' ')}; a minute: ${Object.entries(h.calls).filter(([, v]) => v > 0.05).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')}`);
const alike = TEN.map(([, h]) => `${h.beds}|${h.facts.train}|${h.facts.siren}|${Math.round(h.calls.honk)}`);
check('no two of the ten sound alike', new Set(alike).size === TEN.length);
const winter = heard(40, -83, { warm: -2 });
check('nothing sings in the frost of Ohio', !winter.beds.includes('birds') && winter.calls.farm < 0.1, winter.beds.join(' ') || 'silence');
check('at two hundred feet nearly all of it, at three thousand a little, at nine nothing', nearness(60) > 0.8 && nearness(900) < 0.15 && nearness(2700) === 0);
check('the bell counts to twelve', strokes(12.001) === 12 && strokes(13.001) === 1 && strokes(0.001) === 12 && strokes(19.004) === 7);
