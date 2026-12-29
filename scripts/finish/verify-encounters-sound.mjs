/** FINISH_FLIGHT_DETAIL: the ten sounds over the game's own (lib/fly/finish/encounters/sound.js), by numbers. A clockwork stands in for the audio thread and only writes down what it is told; nobody has heard it here. */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const trace = process.argv[2]; // off, parts: what a flight tells the audio thread, as one number (below)
const PIN = trace === 'off' ? { enabled: false } : trace === 'parts' ? { enabled: true, jet: false, landing: false, foot: false } : { enabled: true, jet: true, landing: true, foot: true };
const saved = new Map(), storage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, String(v)), removeItem: (k) => saved.delete(k) };
globalThis.localStorage = storage;
globalThis.window = { __flyFinishFlightDetailOverride: PIN, __flyFinishUsOverride: { open: false }, location: { search: '' }, matchMedia: () => ({ matches: false, addEventListener() {} }), localStorage: storage, addEventListener() {} };
const { createStage, imp } = await import('./fixtures/flight-stage.mjs');
const { FlightAudio, fighter } = await imp('finish/flight/audio/flight-audio.js'), { AIRFRAMES } = await imp('finish/flight/airframes.js'), { createFootSound, SCORE } = await imp('finish/foot/sound.js'), { createCanopy, openCanopy, stepCanopy, OPENS } = await imp('finish/foot/canopy.js'), { resolveAircraft } = await imp('player-aircraft.js');

let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; process.exitCode = bad ? 1 : 0; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); };
const PUBLIC = new URL('../../public/', import.meta.url), TEN = 'finish/encounters/audio/';

// ---- the clockwork ----
let now = 0, nodes = 0, told = 0, sum = 0;
const wrong = [], asked = [], shots = [], lasting = new Map(), gone = new Set(); // broken numbers; every file that was asked for; every short sound; what lasts, by its file; files that do not come
class Param {
  constructor(value) { this.value = this.last = value; this.orders = 0; }
  set(value, at, tau = 1) {
    if (!Number.isFinite(value) || !Number.isFinite(at) || !(tau > 0)) wrong.push(new Error(`${value} at ${at}`).stack.split('\n').slice(3, 5).join(' '));
    this.last = value; this.orders++; told++; sum = (Math.imul(sum, 31) + Math.round(1e6 * value) + told) | 0;
    return this;
  }
  setValueAtTime(v, t) { return this.set(v, t); }
  setTargetAtTime(v, t, tau) { return this.set(v, t, tau); }
  linearRampToValueAtTime(v, t) { return this.set(v, t); }
  exponentialRampToValueAtTime(v, t) { return this.set(v, t); }
  cancelScheduledValues() { return this; }
}
const PARAMS = ['gain', 'pan', 'frequency', 'Q', 'delayTime', 'playbackRate', 'detune', 'threshold', 'knee', 'ratio', 'attack', 'release'];
const node = () => {
  nodes++;
  const n = { to: null, get context() { return ctx; }, connect(to) { this.to = to; return to; }, disconnect() {}, addEventListener() {}, stop(at = now) { this.until = at; },
    start(at = 0, from = 0) {
      if (![at, from, this.playbackRate.value].every(Number.isFinite)) wrong.push(`start ${at} ${from}`);
      if (this.loop) lasting.set(this.buffer?.name, this); else if (this.buffer) shots.push({ node: this, at: Math.max(at, now), from, file: this.buffer.name, rate: this.playbackRate.value, get level() { return this.node.to.gain.value; }, get side() { return this.node.to.to.pan.value; } });
    } };
  for (const p of PARAMS) n[p] = new Param(p === 'gain' || p === 'playbackRate' ? 1 : 0);
  return n;
};
const buffer = (name) => ({ name, duration: 200, sampleRate: 48000, getChannelData: () => new Float32Array(48000) });
const ctx = { state: 'running', destination: {}, sampleRate: 48000, get currentTime() { return now; }, decodeAudioData: async (b) => buffer(b.name), createBuffer: () => ({ copyToChannel() {}, getChannelData: () => new Float32Array(48000) }), close: async () => {} };
for (const k of ['Gain', 'BiquadFilter', 'Delay', 'StereoPanner', 'DynamicsCompressor', 'ChannelMerger', 'BufferSource', 'Oscillator']) ctx[`create${k}`] = node;
globalThis.fetch = async (url) => {
  const name = new URL(url, 'http://x').pathname.slice(1), file = new URL(name, PUBLIC), ok = !gone.has(name.split('/').at(-1)) && fs.existsSync(file);
  asked.push(name);
  return { ok, status: ok ? 200 : 404, json: async () => JSON.parse(fs.readFileSync(file, 'utf8')), arrayBuffer: async () => Object.assign(new ArrayBuffer(8), { name: name.split('/').at(-1) }) };
};
const settled = async (test) => { for (let i = 0; i < 400 && !test(); i++) await new Promise((q) => setTimeout(q, 5)); return test(); };
const rest = () => new Promise((q) => setTimeout(q, 40));
const warned = []; console.warn = (...a) => { if (!String(a[0]).startsWith('THREE')) warned.push(a.join(' ')); };

