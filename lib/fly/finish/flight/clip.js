import { useFlyStore } from '../../../../stores/fly-store';
import { resolveAircraft } from '../../player-aircraft.js';
import { callRuntimeAction } from '../../runtime-bus.js';
import { FilmSound } from './audio/film-sound.js';
import { creditLine } from './credit-line.js';
import { writeMp4 } from './mp4.js';
import { viewOf } from '../pace/arrivals.js';

const FPS = 60;
const LONGEST = 60 * FPS; // pictures
const SETTLE = 14; // frames the first picture gets to come to rest
const AFTER_CUT = 4; // and the first one after every cut: its light and its edges are gathered from several
const FAR = 1200; // m: after a cut that takes the aircraft this far the land has to come in first. Nobody waits before the screen, so the film can
const COMES = [700, 6000]; // ms before what has come is known, and ms that are enough
const HOLD = 30; // pictures of the last one
const WIDEST = 4096; // px: what the video chips of today's cards take in H.264
const BITS = 0.12; // a pixel and picture: 27 Mbit/s for 2560x1440
const WAITING = 6; // pictures the encoder may lag behind before the film waits for it
const SOUNDS = [{ codec: 'mp4a.40.2', bitrate: 192000 }, { codec: 'opus', bitrate: 192000 }];

/** What part of the screen a film shows, and how large it is written: all of a normal screen, the middle 16:9 of a wide one. */
export function clipFrame(width, height) {
  const w = Math.min(width, Math.round((height * 16) / 9));
  const scale = Math.min(1, WIDEST / w);
  const even = (v) => 2 * Math.round((v * scale) / 2); // the codecs count in pairs
  return { x: Math.round((width - w) / 2), w, h: height, outW: even(w), outH: even(height) };
}

const save = (blob, name) => {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};
const stamp = () => new Date().toISOString().slice(0, 19).replaceAll(':', '-').replace('T', '_');
const nameOf = (words) => (words ? `Skyloom ${words.place.replace(/[^\p{L}\p{N} '.-]/gu, '')}, ${words.day ?? stamp().slice(0, 10)}` : `skyloom_${stamp()}`);
const copyOf = (chunk) => {
  const data = new Uint8Array(chunk.byteLength);
  chunk.copyTo(data);
  return data;
};

/**
 * Takes a replay out of the game: as a film, or as a still of the picture on the screen. Both are made on this PC and
 * go nowhere else, and both carry the credits the maps ask for. A film is not a recording of the screen: every drawn
 * frame is one sixtieth of a second of it, however long it took to draw, and its sound is played afterwards from what
 * each picture left behind. So it is smooth on any machine.
 *   state 'off' 'waiting' 'filming' 'sounding' 'saved' 'failed'; word: what to tell the player; step: the time a frame
 *   takes while it films, else null
 */
