import { clamp, smooth } from '../core.js';

/**
 * The land one flies over, heard from the air: beds that lie over it (surf, leaves, a jungle, crickets, the hum of a town) and
 * voices out of it (gulls, bells at the full hour, horns, a train far off). `here` says what is round the ear (../place-ear.js) and
 * what the atlas tells of the region; the lower and slower, the more of it. Everything lies behind the engine and the canopy.
 */
const MIX = { bed: 0.62, voice: 0.8, town: 0.9 };
const SOUND = 340; // m/s
const BELL = { 'bell-church': 2.5, 'bell-campanile': 1.7 }; // s from stroke to stroke
/** How much of the land one hears from so high up, m. */
export const nearness = (h) => (1 / (1 + (Math.max(0, h) / 210) ** 1.4)) * (1 - smooth(900, 1700, h));

/** Which beds lie over this place now: { name: 0..1 }. Pure. */
export function bedsOf(here, out = {}) {
  const { facts: f, water, shore, salt, wood, town, dense, warm, day, wind, hour } = here;
  for (const name in out) out[name] = 0;
  if (!f) return out;
  const put = (name, v) => { if (name && v > 0) out[name] = Math.max(out[name] ?? 0, Math.min(1, v)); };
  put('surf', (salt * (0.95 * shore + 0.3 * smooth(0.8, 1, water)) * (0.75 + 0.5 * smooth(3, 13, wind)) + (1 - salt) * 0.1 * shore) * (1 - 0.85 * (here.breakers ?? 0)));
  const land = 1 - water;
  const alive = smooth(2, 9, warm); // in the cold nothing sings
  const windy = 0.25 + 0.75 * smooth(2, 12, wind);
  const hot = f.summer ? smooth(19, 25, warm) : 0;
  const dawn = smooth(1.6, 0.4, Math.abs(hour - 6.4)) * (1 - hot);
  put(f.wood, wood * (f.wood === 'jungle' ? 0.35 + 0.65 * day : windy));
  const open = land * (1 - 0.85 * town) * (1 - dense) * (1 - 0.7 * wood);
  put(f.open, open * (f.open === 'dunes' ? windy : 0.8 * alive * day * (1 - hot) * (1 - dawn)));
  if (f.open && f.open !== 'dunes') {
    put('dawn', open * alive * dawn * smooth(0.02, 0.4, day + 0.4 * dawn));
    put('dunes', open * 0.4 * smooth(7, 16, wind));
  }
  put(f.summer, (open + 0.7 * wood) * hot * day);
  put(f.night, f.night === 'dunes' ? open * windy : (open + 0.8 * wood) * (1 - day) * smooth(11, 17, warm));
  const awake = Math.max(day, smooth(17, 19, hour) * smooth(24, 22, hour));
  put('city', land * town * (0.45 + 0.55 * dense) * (0.55 + 0.45 * awake) * MIX.town);
  return out;
}

/** How often a minute each voice is heard here. Pure. */
export function callsOf(here, out = {}) {
  const { facts: f, shore, salt, wood, field, town, dense, warm, day, hour } = here;
  for (const name in out) out[name] = 0;
  if (!f) return out;
  const homes = town * (1 - dense);
  out.gull = 9 * salt * shore * day;
  out.honk = f.honks * dense * (0.35 + 0.65 * day);
  out.siren = f.sirens * dense;
  out.dog = 1.6 * homes;
  out.rooster = 1.8 * smooth(1.6, 0.3, Math.abs(hour - 6.2)) * homes * smooth(0.05, 0.3, field);
  out.farm = f.farm ? 2.2 * field * (1 - town) * day * smooth(1, 9, warm) : 0;
  out.owl = f.wood === 'jungle' ? 0 : 0.9 * wood * (1 - day) * (1 - dense);
  out.wild = f.wild ? 0.35 * (1 - day) * (1 - smooth(0, 0.1, town)) * Math.max(wood, field) : 0;
  out.train = f.train ? 0.4 * smooth(0.05, 0.4, town) * (1 - 0.6 * dense) : 0;
  out.ship = 0.45 * salt * shore * smooth(0.1, 0.6, town);
  out.tram = f.trams * dense * day;
  return out;
}
/** How often the bell strikes at that hour. */
export const strokes = (hour) => Math.floor(hour) % 12 || 12;