/** A flight and its sound: fly(s, stick, change(state, i), world) and hear every picture of it. */
async function flight(id = 'f35', { y = 900 } = {}) {
  const r = createStage({ id, y }), audio = new FlightAudio(), a = resolveAircraft(id); audio.muted = false; audio._ensure(ctx); audio.setProfile(a.audio, a.cfg.speeds);
  await settled(() => audio.ready); await audio.extra;
  const hear = (world = {}, live = true, dt = 1 / 60) => { now += dt; audio.hear(r.s, r.flight, r.chase.around, dt, live, world); };
  const fly = (sec, cmd = {}, change = null, world = {}) => { let i = 0; r.run(sec, cmd, () => { change?.(r.s, i++); hear(world); }); };
  lasting.clear();
  return { r, s: r.s, audio, hear, fly, detail: audio.detail, level: (n) => lasting.get(`${n}.ogg`)?.to.gain.last ?? 0 };
}

if (trace) { // one flight with everything in it that the ten sounds touch, told to the clockwork: a child of the check below
  let seed = 5; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const f = await flight(), foot = { on: true, mode: 'fall', since: 1, canopy: createCanopy(), fall: { speed: 50 } }; await settled(() => f.audio.recording.voice);
  const lands = (s, i) => { Object.assign(s, { grounded: i > 40, surface: i > 40 ? 'runway' : null }); s.surf.gear = 1; s.vel.set(0, i > 40 ? 0 : -1.5, -70); s.wheels.forEach((w, n) => Object.assign(w, { load: +(i > 40 + 9 * n), spin: 60 })); };
  f.fly(0.1, {}, (s) => { s.agl = 10; }); await settled(() => f.audio.wheels); await rest();
  told = sum = 0; f.fly(2); f.fly(3, { boost: true }); f.r.store.f35PilotSeat = true; f.fly(2, { turn: 0.5 }); f.fly(2, {}, lands); f.r.store.f35PilotSeat = false; f.fly(2, {}, lands); f.fly(2, {}, (s) => { s.mode = 'away'; }, { foot });
  console.log(JSON.stringify({ sum, told, nodes, files: asked.filter((n) => n.startsWith(TEN)).length, detail: !!f.audio.detail, wrong: wrong.length }));
  process.exit(0);
}

