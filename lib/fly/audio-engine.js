import { airflow } from './scenic-motion.js';
import { SCENIC_FLIGHTS_ON } from './scenic-flags';
import { launchPassOn } from './launch-pass.js';
import { AUDIO, FLIGHT, HANGAR } from './fly-constants';
import { explorerPreferences } from './explorer-preferences.mjs';
import { EngineRecording } from './engine-recording';

const menuSound = launchPassOn('AVIATION_MOTION', 'sound');

/**
 * The IDENTITY voice: what every FlyAudio instance sounds like until a hangar
 * pick says otherwise. Every multiplier is exactly 1 and the mode is the
 * round-16 jet, so an un-profiled engine (and the fighter, whose profile IS
 * this object's values) runs a bit-identical DSP graph — no LFO node exists,
 * no gain or frequency is scaled, and `speeds` is the global FLIGHT block the
 * old update() normalized against.
 */
const IDENTITY_PROFILE = { mode: 'jet', hzMul: 1, gainMul: 1, subMul: 1 };

/**
 * Web Audio flight mix. A recorded aircraft owns its engine channel from
 * selection, including while its samples are loading.
 *
 * Continuous bed: filtered-noise wind + detuned-saw engine hum, both chased
 * toward the current flight speed at AUDIO.updateHz. One-shots: lock blip,
 * warp sweep, UI click. The AudioContext is created lazily and resumed on
 * the first user gesture (browser autoplay policy); everything routes
 * through one master gain so mute is a single ramp.
 *
 * Round 17 ("Your Wings"): one DISCRETE `setProfile(profile, speeds)` gives
 * each hangar aircraft its own voice without touching the per-frame path —
 * 'prop' adds a tremolo LFO on the engine gain, 'heavy' shifts the fundamental
 * down and leans on the sub, 'wind' silences the engine entirely (the glider),
 * and the speed curves normalize against the AIRCRAFT's own envelope so a
 * 95 m/s Skylark sounds flat-out at ITS top speed instead of 13% of a
 * fighter's. Called on mount and on an aircraftId change — never per frame.
 */