export function createClip({ runtime, replay, tell }) {
  let film = null; // what is being made
  let shown = 0; // counts the words, so that a new one is not wiped by the timer of the old one
  const say = (state, word = '') => {
    Object.assign(clip, { state, word });
    if (state === 'saved' || state === 'failed') {
      const mine = ++shown;
      setTimeout(() => { if (shown === mine && clip.state === state) say('off'); }, 6000);
    }
    tell();
  };
  const drop = () => {
    if (film?.encoder && film.encoder.state !== 'closed') film.encoder.close();
    film = null;
  };
  const fail = (error) => {
    console.warn('film', error);
    drop();
    say('failed', 'The film did not work');
  };

  const clip = {
    state: 'off', word: '',
    get busy() { return clip.state === 'waiting' || clip.state === 'filming' || clip.state === 'sounding'; },
    get step() {
      if (clip.state === 'waiting') return 0;
      if (clip.state !== 'filming') return null;
      return film.ready && !film.rest && !replay.ended && film.encoder.encodeQueueSize < WAITING ? 1 / FPS : 0;
    },
    /** The whole replay from its first moment. */
    start() {
      if (clip.busy || replay.state === 'off' || replay.state === 'loading') return;
      if (!globalThis.VideoEncoder) return void say('failed', 'This browser cannot write video');
      replay.setRate(1);
      replay.seek(replay.t0);
      replay.pause();
      film = { wait: SETTLE, pictures: [], count: 0, held: 0, rest: 0, cut: null, due: false, ready: false, at: null, late: 0, name: nameOf(replay.words) };
      say('waiting');
    },
    /** keep: finish with what there is; otherwise forget it. */
    stop(keep = true) {
      if (!clip.busy || !film) return;
      if (keep && clip.state === 'filming') return void finish();
      if (keep && clip.state === 'sounding') return;
      drop();
      say('off');
    },
    /** Every frame, once the camera stands: what the sound will need. ctx as for FlightAudio.hear. */
    heard(s, flight, around, ctx) {
      if (clip.state === 'filming' && film.ready && (s.dt > 0 || !film.sound.rows.length)) film.sound.keep(s, flight, around, ctx);
    },
    /** Every frame, right after the game has drawn it and before anything else can touch the canvas. dt: how far this one has moved the film. */
    drawn(source, dt) {
      if (clip.state === 'waiting' && source.width && film.wait-- <= 0) open(source).catch(fail);
      if (clip.state !== 'filming' || !film.ready) return;
      const { view: { cut }, pos, k } = runtime.flightState;
      if (cut !== film.cut) {
        const far = !film.at || Math.hypot(pos.x - film.at.x, pos.z - film.at.z) > FAR * k;
        Object.assign(film, { cut, rest: AFTER_CUT, due: true, late: far ? performance.now() : 0 });
      }
      film.at = { x: pos.x, z: pos.z };
      if (film.rest > 1) return void film.rest--;
      if (film.late && !landed(performance.now() - film.late)) return;
      film.rest = film.late = 0;
      if (replay.ended && ++film.held > HOLD) return void finish();
      if (!(dt > 0) && !film.due && film.count && !replay.ended) return; // nothing has moved: the encoder is catching up
      film.due = false;
      const { ctx, canvas, credit, encoder, frame } = film;
      if (source.width !== frame.sourceW || source.height !== frame.h) return void finish(); // somebody has pulled at the window
      ctx.drawImage(source, frame.x, 0, frame.w, frame.h, 0, 0, frame.outW, frame.outH);
      ctx.drawImage(credit, 0, frame.outH - credit.height);
      replay.words?.draw(ctx, frame.outW, frame.outH, replay.t);
      const picture = new globalThis.VideoFrame(canvas, { timestamp: Math.round((film.count * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
      encoder.encode(picture, { keyFrame: film.count % (2 * FPS) === 0 });
      picture.close();
      if (++film.count >= LONGEST) finish();
    },
    /** The picture on the screen, at the size of a print. */
    async photo() {
      if (clip.busy) return;
      const pending = callRuntimeAction('capturePhoto', { scale: 'auto' });
      if (!pending) return;
      try {
        const { blob } = await pending;
        runtime.audio?.ui?.('shutter');
        save(blob, `skyloom_${stamp()}.png`);
        say('saved', 'Photo saved');
      } catch {
        say('failed', 'The photo did not work');
      }
    },
  };

  /** Does the land of a place just cut to stand? */
  const landed = (ms) => ms > COMES[1] || (ms > COMES[0] && runtime.terraStats?.sharp !== false && !runtime.arrivals?.missing(viewOf(runtime)).length);

  async function open(source) {
    const mine = film;
    const { VideoEncoder } = globalThis;
    say('filming');
    const frame = { ...clipFrame(source.width, source.height), sourceW: source.width };
    const canvas = document.createElement('canvas');
    canvas.width = frame.outW;
    canvas.height = frame.outH;
    const bitrate = Math.round(frame.outW * frame.outH * FPS * BITS);
    const config = { codec: 'avc1.640034', width: frame.outW, height: frame.outH, framerate: FPS, bitrate, latencyMode: 'quality', avc: { format: 'avc' } };
    if (!(await VideoEncoder.isConfigSupported(config)).supported) throw Error('no H.264');
    await replay.words?.ready;
    const encoder = new VideoEncoder({
      output(chunk, meta) {
        if (meta?.decoderConfig) mine.config = meta.decoderConfig;
        mine.pictures.push({ data: copyOf(chunk), duration: 1000, key: chunk.type === 'key' });
      },
      error: fail,
    });
    encoder.configure(config);
    const { audio } = resolveAircraft(useFlyStore.getState().aircraftId);
    Object.assign(mine, { frame, canvas, encoder, bitrate, ctx: canvas.getContext('2d', { alpha: false }), credit: creditLine(frame.outW, frame.outH), sound: new FilmSound(runtime.audio, audio, runtime.audio?.speeds) });
    if (film !== mine) return void encoder.close();
    mine.ready = true;
    replay.play();
  }

  async function finish() {
    const mine = film;
    const gone = () => film !== mine;
    replay.pause();
    say('sounding', 'Adding the sound');
    try {
      await mine.encoder.flush();
      mine.encoder.close();
      const { frame, config } = mine;
      const tracks = [{ kind: 'video', config, scale: FPS * 1000, samples: mine.pictures, width: frame.outW, height: frame.outH }];
      const sound = await soundOf(mine).catch((error) => console.warn('film without sound', error));
      if (gone()) return;
      if (sound) tracks.push(sound);
      const blob = writeMp4(tracks);
      film = null;
      save(blob, `${mine.name}.mp4`);
      say('saved', `Film saved, ${Math.max(1, Math.round(blob.size / 1e6))} MB`);
    } catch (error) {
      if (!gone()) fail(error);
    }
  }

  async function soundOf({ sound }) {
    const { AudioEncoder, AudioData } = globalThis;
    const buffer = await sound.render(1 / FPS);
    const { sampleRate: rate, numberOfChannels: channels, length } = buffer;
    let choice = null;
    for (const s of SOUNDS) if (!choice && (await AudioEncoder.isConfigSupported({ ...s, sampleRate: rate, numberOfChannels: channels })).supported) choice = s;
    const samples = [];
    let config = null;
    let broken = null;
    const encoder = new AudioEncoder({
      output(chunk, meta) {
        config ??= meta?.decoderConfig;
        samples.push({ data: copyOf(chunk), duration: Math.round(((chunk.duration || 21333) * rate) / 1e6), key: true });
      },
      error: (error) => { broken = error; },
    });
    encoder.configure({ ...choice, sampleRate: rate, numberOfChannels: channels });
    const piece = 4096;
    for (let at = 0; at < length; at += piece) {
      const n = Math.min(piece, length - at);
      const data = new Float32Array(n * channels);
      for (let c = 0; c < channels; c++) data.set(buffer.getChannelData(c).subarray(at, at + n), c * n);
      const part = new AudioData({ format: 'f32-planar', sampleRate: rate, numberOfFrames: n, numberOfChannels: channels, timestamp: Math.round((at * 1e6) / rate), data });
      encoder.encode(part);
      part.close();
    }
    await encoder.flush();
    encoder.close();
    if (broken) throw broken;
    return { kind: 'audio', config, scale: rate, samples, rate, channels, bitrate: choice.bitrate };
  }
  return clip;
}