// ---- the switch ----
{
  const [off, parts] = ['off', 'parts'].map((how) => JSON.parse(execFileSync(process.execPath, ['--no-warnings', fileURLToPath(import.meta.url), how], { encoding: 'utf8' }).trim().split('\n').at(-1)));
  check('switched off nothing of it is asked for and nothing is built', !off.files && !off.detail && !off.wrong, JSON.stringify(off));
  check('with its three parts off every number told to the audio thread is the one of before', !parts.files && parts.detail && parts.sum === off.sum && parts.told === off.told && parts.nodes === off.nodes, `${off.told} numbers`);
  const list = (dir) => fs.readdirSync(new URL(dir, new URL('../../', import.meta.url)), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? list(`${dir}${e.name}/`) : /\.jsx?$/.test(e.name) ? [`${dir}${e.name}`] : []));
  const users = [...list('lib/fly/finish/'), ...list('components/fly/'), ...list('hooks/')].filter((f) => /encounters\/sound(\.js)?'/.test(fs.readFileSync(new URL(f, new URL('../../', import.meta.url)), 'utf8'))), text = fs.readFileSync(new URL('../../lib/fly/finish/flight/audio/flight-audio.js', import.meta.url), 'utf8');
  check('and its code is loaded in one place, behind the switch', users.join() === 'lib/fly/finish/flight/audio/flight-audio.js' && /if \(FINISH_FLIGHT_DETAIL_ON\) this\.extra = import\('\.\.\/\.\.\/encounters\/sound\.js'\)/.test(text) && !/from '[^']*encounters\/sound/.test(text), users.join(' '));
}
// ---- the files ----
{
  const table = JSON.parse(fs.readFileSync(new URL(`${TEN}sound.json`, PUBLIC), 'utf8')), names = Object.keys(table);
  const long = (n) => { const b = fs.readFileSync(new URL(`${TEN}${n}.ogg`, PUBLIC)), at = b.lastIndexOf('OggS'); return Number(b.readBigInt64LE(at + 6)) / 48000; }; // the last page says how many samples there are
  const off = names.filter((n) => { const { loop, from, sec, bytes, seam, swellDb } = table[n]; return fs.statSync(new URL(`${TEN}${n}.ogg`, PUBLIC)).size !== bytes || (loop ? !(from > 0.001 && from + sec < long(n) - 0.001 && seam < 0.01 && swellDb < 3) : Math.abs(long(n) - sec) > 0.01); });
  check('ten files as the table says; a loop has something of itself before and after its seam, and nothing in it stands out that would come back', names.length === 10 && !off.length && names.reduce((s, n) => s + table[n].bytes, 0) < 1e6, off.join(' ') || `${names.reduce((s, n) => s + table[n].bytes, 0)} bytes`);
}

