// Pitch range, exterior level, cabin attenuation and high-power voice.
// The recording, rather than an oscillator, provides the blade/engine pulses.
import { airlinerRows } from './finish/aircraft/airliners.js';
function bank(slug, pitch, range, level, cabin, load, kind = 'fan') {
  return Object.freeze({
    url: `/audio/immersive/${slug}-states.flac`,
    coreStart: 5.25, exhaustStart: 11.75, pitch, range, level, cabin, load, kind,
  });
}

const recordings = {
  fighter:        bank('vector',      .85, .28, 1.04, .52, 1.15, 'reheat'),
  bane:           bank('bane',       .70, .20,  .63, .43,  .69),
  shrike:         bank('shrike',       .87, .25, 1.12, .53, 1.26, 'reheat'),
  ...airlinerRows(({ voice: [slug, pitch, level] }) => bank(slug, pitch, .27, level, .36, .96)),
  military:       bank('talon',       .89, .24, 1.08, .51, 1.20, 'reheat'),
  'warbird-jet':  bank('dart',        .92, .31,  .96, .63, 1.04, 'reheat'),
  'warbird-prop': bank('mustang',     .70, .47,  .90, .67,  .88, 'piston'),
  prop:           bank('skylark',     .82, .36,  .79, .72,  .74, 'piston'),
  glider:         bank('whisper',     .76, .38,  .56, .78,  .61, 'airflow'),
  bizjet:         bank('meridian',    .85, .27,  .84, .38,  .76),
  airliner:       bank('stratoliner', .80, .28, 1.02, .35,  .94),
  cargo:          bank('leviathan',   .76, .25, 1.12, .38, 1.02),
  'flying-wing':  bank('umbra',       .74, .21,  .70, .45,  .72),
  c17:            bank('c17',         .82, .24, 1.10, .44, 1.06),
  concorde:       bank('concorde',    .80, .33, 1.12, .43, 1.26, 'reheat'),
};

export function flightRecording(id, original) {
  return original ?? recordings[id];
}
