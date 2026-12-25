import { setCinemaEffectLevel } from '../../cinema-policy';
import { cadenceState, frameCadence, governorHeld, noteCadence } from '../../frame-api';
import { lastWorkMs } from '../../pace-adapt';
import { playerSettings } from '../screens/player-settings.js';
import { flyView } from './view.js';

/**
 * The render scale follows the card's own time, never the length of a frame.
 * Under load the picture is rebuilt from fewer samples for a while; nothing is
 * ever taken out of the world.
 *
 * The timer runs from a frame's first draw to its last, so while the page is
 * still handing draws over it holds the page's time too. The page's own clock
 * runs beside it: pictures in which the page stood still say nothing about the
 * card, and only what the card still does after the last draw can be made
 * shorter by a smaller picture.
 */
const STEPS = [1, 0.92, 0.84, 0.77, 0.72, 0.667, 0.62, 0.58, 0.54, 0.5];
const MOST = 0.82, EASY = 0.54, BEHIND = 0.35; // of a frame at 60 a second: over 13.7 ms it steps down, under 9 it climbs in any case; and of those 13.7 so much must lie after the page's last draw
const LOOK = 45, ENOUGH = 20, TICK_S = 0.1; // readings it looks back on; before so many it decides nothing; and how often
const DOWN_S = 0.2, UP_S = 1.5, REST_S = 1.2, FLOOR_S = 8;
const LOW = 0.58, DEEP_S = 1.5; // under this the picture is soft in motion: only for a card that is a third over its time there, and for so long
const LOADS_S = 3; // behind a curtain and so long after it, or after a jump, the card takes in a new place: that is no measure for flight
const FOLLOWS = 0.65; // until a change of size has shown it: the part of the card's time that follows the size
const SHY_S = 30, SOON_S = 4, NEW_S = 20; // a size the card could not hold is not tried again for so long; soon again as long as the place is still new and streams in

/** The player asked for every pixel, whatever it costs. */
const full = () => playerSettings().renderScale === 'full';
/** Samples about as many pixels as a 2560x1440 picture has, whatever the screen: two thirds at 5120x1440. */
const startStep = (pixels) => {
  const want = Math.min(1, Math.max(0.58, Math.sqrt(3.4e6 / pixels)));
  return STEPS.reduce((best, s, i) => (Math.abs(s - want) < Math.abs(STEPS[best] - want) - 1e-6 ? i : best), 0);
};

const middle = (a) => a.sort((x, y) => x - y)[a.length >> 1];