// ---- a jet ----
{
  gone.add('cockpit-air.ogg');
  const f = await flight(), { audio, detail, s } = f; await settled(() => audio.recording.voice);
  const exhaust = () => audio.recording.voice.exhaust.gain.gain.last, tear = () => audio.loops.tear.level.gain.last;
  f.fly(6, { boost: true }); await rest(); f.fly(0.2, { boost: true });
  const alone = [exhaust(), tear()], before = asked.filter((n) => n.endsWith('cockpit-air.ogg')).length;
  check('a file that does not come leaves the burner as it was, and says so', !detail.on('jet') && f.level('jet-exhaust') === 0 && alone[0] > 0.3 && warned.length === 1, `exhaust ${alone[0].toFixed(3)}, tear ${alone[1].toFixed(3)}`);
  gone.clear(); f.fly(3, { boost: true }); await rest(); const soon = asked.filter((n) => n.endsWith('cockpit-air.ogg')).length;
  for (let i = 0; i < 12; i++) { f.fly(2.5, { boost: true }); await rest(); }
  check('it is asked for again after half a minute, not before', before === 1 && soon === 1 && asked.filter((n) => n.endsWith('cockpit-air.ogg')).length === 2 && detail.on('jet'), `${asked.filter((n) => n.endsWith('cockpit-air.ogg')).length} times`);
  f.fly(1, { boost: true });
  const with_ = [exhaust(), tear()], loud = f.level('jet-exhaust');
  check('then it lies over the burner, and the game\'s own exhaust makes room for it', loud > 0.3 && with_.every((v, i) => v < 0.85 * alone[i] && v > 0.25 * alone[i]), `layer ${loud.toFixed(3)}, exhaust ${with_[0].toFixed(3)}, tear ${with_[1].toFixed(3)}`);
  let most = 0; f.fly(8); f.r.run(2.5, { boost: true }, () => { f.hear(); most = Math.max(most, f.level('jet-exhaust')); }); f.fly(4, { boost: true });
  check('a burner that lights blows harder than it burns', most > 1.2 * f.level('jet-exhaust'), `${most.toFixed(3)}, then ${f.level('jet-exhaust').toFixed(3)}`);
  f.fly(12, { boost: true }); const built = nodes; f.fly(10, { boost: true }); check('ten seconds of flight build no node', nodes === built, `${nodes - built}`);
  f.fly(9, {}); check('in cruise there is none of it, and the exhaust is whole again', f.level('jet-exhaust') === 0 && s.reheat < 0.01 && detail.leaves('exhaust', s.reheat) > 0.99);
  f.r.store.f35PilotSeat = true; f.fly(1); const calm = f.level('cockpit-air'); f.fly(1, {}, (x) => { x.turb = 0.5; x.ride.lively = 1; }); const rough = f.level('cockpit-air');
  check('in the seat the air over the canopy, more of it where it is rough, and less of the cabin it is partly made of', calm > 0.05 && rough > 1.15 * calm && Math.abs(audio.loops.cabin.level.gain.last - 0.09 * detail.leaves('cabin')) < 1e-6 && detail.leaves('cabin') < 1, `${calm.toFixed(3)}, ${rough.toFixed(3)}`);
  f.fly(5, { boost: true }); const mine = [exhaust(), tear()]; audio.detail = null; f.fly(0.2, { boost: true }); const plain = [exhaust(), tear()]; audio.detail = detail;
  check('in the seat, where no layer lies over the burner, it keeps all of its own roar', plain.every((v, i) => v > 0.05 && Math.abs(mine[i] / v - 1) < 0.05), `${mine.map((v) => v.toFixed(3)).join(' ')}, without the layers ${plain.map((v) => v.toFixed(3)).join(' ')}`); f.fly(6, {});
  const sick = { eas: NaN, turb: undefined, wake: Infinity, reheat: NaN }, was = { ...sick }; for (const k in sick) was[k] = s[k];
  detail.update({ s: { ...s, ...sick, ride: undefined, view: { inside: false }, grounded: true }, flight: { engineSpool: NaN }, foot: null, jet: true, dry: true, v: NaN, pace: NaN, aft: NaN });
  detail.update({ s: { view: {} }, flight: {}, foot: { on: true, mode: 'canopy', canopy: { film: 9, load: NaN, bankV: NaN, speed: undefined, left: NaN } } });
  detail.contact({ index: 0, sink: NaN, fast: NaN }); detail.opens({ rate: NaN, late: NaN });
  check('a number that is none never reaches the audio thread', !wrong.length, wrong[0] ?? '');
  f.r.store.f35PilotSeat = false; f.fly(4, { boost: true });
  // A replay: slower, a cut that stands still for one picture, a pause, a seek.
  const shown = f.level('jet-exhaust'), show = (n, more, dt = 1 / 60) => { for (let i = 0; i < n; i++) { Object.assign(s, { mode: 'replay', dt, t: s.t + dt }, more?.(i)); s.events.length = 0; f.hear(); } };
  show(8, null, 1 / 240); const slow = f.level('jet-exhaust');
  show(4); show(1, () => ({ view: Object.assign(s.view, { cut: s.view.cut + 1 }) }), 0); const cutting = f.level('jet-exhaust'); show(4, null, 0); const paused = f.level('jet-exhaust'); show(4);
  check('slow motion quietens it as it does the rest, a pause is silent, the cut of a film is no pause', slow < 0.4 * shown && slow > 0 && cutting > 0.9 * shown && paused === 0 && f.level('jet-exhaust') > 0.9 * shown, [shown, slow, cutting, paused].map((v) => v.toFixed(3)).join(' '));
  await detail.prepare('landing'); detail.contact({ index: 0, sink: 2 }); const wheel = shots.at(-1); show(1, () => ({ t: s.t + 5 }));
  check('a seek cuts off what was sounding, softly, and what lasts goes on', wheel?.node.until - now < 0.1 && wheel.node.until > now + 0.03 && wheel.node.to.gain.last === 0 && f.level('jet-exhaust') > 0.9 * shown && !detail.stats.up);
  s.mode = 'free'; f.fly(0.2, { boost: true }); audio.setProfile(resolveAircraft('prop').audio, {}); const other = f.level('jet-exhaust'); f.fly(1, { boost: true }); f.hear({}, false); f.hear({}, false);
  check('another aircraft, the title and the hangar: silence', other === 0 && f.level('jet-exhaust') === 0);
  const five = Object.keys(AIRFRAMES).filter((id) => fighter(AIRFRAMES[id]));
  check('the five fighters have it, nobody else', five.sort().join() === 'f35,fighter,military,shrike,warbird-jet', five.join(' '));
  shots.length = 0; const last = nodes; audio.dispose(); detail.contact({ index: 0, sink: 2 }); detail.opens({}); detail.update({ s, flight: f.r.flight, jet: true }); await detail.prepare('foot');
  check('after the end nothing begins any more', !shots.length && nodes === last && !audio.detail && !detail.on('jet'));
}