export class Places {
  /** audio: the FlightAudio whose `outside` they sound into. */
  constructor(audio) {
    this.audio = audio;
    this.out = null; // one fader for the whole land
    this.beds = {};
    this.want = {};
    this.calls = {};
    this.table = null;
    this.here = null; // the place as the ear last had it
    this.struck = -1; // the hour that has been struck
    this.dice = Math.random;
    this.stats = { near: 0, beds: this.want, calls: this.calls, last: null };
  }
  fetch() {
    const { audio } = this;
    return audio.later('places', async () => {
      const [table, strip] = await Promise.all([audio.fetchSound('places.json'), audio.fetchSound('places.ogg')]);
      this.strip = strip;
      this.table = table;
    });
  }
  bus() {
    if (!this.out) {
      this.out = this.audio.ctx.createGain();
      this.out.connect(this.audio.outside);
    }
    return this.out;
  }
  bed(name) {
    if (this.beds[name]) return this.beds[name];
    const { audio } = this;
    const bed = (this.beds[name] = { level: null });
    audio.fetchSound(`place-${name}.ogg`).then((buffer) => {
      const { ctx } = audio;
      const { from, sec } = this.table.loops[name];
      const source = Object.assign(ctx.createBufferSource(), { buffer, loop: true, loopStart: from, loopEnd: from + sec });
      bed.level = ctx.createGain();
      bed.level.gain.value = 0;
      source.connect(bed.level).connect(this.bus());
      source.start(0, from + this.dice() * sec);
    }).catch((error) => console.warn('sound of a place', name, error));
    return bed;
  }
  /** More voices, from a strip of their own (finish/life/voices.js): { name: { from, sec } }. */
  learn(cues, strip) { for (const name in cues) (this.more ??= {})[name] = { ...cues[name], strip }; }
  /** One voice from so many metres away, from -1 left to 1 right. For everybody who has something that calls: a balloon, a herd, a train. */
  say(name, { far = 200, pan = 0, level = 1, rate = 1, wait = 0 } = {}) {
    const { ctx } = this.audio;
    const own = this.more?.[name];
    const at = own ?? this.table?.cues[name];
    if (!at || !this.audio.running) return false;
    const source = ctx.createBufferSource();
    const dull = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const side = ctx.createStereoPanner();
    source.buffer = own?.strip ?? this.strip;
    source.playbackRate.value = rate;
    dull.type = 'lowpass';
    dull.frequency.value = clamp(16000 / (1 + far / 260), 700, 16000);
    gain.gain.value = MIX.voice * level * Math.min(1.2, (150 / (60 + far)) ** 0.9);
    side.pan.value = clamp(0.85 * pan, -1, 1);
    source.connect(dull).connect(gain).connect(side).connect(this.bus());
    source.onended = () => side.disconnect();
    source.start(ctx.currentTime + wait + far / SOUND, at.from, at.sec);
    this.stats.last = name;
    return true;
  }
  /** here: place-ear.js. high: metres of the ear over the land. step: s since the last time. quiet: the mix of the flight. */
  update(here, { high, step, quiet, glide }) {
    const near = quiet * nearness(high);
    this.quiet = quiet; // for whoever else speaks through `say`
    this.here = here;
    this.stats.near = near;
    if (!here.known || near < 0.01) {
      for (const { level } of Object.values(this.beds)) if (level) glide(level.gain, 0, 0.8);
      return;
    }
    this.fetch();
    if (!this.table) return;
    bedsOf(here, this.want);
    for (const name in this.want) {
      const v = this.want[name] * near * MIX.bed;
      if (v < 0.004 && !this.beds[name]) continue;
      const { level } = this.bed(name);
      if (level) glide(level.gain, v, 0.8);
    }
    callsOf(here, this.calls);
    const r = this.dice;
    for (const name in this.calls) {
      if (r() > (this.calls[name] * step) / 60) continue;
      const [voice, level, far, rate = 0.94 + 0.12 * r()] = this.voice(name, here.facts, r);
      const side = name === 'gull' || name === 'ship' ? here.waterSide : name === 'honk' || name === 'siren' ? here.townSide : 0;
      this.say(voice, { level: near * level, far: far * (0.5 + r()) + 0.6 * high, pan: clamp(side + 1.2 * r() - 0.6, -1, 1), rate });
    }
    this.strike(here, near, high);
  }
  /** [voice, level, metres, rate] */
  voice(name, f, r) {
    switch (name) {
      case 'gull': return [`gull-${1 + Math.floor(3 * r())}`, 0.8, 110];
      case 'honk': return [`honk-${1 + Math.floor(3 * r())}`, 0.75, 190, 0.82 + 0.36 * r()];
      case 'siren': return [f.siren, 0.8, 520];
      case 'dog': return [r() < 0.6 ? 'dog' : 'dog-big', 0.75, 240, 0.85 + 0.35 * r()];
      case 'farm': return f.farm === 'cowbells' ? ['cowbells', 0.75, 160] : [f.farm, 0.8, 260, 0.85 + 0.3 * r()];
      case 'wild': return [f.wild, 1, 900, 0.88 + 0.25 * r()];
      case 'train': return [f.train, 1, 800];
      case 'ship': return ['ship', 1.1, 700, 0.85 + 0.3 * r()];
      default: return [name, 0.8, 260];
    }
  }
  /** The full hour, by the clock of the place; at noon and at six it peals. */
  strike({ facts: f, hour, town, townSide }, near, high) {
    const h = Math.floor(hour);
    if (hour - h > 0.012 || this.struck === h || town < 0.08) return; // within three quarters of a minute, and once
    this.struck = h;
    const r = this.dice;
    const from = { far: 260 + 260 * r() + 0.6 * high, pan: clamp(townSide + r() - 0.5, -0.8, 0.8) };
    if (f.dusk && (h === 6 || h === 18)) for (let i = 0; i < 6; i++) this.say(f.dusk, { ...from, level: near, wait: i * 9.5 });
    if (!f.bell || h < 7 || h > 21) return;
    const gap = BELL[f.bell];
    const n = strokes(hour);
    for (let i = 0; i < n; i++) this.say(f.bell, { ...from, level: near, wait: i * gap });
    if (h === 12 || h === 18) for (let i = 0; i < 34; i++) this.say(f.bell, { ...from, level: 0.7 * near * (0.6 + 0.4 * r()), rate: [0.75, 0.89, 1, 1.19][i % 4], wait: n * gap + 1.5 + i * 0.46 + 0.1 * r() });
  }
}