export class FlyAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.uiMuted = false;
    this.profile = IDENTITY_PROFILE;
    this.recording = new EngineRecording();
    this.speeds = FLIGHT.speeds;
    this._lfo = null; // 'prop' tremolo (created lazily, torn down on mode exit)
    this._lfoGain = null;
    this.musicDuck = 1; // 0..1 on the music bus (the airport lounge ducks the score)
  }

  /**
   * Duck the music bus (1 = untouched). setMuted() re-applies it on every
   * tick, so a duck survives the hook's own per-tick bus writes.
   */
  setMusicDuck(level) {
    this.musicDuck = Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 1;
    if (this.ctx) this.music.gain.setTargetAtTime(explorerPreferences().music * this.musicDuck, this.ctx.currentTime, 0.6);
  }

  _ensure() {
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    const ctx = new AC();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : AUDIO.masterGain * explorerPreferences().master;
    this.master.connect(ctx.destination);
    this.effects = ctx.createGain();
    this.effects.gain.value = explorerPreferences().effects;
    this.effects.connect(this.master);
    if (menuSound) {
      this.ui = ctx.createGain();
      const prefs = explorerPreferences();
      this.ui.gain.value = this.uiMuted ? 0 : AUDIO.masterGain * prefs.master * prefs.effects;
      this.ui.connect(ctx.destination);
    }
    this.music = ctx.createGain();
    this.music.gain.value = explorerPreferences().music * this.musicDuck;
    this.music.connect(this.master);

    // --- Wind: looped white noise → bandpass → gain -----------------------
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.windSrc = ctx.createBufferSource();
    this.windSrc.buffer = buf;
    this.windSrc.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 400;
    this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.windSrc.connect(this.windFilter).connect(this.windGain).connect(this.effects);
    // Tire rumble shares the noise buffer and effects bus. Keep it separate
    // from airflow so it cuts out at rotation and responds to wheel braking.
    this.rollFilter = ctx.createBiquadFilter();
    this.rollFilter.type = 'lowpass';
    this.rollFilter.frequency.value = 130;
    this.rollGain = ctx.createGain();
    this.rollGain.gain.value = 0;
    this.windSrc.connect(this.rollFilter).connect(this.rollGain).connect(this.effects);
    this.windSrc.start();

    // --- Engine: two detuned saws + a sine sub → lowpass → gain -----------
    this.engFilter = ctx.createBiquadFilter();
    this.engFilter.type = 'lowpass';
    this.engFilter.frequency.value = 260;
    this.engGain = ctx.createGain();
    this.engGain.gain.value = 0;
    this.engFilter.connect(this.engGain).connect(this.effects);

    this.engOsc1 = ctx.createOscillator();
    this.engOsc1.type = 'sawtooth';
    this.engOsc1.frequency.value = 55;
    this.engOsc2 = ctx.createOscillator();
    this.engOsc2.type = 'sawtooth';
    this.engOsc2.frequency.value = 55;
    this.engOsc2.detune.value = 9; // slow beat between the saws = "machine"
    this.engSub = ctx.createOscillator();
    this.engSub.type = 'sine';
    this.engSub.frequency.value = 27;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.6;
    this.engOsc1.connect(this.engFilter);
    this.engOsc2.connect(this.engFilter);
    this.engSub.connect(subGain).connect(this.engFilter);
    this.engOsc1.start();
    this.engOsc2.start();
    this.engSub.start();

    // A profile picked BEFORE the first user gesture (the saved aircraft
    // resolves pre-mount, the context only exists after a click) has to land on
    // the graph the moment it is built.
    this._applyProfile();

    return true;
  }

  /**
   * Install an aircraft voice. `profile` is the hangar's audio descriptor
   * ({mode, hzMul, gainMul, subMul, thrumHz}); `speeds` is that aircraft's
   * FLIGHT-shaped speed presets, which the update() curves normalize against.
   * Missing fields fall back to IDENTITY, so `setProfile()` with nothing is an
   * exact restore of the round-16 sound.
   */
  setProfile(profile, speeds) {
    this.profile = { ...IDENTITY_PROFILE, ...(profile ?? null) };
    this.lastPull = null;
    this.recording.select(this.profile.recording ?? null);
    this.speeds = speeds ?? FLIGHT.speeds;
    this._applyProfile();
  }

  // Only the legacy oscillator synthesizes blade pulses. The recorded
  // voices already contain them. Silence both the base gain and its LFO.
  _applyProfile() {
    if (!this.ctx) return;
    if (this.profile.recording) this.engGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.025);
    const wantProp = !this.profile.recording && this.profile.mode === 'prop';
    if (!wantProp) {
      if (this._lfo) {
        try {
          this._lfo.stop();
          this._lfo.disconnect();
          this._lfoGain.disconnect();
        } catch {
          // already torn down — nothing to unwind
        }
        this._lfo = null;
        this._lfoGain = null;
      }
      return;
    }
    const hz = this.profile.thrumHz ?? HANGAR.audioDefaults.thrumHz;
    if (!this._lfo) {
      this._lfo = this.ctx.createOscillator();
      this._lfo.type = 'sine';
      this._lfoGain = this.ctx.createGain();
      this._lfoGain.gain.value = AUDIO.engineMaxGain * HANGAR.audioDefaults.thrumDepth;
      this._lfo.connect(this._lfoGain).connect(this.engGain.gain);
      this._lfo.start();
    }
    this._lfo.frequency.setTargetAtTime(hz, this.ctx.currentTime, 0.05);
  }

  /** Call from a user-gesture handler (autoplay policy). */
  resume() {
    if (!this._ensure()) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setMuted(muted, uiMuted = muted) {
    this.uiMuted = uiMuted;
    this.muted = muted;
    if (!this.ctx) return;
    const preferences = explorerPreferences();
    this.master.gain.setTargetAtTime(muted ? 0 : AUDIO.masterGain * preferences.master, this.ctx.currentTime, 0.08);
    this.ui?.gain.setTargetAtTime(uiMuted ? 0 : AUDIO.masterGain * preferences.master * preferences.effects, this.ctx.currentTime, 0.015);
    this.effects.gain.setTargetAtTime(preferences.effects, this.ctx.currentTime, 0.08);
    this.music.gain.setTargetAtTime(preferences.music * this.musicDuck, this.ctx.currentTime, this.musicDuck < 1 ? 0.6 : 0.08);
  }

  /** Chase the continuous bed toward the current speed. ~AUDIO.updateHz. */
  update(speedMps, boost, operations = null, cockpit = false, distanceM = 40, enginePower = 0.55, dynamics = null, engineSpool, flight, cloud = 0) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const P = this.profile;
    const S = this.speeds;
    const airborneMix = SCENIC_FLIGHTS_ON && flight && (!operations?.profile || dynamics?.active);
    const f = airborneMix
      ? airflow(speedMps, S) : Math.max(0, Math.min(1, speedMps / S.boost));

    // Wind dominates at speed; brightens as it strengthens
    const roll = operations?.grounded ? Math.min(1, speedMps / (operations.profile?.rotate || 60)) : 0;
    const brake = operations?.runway?.brake ?? (operations?.telemetry?.brake || 0);
    const contact = operations?.lastTouchdown;
    if (contact && contact !== this.lastTouchdown && roll > .2) this.contactAt = t;
    this.lastTouchdown = contact;
    const impact = Math.exp(-12 * (t - (this.contactAt ?? -10))) * Math.min(1, (contact?.sink || 0) / 2);
    const wheels=operations?.runway;
    const seam=wheels ? Math.pow(Math.max(0,Math.cos(wheels.rollM*(Math.PI*2/7.6))),10)*.16 : 0;
    const reverse=wheels?.reverse ? .36 : 0;
    const chirp=wheels ? Math.max(0,impact)*840 : 0;
    this.rollFilter.frequency.setTargetAtTime(85 + roll * (170 + brake * 210 + reverse*550)+chirp, t, .06);
    this.rollGain.gain.setTargetAtTime((.44 + brake * .28 + impact + seam + reverse) * roll * (cockpit ? 1 : .71), t, .035);
    // A little airframe rush under load, and a softer low-speed buffet.
    // Reuse the filtered wind bed so the recorded engine spools independently.
    const pressure = dynamics?.active ? Math.min(1, Math.max(0, dynamics.load - 1) / 9) : 0;
    const buffet = dynamics?.active ? (dynamics.buffet ?? Math.max(0, .55 - dynamics.margin)) : 0;
    // Shallow passes and loaded turns brighten the same filtered wind bed.
    // Keep cockpit attenuation and the ground / runway sound mix intact.
    let rush = 0, strain = 0;
    if (airborneMix && !operations?.grounded) {
      const low = Math.max(0, 1 - Math.max(0, flight.agl ?? Infinity) / 240);
      // An unloaded axial roll should not sound like a pull. For assisted
      // aircraft use actual turn rate, not the requested bank angle.
      const pull = dynamics?.active ? pressure : Math.min(1, Math.abs(flight.turnRate || 0) * speedMps / 40);
      const acceleration = Math.max(0, Math.min(1, (flight.airspeedRate || 0) / Math.max(1, flight.cfg?.accel ?? 1)));
      const approach = Math.min(1, Math.max(0, -Math.sin(flight.pitch || 0) * 3));
      const onset = Math.min(1, 4 * Math.max(0, pull - (this.lastPull ?? pull)));
      this.lastPull = pull;
      strain = Math.min(1, .8 * pull + .5 * onset + .5 * acceleration);
      rush = f * (.55*pull + .44*onset + low*(.45+.35*approach) + .58*acceleration + .22*cloud);
    } else this.lastPull = null;
    const surface = flight?.overWater ? Math.max(0, 1 - flight.agl / 95) * f : 0;
    const wind = AUDIO.windMaxGain * Math.min(1, Math.pow(f, 1.6) + .09*pressure + .18*buffet + .22*rush + .26*surface);
    this.windGain.gain.setTargetAtTime(wind * (cockpit ? 0.4 : 1), t, strain > .2 ? .09 : .23);
    const cutoff = 300 + (cockpit ? 1050 : 2400) * f + 130*pressure + 950*surface - 310*buffet + (cockpit ? 380 : 750)*rush;
    this.windFilter.frequency.setTargetAtTime(Math.max(120, cutoff), t, rush > 0 ? .12 : .3);

    // Engine pitch/volume ride cruise fraction; boost kicks the lowpass open.
    // 'wind' (the glider) has no engine at all — the bed is pure airflow.
    const cruiseF = operations?.lowSpeed ? operations.throttle : Math.min(1, speedMps / S.cruise);
    if (P.recording) {
      if (!this.muted) {
        if (!this.recording.voice) this.recording.load(this.ctx, this.effects);
        const fullPower = operations?.lowSpeed ? enginePower > 0.95 : boost;
        const delivered = P.mode === 'wind' ? f : engineSpool;
        this.recording.update(this.ctx, enginePower, fullPower, cockpit, distanceM, delivered, strain);
      }
      return;
    }
    const perspective = cockpit ? 0.64 : Math.min(1, Math.sqrt(75 / Math.max(1, distanceM)));
    const engK = P.mode === 'wind' ? 0 : P.gainMul * perspective;
    this.engGain.gain.setTargetAtTime(
      AUDIO.engineMaxGain * (0.35 + 0.65 * cruiseF) * engK,
      t,
      0.25
    );
    const hz = (45 + 85 * f + (boost ? 25 : 0)) * P.hzMul;
    this.engOsc1.frequency.setTargetAtTime(hz, t, 0.35);
    this.engOsc2.frequency.setTargetAtTime(hz, t, 0.35);
    this.engSub.frequency.setTargetAtTime(hz * 0.5 * P.subMul, t, 0.35);
    this.engFilter.frequency.setTargetAtTime(220 + (700 * f + (boost ? 500 : 0)) * (cockpit ? 0.55 : 1), t, 0.3);
  }

  /** Soft-lock acquired: rising two-tone blip. */
  lockBlip() {
    this._beep([[880, 0, 0.07], [1318, 0.08, 0.09]], 'square', 0.5);
  }

  /** Warp: fast riser + noise burst + settle. */
  warpSweep() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const g = ctx.createGain();
    osc.connect(g).connect(this.effects);
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(1600, t + 0.35);
    osc.frequency.exponentialRampToValueAtTime(120, t + 0.85);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(AUDIO.uiGain * 0.8, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    osc.start(t);
    osc.stop(t + 1);
    // wind slam that decays with the flash
    this.windGain.gain.cancelScheduledValues(t);
    this.windGain.gain.setValueAtTime(AUDIO.windMaxGain, t);
  }

  /** UI confirm tick. */
  click() {
    this._beep([[1200, 0, 0.045]], 'square', 0.3);
  }

  /** Cinema title: a soft glass tick when menu focus moves (sine, far quieter than click). */
  uiFocus() {
    this._beep([[2350, 0, 0.03]], 'sine', 0.09, this.ui);
  }

  /** Cinema title: a two-note confirm chime for the title's actions. */
  uiConfirm() {
    this._beep([[784, 0, 0.11], [1175, 0.07, 0.16]], 'sine', 0.22, this.ui);
  }

  uiBack() { if (menuSound) this._beep([[740,0,.09],[494,.05,.12]], 'sine', .17, this.ui); }
  uiToggle() { if (menuSound) this._beep([[1175,0,.075]], 'sine', .16, this.ui); }
  uiTab() { if (menuSound) this._beep([[880,0,.08],[988,.045,.07]], 'sine', .14, this.ui); }
  flapTick() { if (menuSound) this._beep([[238,0,.041]], 'triangle', .24, this.ui); }
  stampThunk() { if (menuSound) this._beep([[116,0,.13],[78,.014,.16]], 'triangle', .66, this.ui); }
  passTear() { if (menuSound) this._beep([[950,0,.06],[690,.035,.05],[445,.071,.06]], 'triangle', .15, this.ui); }
  arrivalSwell(sec) {
    if (!menuSound || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const oscillator = this.ctx.createOscillator(), gain = this.ctx.createGain();
    oscillator.frequency.setValueAtTime(196, t);
    oscillator.frequency.exponentialRampToValueAtTime(294, t + sec);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(AUDIO.uiGain * .18, t + sec * .3);
    gain.gain.linearRampToValueAtTime(0, t + sec);
    oscillator.connect(gain).connect(this.effects);
    oscillator.start(t);
    oscillator.stop(t + sec);
  }

  /**
   * Round 18 — near miss: a bandpassed noise sweep whose centre frequency
   * DROPS an order of magnitude in 350 ms. That falling formant is the
   * Doppler cue the ear reads as "something big just went past", which is
   * why this is noise-through-a-sweeping-bandpass rather than the tonal
   * `_beep` idiom the spot/lock stings use — a near miss should feel like
   * air, not like UI.
   */
  whooshSting() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.45);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 3.2;
    bp.frequency.setValueAtTime(2600, t);
    bp.frequency.exponentialRampToValueAtTime(320, t + 0.35);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(AUDIO.uiGain * 0.85, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    src.connect(bp).connect(g).connect(this.effects);
    src.start(t);
    src.stop(t + 0.45);
  }

  /**
   * Round 18 — impact. A5 GRAVITY calls this optional-chained
   * (`audio.crashThud?.()`), so a pre-merge tree simply has no sound. Sine
   * body pitch-dropping into the sub plus a short lowpassed noise crack.
   */
  crashThud(water = false) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(32, t + 0.5);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(AUDIO.uiGain * 1.4, t + 0.015);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    osc.connect(og).connect(this.effects);
    osc.start(t);
    osc.stop(t + 0.8);

    const duration = water ? .85 : .35;
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(water ? 5900 : 1800, t);
    lp.frequency.exponentialRampToValueAtTime(water ? 550 : 220, t + duration - .05);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(AUDIO.uiGain, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + duration - .01);
    src.connect(lp).connect(ng).connect(this.effects);
    src.start(t);
    src.stop(t + duration + .01);
  }

  /**
   * Round 18 — the shared output bus, for `lib/fly/music-director.js`.
   *
   * The music layers MUST hang off this master gain, not ctx.destination:
   * that is the single ramp `setMuted` moves, so the sound toggle and every
   * future master fade keep governing the score for free.
   *
   * Deliberately does NOT call _ensure(): the AudioContext's creation stays
   * owned by the first user gesture exactly as before, so nothing about the
   * audio lifecycle changes. The director just retries on its next tick.
   *
   * @returns {{ctx: AudioContext, master: GainNode}|null}
   */
  bus() {
    if (!this.ctx) return null;
    return { ctx: this.ctx, master: this.music };
  }

  /** Short, distinct discovery / activity / journey confirmations. */
  adventureCue(event) {
    const finish=event==='adventure_completed',activity=event==='activity_complete';
    this._beep(finish?[[392,0,.22],[494,.12,.25],[587,.24,.35],[784,.4,.5]]:activity?[[523,0,.12],[659,.11,.18],[784,.22,.26]]:[[440,0,.1],[659,.13,.2]],'sine',.3);
  }

  /** Inspect card open: three-note codex riser. */
  cardFanfare() {
    this._beep(
      [
        [660, 0, 0.06],
        [880, 0.07, 0.06],
        [1320, 0.14, 0.1],
      ],
      'square',
      0.4
    );
  }

  /** New spot logged: two-tone stamp — pitch rises with the rarity tier. */
  spotBlip(tierIndex = 0) {
    const base = 740 + tierIndex * 130;
    this._beep(
      [
        [base, 0, 0.07],
        [base * 1.5, 0.08, 0.12],
      ],
      'triangle',
      0.55
    );
  }

  _beep(notes, type, gainScale, bus = this.effects) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    for (const [hz, at, dur] of notes) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = hz;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(AUDIO.uiGain * gainScale, t0 + at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
      osc.connect(g).connect(bus);
      osc.start(t0 + at);
      osc.stop(t0 + at + dur + 0.05);
    }
  }

  dispose() {
    this.recording.select(null);
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