// ---- the wheels ----
{
  gone.add('nose-gear.ogg'); const f = await flight('f35', { y: 300 }), { audio } = f;
  f.fly(0.1, {}, (s) => { s.agl = 10; }); await settled(() => audio.wheels); await rest();
  const [CHIRP, THUMP] = [audio.table.cues['chirp-1'].from, audio.table.cues['landing-thump'].from];
  /** One landing: a second of air, the left wheel, the right one .15 s later, then the third. */
  function touch({ sink = 1.5, v = 70, surface = 'runway', wet = 0, rain = 0, mode = 'free', third = -6, air = 60, seek = false, seat = false, F = null } = {}) {
    const flying = f.r.flight.dynamics; f.r.store.f35PilotSeat = seat; f.fly(0.05); shots.length = 0; const real = flying.F; if (F) Object.defineProperty(flying, 'F', { value: F, configurable: true, writable: true });
    f.fly((air + 90) / 60, {}, (s, i) => {
      const on = [i >= air, i >= air + 9, i >= air + 40]; s.surf.gear = 1; s.vel.set(0, on[0] ? 0 : -sink, -v); if (seek && i === air) s.t += 9;
      Object.assign(s, { mode, rain, grounded: on[0], surface: on[0] ? surface : null }); s.wheels.forEach((w, n) => { Object.assign(w, { load: +on[n], spin: on[n] ? v : 0 }); w.body.z = n === 2 ? third : 1; });
    }, { wet });
    if (F) Object.defineProperty(flying, 'F', { value: real, configurable: true, writable: true }); f.s.mode = 'free';
    const of = (from, file) => shots.filter((x) => Math.abs(x.from - from) < 1e-6 && (!file || x.file === file)).map((x) => x.level);
    return { ours: shots.filter((x) => /gear/.test(x.file)), chirp: of(CHIRP)[0], thump: of(THUMP)[0], all: shots.length };
  }
  const plain = touch(); gone.clear(); now += 40; touch(); await rest();
  const own = touch(), names = own.ours.map((x) => x.file.replace('.ogg', '')).join(' ');
  check('each main wheel strikes by itself, on its own side, and then the nose wheel', !plain.ours.length && names === 'main-gear main-gear nose-gear' && own.ours[0]?.side < -0.2 && own.ours[1].side > 0.2 && own.ours[2].side === 0 && own.ours[1].at - own.ours[0].at > 0.1, names);
  check('chirp and thump step back for it and stay', own.chirp > 0.3 * plain.chirp && own.chirp < 0.9 * plain.chirp && own.thump > 0.4 * plain.thump && own.thump < 0.8 * plain.thump, `chirp ${plain.chirp.toFixed(3)} -> ${own.chirp.toFixed(3)}, thump ${plain.thump.toFixed(3)} -> ${own.thump.toFixed(3)}`);
  const [soft, hard] = [0.6, 3].map((sink) => touch({ sink }).ours[0]?.level ?? 0);
  check('and by how hard it is', hard > 2 * soft, `${soft.toFixed(2)} at .6 m/s, ${hard.toFixed(2)} at 3 m/s`);
  const heavy = touch({ F: AIRFRAMES.airliner }).ours[0]?.rate ?? 0, light = touch({ F: AIRFRAMES['warbird-jet'] }).ours[0]?.rate ?? 0;
  check('a heavy one lower than a light one, a slow one quieter than a fast one', heavy < 0.92 && light > 1.05 && touch({ v: 25 }).ours[0]?.level < 0.6 * touch().ours[0]?.level, `${heavy.toFixed(2)}, ${light.toFixed(2)}`);
  const none = { 'grass': { surface: 'grass' }, 'a deck': { surface: 'deck' }, 'nothing known below it': { surface: null }, 'a wet runway': { wet: 0.4 }, 'rain': { rain: 0.3 }, 'standing still': { v: 0.5 }, 'running back in time': { mode: 'rewind' }, 'a seek': { seek: true } };
  const heard = Object.entries(none).filter(([, o]) => { const t = touch(o); return t.ours.length && !(o.seek && t.ours.length === 2); }).map(([n]) => n);
  check('none of it on grass, on a deck, in the wet, at a walk, backwards or over a seek', !heard.length, heard.join(', '));
  const wet = touch({ wet: 0.4 }), tail = touch({ third: 3.4 });
  check('and then the game\'s own sounds are whole', Math.abs(wet.chirp - plain.chirp) < 1e-9 && Math.abs(wet.thump - plain.thump) < 1e-9);
  check('a tail wheel is no nose wheel', tail.ours.length === 2);
  // The roll.
  f.r.store.f35PilotSeat = false; const rolls = (surface, wet = 0, v = 60) => { f.fly(1, {}, (s) => { s.vel.set(0, 0, -v); s.surf.gear = 1; Object.assign(s, { grounded: true, surface, rain: 0 }); s.wheels.forEach((w) => Object.assign(w, { load: 1, spin: v })); }, { wet }); return [f.level('tire-roll'), audio.landing.loops.tyres.level.gain.last]; };
  const [dry, damp, grass] = [rolls('runway'), rolls('runway', 0.4), rolls('grass')];
  check('tyres on dry paving, and the game\'s own make room; on grass and in the wet it is as before', dry[0] > 0.1 && !damp[0] && !grass[0] && Math.abs(dry[1] / damp[1] - f.detail.leaves('tyres')) < 0.02 && f.detail.leaves('tyres') < 0.9, `${dry.map((v) => v.toFixed(3))}, wet ${damp.map((v) => v.toFixed(3))}`);
  audio.dispose();
}