export function createScale(gl) {
  const ctx = gl.getContext();
  let ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2');
  const waiting = [], spare = [], recent = [], shut = STEPS.map(() => 0); // s until a step that was too much may be tried again
  let step = 0, start = 0, pixels = 0, query = null, opened = 0, place, loads = LOADS_S, there = 0, tick = 0, over = 0, under = 0, rest = 0, floor = 0, told = 0, effects = 0, slope = null, before = null;
  const stats = { gpuMs: null, pageMs: null, tailMs: null, targetMs: 13, changes: 0 }; // the card, the page beside it, the card after the page's last draw
  const held = () => window.__flyGovPin === 'hold' || governorHeld();

  function targetFps() {
    const hz = cadenceState().displayHz || 60, mode = frameCadence();
    if (mode === '30') return 30;
    return mode === 'display' ? (hz >= 100 ? Math.round(hz / 2) : hz) : Math.min(60, hz);
  }
  /** What was measured until now says nothing about what comes. */
  function forget() { recent.length = 0; for (const w of waiting) w.old = true; stats.gpuMs = stats.tailMs = null; over = under = 0; }
  function read() {
    while (waiting.length && ctx.getQueryParameter(waiting[0].query, ctx.QUERY_RESULT_AVAILABLE)) {
      const { query: q, page, old } = waiting.shift(), ms = ctx.getQueryParameter(q, ctx.QUERY_RESULT) / 1e6;
      spare.push(q);
      if (old || ctx.getParameter(ext.GPU_DISJOINT_EXT) || !(ms > 0)) continue;
      recent.push({ ms, page }); if (recent.length > LOOK) recent.shift();
    }
  }
  function judge() {
    if (recent.length < ENOUGH) return;
    const page = middle(recent.map((r) => r.page)), fair = recent.filter((r) => r.page <= 1.3 * page + 0.5);
    stats.pageMs = page; stats.gpuMs = middle(fair.map((r) => r.ms)); stats.tailMs = middle(fair.map((r) => Math.max(0, r.ms - r.page)));
  }
  function move(by) {
    const next = Math.min(STEPS.length - 1, Math.max(0, step + by));
    if (next === step) return;
    if (next > step) shut.fill(there < NEW_S ? SOON_S : SHY_S, 0, step + 1);
    before = ext ? { tail: stats.tailMs, step } : null;
    step = next; rest = REST_S; stats.changes++;
    forget();
  }
  /** Some time after a change: what a pixel costs the card. */
  function learn() {
    const size = STEPS[step] ** 2, seen = Math.max(0, (stats.tailMs - before.tail) / (size - STEPS[before.step] ** 2));
    slope = slope == null ? seen : (slope + seen) / 2; before = null;
  }

  return {
    stats, steps: STEPS,
    get value() { return STEPS[step]; },
    /** The scale for a frame of this output size. */
    current(out) {
      if (out.x * out.y !== pixels) { pixels = out.x * out.y; step = start = startStep(pixels); forget(); }
      return full() ? 1 : STEPS[step];
    },
    /** at: where one flies, another value after every jump. covered: a curtain is down. */
    begin(at, covered) {
      if (at !== place) { // another place: nothing learnt holds, and the last one's size is no measure for it
        place = at; loads = LOADS_S; there = 0; slope = before = null; shut.fill(0); forget();
        step = start;
      }
      if (covered) { loads = LOADS_S; there = 0; forget(); }
      if (!ext || held() || loads > 0) return;
      query = spare.pop() ?? ctx.createQuery();
      ctx.beginQuery(ext.TIME_ELAPSED_EXT, query); opened = performance.now();
    },
    end(dt) {
      if (query) { waiting.push({ query, page: performance.now() - opened }); ctx.endQuery(ext.TIME_ELAPSED_EXT); query = null; }
      if (ext) read();
      const fps = targetFps(), frame = 1000 / fps, last = step === STEPS.length - 1, most = (stats.targetMs = frame * MOST);
      told += dt;
      if (told > 0.25) {
        told = 0;
        noteCadence({ refresh: cadenceState().displayHz, locked: null, targetFps: fps, rung: step, latched: last && effects > 0 });
        (window.__flyStats ??= {}).image = { scale: STEPS[step], render: [flyView.renderW, flyView.renderH], ...stats, effects };
      }
      loads -= dt; rest -= dt; tick += dt; there += dt;
      for (let i = 0; i < shut.length; i++) shut[i] -= dt;
      if (held() || full() || dt > 0.25 || flyView.cut) { over = under = 0; return; }
      if (!ext) { // without a timer a late frame beside an idle page is the card's; sharper than the start it never gets
        const late = dt * 1000 > 1.15 * frame && lastWorkMs() < 0.6 * frame;
        over = late ? over + dt : Math.max(0, over - dt / 4); under = late ? 0 : under + dt;
        if (over > DOWN_S && !last && rest <= 0) move(1); else if (under > 10 && step > start) move(-1);
        return;
      }
      if (tick < TICK_S) return;
      const passed = tick; tick = 0; judge();
      const { gpuMs: ms, tailMs: tail } = stats;
      if (ms == null) return;
      if (before && rest <= 0) learn();
      over = ms > most && tail > BEHIND * most ? over + passed : 0;
      const more = step ? (slope ?? (FOLLOWS * ms) / STEPS[step] ** 2) * (STEPS[step - 1] ** 2 - STEPS[step] ** 2) : 0;
      under = step && !(shut[step - 1] > 0) && (ms < EASY * frame || ms + more < 0.97 * most) ? under + passed : 0;
      floor = last && over ? floor + passed : 0;
      if (floor > FLOOR_S && !effects) setCinemaEffectLevel((effects = 1));
      if (rest > 0) return;
      const deep = STEPS[step] <= LOW;
      if (!last && (deep ? over >= DEEP_S && ms > 1.3 * most : over >= DOWN_S)) move(deep || ms < 1.3 * most ? 1 : 2);
      else if (under >= UP_S) { move(-1); if (effects && step < STEPS.length - 3) setCinemaEffectLevel((effects = 0)); }
    },
    /** The old context took its queries with it. */
    reset() { ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2'); waiting.length = spare.length = 0; query = null; forget(); },
    /** Review: hold one step. */
    set(s) { step = STEPS.reduce((b, v, i) => (Math.abs(v - s) < Math.abs(STEPS[b] - s) ? i : b), 0); },
    dispose() { for (const q of [...waiting.map((w) => w.query), ...spare]) ctx.deleteQuery(q); if (effects) setCinemaEffectLevel(0); },
  };
}
