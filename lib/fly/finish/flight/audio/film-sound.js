import { flightSettings } from '../settings.js';
import { FlightAudio, fighter } from './flight-audio.js';
import { Score } from './score.js';

const RATE = 48000;
const TAIL = 0.6; // s after the last picture
const EARSHOT = 2500; // m: other aircraft farther off are not kept

/** A copy of a moment that nothing changes any more. */
const still = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v?.clone ? v.clone() : Array.isArray(v) ? v.map((e) => ({ ...e })) : v && typeof v === 'object' ? still(v) : v]));

/**
 * The sound of a film that is written picture by picture. While it is filmed, every picture leaves what the ear of
 * that moment goes by; afterwards the same sound graph as in the game plays all of it into a file, faster than time.
 */
export class FilmSound {
  constructor(live, profile, speeds) {
    Object.assign(this, { live, profile, speeds, rows: [], others: new Map() });
  }
  /** s: the flight state, as its camera has left it; ctx: what FlightAudio.hear gets beside it. */
  keep(s, flight, around, { others, marks, clock, run, sun, wet }) {
    const eye = { x: s.pos.x + s.view.eye.x * s.k, z: s.pos.z + s.view.eye.z * s.k };
    const near = [];
    for (const track of others ?? []) {
      if (!track.fix1 || Math.hypot(track.rx - eye.x, track.rz - eye.z) > EARSHOT * s.k) continue;
      if (!this.others.has(track)) this.others.set(track, { ...track }); // one body for one aircraft: a voice knows it by it
      near.push([this.others.get(track), { rx: track.rx, ry: track.ry, ryd: track.ryd, rz: track.rz, fix1: track.fix1, opacity: track.opacity, archetype: track.archetype }]);
    }
    const { F } = flight.dynamics;
    this.rows.push({ s: still(s), near, marks, clock, run: run && still(run), sun, wet, around: { near: around.near, nearSide: around.nearSide }, flight: { enginePower: flight.enginePower, engineSpool: flight.engineSpool, dynamics: { F } } });
  }
  /** step: s a picture. Resolves to an AudioBuffer. */
  async render(step) {
    const { rows, live } = this;
    const ctx = new OfflineAudioContext(2, Math.ceil((rows.length * step + TAIL) * RATE), RATE);
    const audio = new FlightAudio(live?.sounds);
    audio.muted = false;
    audio._ensure(ctx);
    audio.setProfile(this.profile, this.speeds);
    audio.master.gain.value = audio.loudness; // whatever the player has turned it down to
    await audio.loading;
    await audio.recording.load(ctx, audio.motor);
    if (rows.some((r) => r.near.length)) await audio.hearOthers();
    if (rows.some((r) => audio.byTheGround(r.s))) await audio.hearWheels();
    await audio.extra; // what the player heard beside it is in his film too
    if (fighter(rows[0].flight.dynamics.F)) await audio.detail?.prepare('jet');
    if (audio.wheels) await audio.detail?.prepare('landing');
    if (flightSettings().music !== 'off' && rows[0].marks?.some((e) => e.type === 'ring')) {
      audio.score = new Score(audio);
      await audio.score.load();
    }
    rows.forEach((row, i) => {
      ctx.suspend(i * step).then(() => {
        const others = row.near.map(([body, now]) => Object.assign(body, now));
        audio.hear(row.s, row.flight, row.around, step, true, { ...row, others });
        ctx.resume();
      });
    });
    audio.master.gain.setTargetAtTime(0, rows.length * step, 0.12);
    return ctx.startRendering();
  }
}