// ---- out of the aircraft ----
{
  const f = await flight('f35'), { audio, detail } = f; await detail.prepare('foot'); await rest();
  const foot = { on: true, mode: 'sill', since: 1, canopy: createCanopy(), fall: { speed: 60 } }, wind = () => audio.loops['wind-fast'].level.gain.last + audio.loops['wind-buffet'].level.gain.last, air = (mode, sec) => { foot.mode = mode; f.fly(sec, {}, (s) => { s.mode = 'away'; }, { foot }); return wind(); };
  f.fly(1); const flying = wind(), door = air('sill', 3), falls = air('fall', 3); foot.on = false; f.fly(4, {}, null, { foot }); const back = wind();
  check('in the door he hears the wind of his aircraft, out of it he does not, and in his seat again he does', door > 0.6 * flying && falls < 0.03 * flying && back > 0.6 * flying, [flying, door, falls, back].map((v) => v.toFixed(3)).join(' '));

  /** One opening after the other, by the game's own parachute: what hands(film) do; every short sound of ours by the second of the film. */
  const jump = async (rate, sec, hands = () => ({})) => {
    const c = openCanopy(createCanopy(), { x: 0, y: 1500, z: 0, vx: 0, vy: -50, vz: 0, yaw: 0 }, rate, 1), me = { on: true, mode: 'fall', since: 1, events: [], fall: { speed: 50 }, vel: { length: () => 0 }, canopy: c }, sound = createFootSound({ runtime: { audio: { ctx, outside: {}, detail } }, foot: me }), seen = [], air = { rho: 1.1, x: 0, y: 0, z: 0 };
    await rest(); shots.length = 0;
    for (let i = 0; i < sec * 60; i++) {
      now += 1 / 60; const h = hands(c.film); for (let n = 0; n < 2; n++) stepCanopy(c, 1 / 120, { left: h.left ?? 0, right: h.right ?? 0, front: h.front ?? 0 }, air); me.mode = c.film <= OPENS.full ? 'open' : 'canopy';
      const before = shots.length; sound.update(); if (i % 2) detail.update({ s: { view: {} }, flight: {}, foot: me }); for (const x of shots.slice(before)) seen.push({ film: c.film, name: x.file.replace('.ogg', ''), level: x.level, from: x.from, rate: x.rate, side: x.side });
    }
    detail.cut(); return { seen, cloth: seen.filter((x) => /gust/.test(x.name)), detail: seen.filter((x) => x.name === 'opening-detail'), cues: seen.filter((x) => x.name === 'cues') };
  };
  const cues = JSON.parse(fs.readFileSync(new URL('finish/foot/sound/sound.json', PUBLIC), 'utf8')).cues, nameOf = (x) => Object.entries(cues).find(([, k]) => x.from >= k.from - 1e-6 && x.from < k.from + k.sec)?.[0], levels = (j) => Object.fromEntries(j.cues.map((x) => [nameOf(x), x.level]));
  const calm = await jump(1, 14), quick = await jump(2, 14), roof = await jump(1.16, 14), [a, b] = [levels(calm), levels(quick)], share = Object.fromEntries(SCORE.map(([, n, loud]) => [n, a[n] / (loud * (n === 'breath' ? 1 : 0.85))]));
  check('the opening is there with the bag, and lines, blow and slider make room for it, the rest does not', calm.detail.length === 1 && calm.detail[0].film - OPENS.start < 1.01 / 60 && ['rip', 'snatch', 'fill', 'slider'].every((n) => share[n] < 0.95 && share[n] > 0.5) && ['pull', 'creak-1', 'creak-2', 'cell-1', 'cell-2', 'breath'].every((n) => Math.abs(share[n] - 1) < 1e-6) && share.fill > 0.7, Object.entries(share).map(([n, v]) => `${n} ${v.toFixed(2)}`).join(', '));
  check('a cloth in a hurry keeps its own blow, whole', roof.detail.length === 1 && !quick.detail.length && Math.abs(b.fill - 1.3 * 1.15) < 1e-6 && Math.abs(b.snatch - 1.15 * 1.15) < 1e-6);
  check('hands off, the cloth is quiet: also at 4.4 s, where the load of the opening is still on it', ![calm, quick, roof].some((j) => j.cloth.length), [calm, quick, roof].flatMap((j) => j.cloth.map((x) => x.film.toFixed(2))).join(' '));
  const turns = await jump(1, 45, (u) => ({ right: u > 27 && u < 29 ? Math.min(1, u - 27) : +(u > 7 && u < 9), left: +((u > 17 && u < 22) || (u > 36 && u < 38)) })), times = turns.cloth.map((x) => x.film), near = (at, side) => turns.cloth.find((x) => x.film > at && x.film < at + 0.6 && Math.sign(x.side) === side);
  check('a turn is heard when a hand pulls and most of all when it lets go, to the side the wing swings', near(9, -1) && near(22, 1) && near(9, -1).level > 1.5 * near(7, 1)?.level && near(27.4, 1), turns.cloth.map((x) => `${x.film.toFixed(1)} s ${x.name.at(-1)} ${x.level.toFixed(2)}`).join(', '));
  const restless = await jump(1, 60, (u) => ({ left: +(u % 2 < 0.4), right: +(u % 2 > 1 && u % 2 < 1.4) })), gaps = restless.cloth.slice(1).map((x, i) => x.film - restless.cloth[i].film);
  check('whoever never keeps his hands still is not followed by a drum', restless.cloth.length > 3 && restless.cloth.length < 16 && Math.min(...gaps) > 1.4, `${restless.cloth.length} in a minute, ${Math.min(...gaps).toFixed(1)} s apart`);
  const flare = await jump(1, 16, (u) => { const k = Math.max(0, Math.min(1, (u - 12) / 2.2)); return { left: k, right: k }; });
  check('the flare is heard once, and more than one hand alone', flare.cloth.length === 1 && flare.cloth[0].film > 12 && flare.cloth[0].side === 0 && flare.cloth[0].level > 1.5 * near(7, 1)?.level, flare.cloth.map((x) => x.film.toFixed(1)).join(' '));
  check('two sounds of the cloth are not the same one twice', new Set(turns.cloth.map((x) => `${x.name} ${x.rate.toFixed(3)}`)).size === turns.cloth.length && times.length > 2);
  const held = (mode, film, speed) => { Object.assign(foot, { on: true, mode, canopy: { ...createCanopy(), film, speed }, fall: { speed } }); f.fly(0.5, {}, (s) => { s.mode = 'away'; }, { foot }); return ['freefall-air', 'line-air', 'jet-exhaust', 'cockpit-air', 'tire-roll'].map((n) => f.level(n)); };
  const [fall, cloth, stand] = [held('fall', 0, 50), held('canopy', 9, 12), held('walk', 40, 0)];
  check('falling the air, under the cloth the lines, on his feet nothing, and never an aircraft', fall[0] > 0.1 && !fall[1] && !cloth[0] && cloth[1] > 0.03 && !stand.some(Boolean) && ![...fall.slice(2), ...cloth.slice(2)].some(Boolean), [fall, cloth, stand].map((x) => x.map((v) => v.toFixed(3)).join(' ')).join(' | '));
}
check('no broken number reached the sound card in all of this', !wrong.length, [...new Set(wrong)].slice(0, 2).join(' | '));
