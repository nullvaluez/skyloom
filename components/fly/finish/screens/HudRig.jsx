'use client';
/* eslint-disable react-hooks/immutability -- runtime is the imperative simulation handle, not React state. */
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { FINISH_SCREENS_CFG } from '@/lib/fly/finish-line';
import { graphicsReviewOn } from '@/lib/fly/satellite-visuals';
import { readReducedMotion } from '@/lib/fly/immersive';
import { useFlyStore } from '@/stores/fly-store';
import { HudBatch, NIGHT } from '@/lib/fly/finish/screens/hud-batch';
import { LumaGrid } from '@/lib/fly/finish/screens/hud-luma';
import { Labels, projectPoint } from '@/lib/fly/finish/screens/hud-labels';
import { LOW_FT, Radius, drawBall, drawHeading, drawNumbers, drawPath, drawPitch, drawPlace, drawPrompt, textHalf } from '@/lib/fly/finish/screens/hud-layout';
import { drawRun } from '@/lib/fly/finish/screens/hud-run';
import { createPrompts } from '@/lib/fly/finish/screens/prompts';
import { hudModel } from '@/lib/fly/finish/screens/hud-model';
import { placeAt } from '@/lib/fly/finish/screens/place';
import { playerSettings } from '@/lib/fly/finish/screens/player-settings';
import { forgetInks, inkWords } from '@/lib/fly/finish/screens/word-ink';
import { MedalPress } from '@/lib/fly/finish/screens/medal';
import { MapView } from '@/lib/fly/finish/screens/map-view';
import { passageView } from '@/lib/fly/finish/arrival/jump';
import { beat } from '@/lib/fly/finish/pace/beat';

const UNITS_SEC = 20;
const PLACE_SEC = 3.6; // the name of a place just reached stands
const LOOK_MS = { flight: 240, menu: 90 }; // between two looks at the picture's brightness; reading back costs the main thread
const toward = (v, to, step) => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));

/** The flight view is up: flying, nothing over it, and the picture is the player's own. */
export function flightViewUp(s, runtime) {
  return s.screen === 'flight' && s.phase === 'flying' && !runtime.stage?.mode && s.cameraMode !== 'photo' && !runtime.finishFlight?.film.clean &&
    !s.atlasOpen && !s.logbookOpen && !s.hangarOpen && !s.airportWatch && !s.airportBrowserOpen && !runtime.worldLoading;
}

/** Marks other areas ask for (runtime.hud), drawn with this frame's batch. */
function createHudApi() {
  const queue = [];
  const api = { queue, drawsRun: FINISH_SCREENS_CFG.run === true }; // the figures of a run (runtime.run) are drawn here
  for (const kind of ['text', 'line', 'ring', 'tri', 'bracket']) api[kind] = (group, ...args) => { queue.push([kind, group, args]); };
  return api;
}

/** What the map's own marks keep clear of: the words beside it and the keys at its foot. */
function mapFrame(map, w, h, u) {
  const box = map.words?.getBoundingClientRect(), keys = map.words?.parentElement.querySelector('.sk-map-hints')?.getBoundingClientRect();
  return map.v = { w, h, u, words: box ? [box.left - 30 * u, box.top - 30 * u, box.right, box.bottom + 20 * u] : [0, 0, 0, 0], keys: keys ? [keys.left - 10 * u, keys.top - 6 * u, keys.right + 10 * u, keys.bottom + 6 * u] : [0, 0, 0, 0] };
}

/** The HUD: drawn over the finished picture, with the camera that made it. */
export function HudRig({ runtime }) {
  const renderer = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const rig = useRef(null);

  useEffect(() => {
    const batch = new HudBatch(renderer);
    const luma = new LumaGrid(renderer);
    const labels = new Labels(runtime);
    const release = labels.attach();
    const api = createHudApi();
    const prompts = createPrompts();
    rig.current = { batch, luma, press: new MedalPress(renderer), way: passageView(renderer, runtime), labels, api, prompts, radius: new Radius(), frames: -1, last: 0, inkAt: 0, cut: '', cutAt: 0, fade: 0, dip: 0, wall: 0, up: 0, words: 1, low: 0, thrust: 1, throttle: 0, horizon: 0, ladder: 0, alarm: false, place: { name: '', shown: '', left: 0, alpha: 0, next: 0 }, ms: new Float32Array(300), at: 0 };
    runtime.hud = api;
    runtime.prompts = prompts;
    runtime.luma = luma;
    runtime.medals = rig.current.press;
    // What the first map, the first long way and the first medal need (mounts.jsx says when).
    runtime.warmPassage = () => { rig.current?.way.warm(); rig.current?.press.warm(); };
    runtime.map = new MapView(runtime, rig.current.way);
    runtime.hudMs = rig.current.ms; // the last 300 frames of this rig on the main thread, for the review
    return () => {
      release();
      batch.dispose();
      rig.current.press.dispose();
      rig.current.way.dispose();
      runtime.map.dispose();
      luma.dispose();
      if (runtime.hud === api) runtime.hud = runtime.prompts = runtime.luma = runtime.medals = runtime.hudMs = runtime.map = null;
      rig.current = null;
    };
  }, [renderer, runtime]);

  useFrame(() => { rig.current?.luma.collect(); }, -1000);

  useFrame(() => beat.canvas(() => {
    const r = rig.current;
    const main = renderer.__flyMainDraw;
    // The composer may keep the last picture for a frame; drawing then would land on an empty canvas, unless the Earth fills it.
    if (!r || !r.batch.ready || (main && main.frames === r.frames && !r.way.covers(runtime.passage) && !runtime.map.covers)) return;
    if (main) r.frames = main.frames;
    const now = performance.now();
    const dt = Math.min(0.1, (now - r.last) / 1000);
    r.last = now;
    // On a long way the Earth stands before the picture; words and shade are then its own.
    const earth = r.way.frame(dt, runtime.passage, runtime.geo, size.width, size.height, window.__flySunOverride);
    if (!earth && runtime.passage?.leaving) runtime.passage = null;
    const map = runtime.map.earth(dt, size.width, size.height, window.__flySunOverride);
    const store = useFlyStore.getState();
    const state = runtime.flightState;
    const preview = !!runtime.hudPreview; // the settings show the instruments they change
    const told = runtime.run?.state === 'finished'; // a result has the picture to itself (GAME)
    const up = !!state && (preview || (!told && flightViewUp(store, runtime) && !r.way.covers(runtime.passage)));
    r.luma.everyMs = up && !preview ? LOOK_MS.flight : LOOK_MS.menu;
    // After a cut the first look at the new picture decides, without the hesitation that keeps inks calm in flight.
    const cut = `${state?.view.cut}/${store.warpEpoch}/${store.screen}`;
    if (cut !== r.cut) { r.cut = cut; r.cutAt = now; r.luma.last = -Infinity; }
    if (r.cutAt && r.luma.of >= r.cutAt) { r.cutAt = 0; forgetInks(); r.batch.inks.clear(); }
    r.luma.sample(now);
    r.labels.live = up && store.cameraMode !== 'cinema';
    r.fade = toward(r.fade, up ? 1 : 0, dt / (up ? 0.4 : 0.15));
    r.up = up ? r.up + dt : told ? r.up : 0;
    const { batch: h } = r;
    const w = size.width;
    const u = Math.min(size.height, (w * 9) / 16) / 1080;
    const { others } = runtime;
    if (others) { others.w = w; others.h = size.height; }
    r.wall = toward(r.wall, runtime.wall ?? 0, dt / 0.25);
    const dip = Math.max(r.wall, r.dip = Math.max(runtime.stage?.dip ?? 0, r.dip - dt / 0.3)); // a dark that the stage leaves at once still goes softly
    const darken = () => { // over the picture, under the instruments, however far those have come
      if (dip <= 0) return;
      const { fade } = h;
      h.fade = 1;
      h.box(w / 2, size.height / 2, w / 2, size.height / 2, 0, { color: NIGHT, alpha: dip, edge: 0 });
      h.fade = fade;
    };
    const bare = window.__reviewNoHud && graphicsReviewOn();
    if (!bare && r.luma.ready && now - r.inkAt > r.luma.everyMs) { r.inkAt = now; inkWords(r.luma, { w, h: size.height, u }, now); }
    if (map && !bare) {
      const v = mapFrame(runtime.map, size.width, size.height, u);
      h.begin({ ...v, dt, grid: r.luma, mode: 'light', fade: runtime.map.alpha });
      runtime.map.marks(dt, now, v, h);
      h.draw();
      r.press.draw(dt, w, size.height, runtime.sky?.light, readReducedMotion());
      r.ms[r.at = (r.at + 1) % r.ms.length] = performance.now() - now;
      return;
    }
    if (others?.mode === 'sky' && r.fade <= 0 && !bare) { // from high above: heights, places, the way over there
      h.begin({ w, h: size.height, u, dt, grid: r.luma, mode: 'light' });
      others.marks(h, { u });
      h.draw();
      r.ms[r.at = (r.at + 1) % r.ms.length] = performance.now() - now;
      return;
    }
    if (r.fade <= 0 || !state || bare) {
      r.api.queue.length = 0;
      if (dip > 0) { // the stage camera cuts behind a short dark
        h.begin({ w, h: size.height, u: 1, dt, grid: r.luma, mode: 'light' });
        darken();
        h.draw();
      }
      if (!bare) r.press.draw(dt, w, size.height, runtime.sky?.light, readReducedMotion());
      return;
    }
    const set = playerSettings();
    const v = { w, h: size.height, u, cx: w / 2, cy: size.height / 2, half: textHalf(w, size.height, set.hudWidth) };
    h.begin({ ...v, dt, grid: r.luma, mode: set.hudInk, fade: r.fade });
    darken();
    const m = hudModel(runtime);
    const busy = ['armed', 'running'].includes(runtime.run?.state); // on a line nobody talks about anything else
    // One thing is said at a time: a warning, then a sentence, then the name of the place, then who else is in the air. The lower one waits for its turn.
    const { place } = r;
    if (now > place.next && runtime.geo && !preview) {
      place.next = now + 2000;
      const { name } = placeAt(runtime.geo.y, runtime.geo.x);
      if (name !== place.name) Object.assign(place, { name, left: PLACE_SEC });
    }
    const { alarm } = r;
    r.alarm = false;
    const line = busy || runtime.run?.state === 'coming'; // the first line is being laid
    const { split, missAt } = runtime.run ?? {};
    const figure = busy && now - Math.max(split?.at ?? 0, missAt ?? 0) < 1500; // a number stands before the eye (hud-run.js): a new sentence waits, one that is there stays
    const out = !!runtime.foot?.on; // FOOT: out of the aircraft there are no instruments: what is said, and what the pilot has to see (words)
    const landing = !out && ['approach', 'flare', 'roll', 'stopped', 'off'].includes(runtime.landing?.phase); // LANDING: then nobody talks about anything else either
    const said = r.prompts.step(now, dt, out ? 8 : line || landing ? 4 : 0, alarm || place.alpha > 0 || (figure && !r.saying));
    r.saying = said?.alpha > 0;
    const named = !out && !line && !landing && !said && !alarm && !preview && store.hudMode !== 'clean' && place.left > 0 && !!place.name;
    if (place.alpha === 0) place.shown = place.name;
    else if (place.shown !== place.name) place.left = PLACE_SEC;
    place.alpha = toward(place.alpha, named && place.shown === place.name ? 1 : 0, dt / 0.4);
    if (place.alpha === 1) place.left -= dt;
    const scale = set.hudScale;
    const inside = state.view.inside;
    const film = (out || store.cameraMode === 'cinema' || runtime.address?.view) && !preview; // two aircraft seen from beside them: a picture without instruments, only what is said
    const clean = store.hudMode === 'clean' || film;
    const full = store.hudMode === 'instruments';

    const { k } = state;
    const project = (x, y, z) => {
      const p = projectPoint(camera.position.x + x * k * 4000, camera.position.y + y * 4000, camera.position.z + z * k * 4000, camera, v.w, v.h, {});
      return p.behind ? null : p;
    };
    r.radius.step(state.view.box, v.h, v.u, v.half, dt, r.up < 0.1);
    const sides = r.radius.sides(state.view.box, v.h, v.u, v.w, dt, r.up < 0.1);
    const box = state.view.box;
    const ax = v.cx + (box.x * v.h) / 2;
    const ay = v.cy - (box.y * v.h) / 2;
    const reach = (box.halfW * v.h) / 2;
    const clear = (x, y) => !inside && (Math.hypot(x - ax, y - ay) < reach || (Math.abs(Math.abs(x - v.cx) - sides[x < v.cx ? 0 : 1] - 60 * v.u) < 110 * v.u && Math.abs(y - v.cy + 40 * v.u) < 90 * v.u));
    if (!preview && !film) r.labels.draw(h, v, camera, { clear, scale, dt, quiet: line || landing || !!said || alarm || place.alpha > 0 });
    if (!preview && !film && !line) runtime.wing?.words(h, v, scale, inside); // WING: what he dares us to, and how it stands
    const land = !preview && !film && (!line || runtime.landing?.strip) ? runtime.landing?.words?.(h, v, { m, scale, inside, sides, clean, now, dt, project: (x, y, z) => projectPoint(x - runtime.origin.anchor.x, y, z - runtime.origin.anchor.z, camera, v.w, v.h, {}) }) : null; // LANDING: how fast to be, how much runway is left, and whether it works; `land` says what it draws itself
    if (!preview && !film && !line) runtime.sleigh?.marks(h, v, { camera, headingDeg: m.hdgDeg, scale, tape: !inside && !clean, project: (x, y, z) => projectPoint(x, y, z, camera, v.w, v.h, {}) }); // AIRCRAFT: one golden star
    if (!preview) runtime.address?.marks(h, v, { camera, scale, dt, out, quiet: line || landing, project: (x, y, z) => projectPoint(x - runtime.origin.anchor.x, y, z - runtime.origin.anchor.z, camera, v.w, v.h, {}) }); // ADDRESS: one amber ring round his house

    if ((!inside && !clean) || preview) {
      if (Math.abs(m.throttle - r.throttle) > 0.02 || m.burner > 0.05) r.thrust = 1.6;
      r.throttle = m.throttle;
      r.thrust = Math.max(full ? 1 : 0, r.thrust - dt);
      r.words = toward(r.words, r.up < UNITS_SEC || full ? 1 : 0, dt / 0.6);
      // PHYSICS knows what is in the way and what is a landing. Without it: wheels out means landing, and a line is flown low, so it shouts later there.
      const landing = state.surf.gear > 0.5 || m.vsFpm > -300;
      const ttg = runtime.flight?.world ? (state.danger > 0.6 && !runtime.run?.onLine ? 0 : Infinity) : landing ? Infinity : (m.aglFt / -m.vsFpm) * (busy ? 240 : 60);
      r.alarm = ttg < 6 && !preview; // "Pull up" is on the picture (hud-layout.js)
      r.low = toward(r.low, m.aglFt < LOW_FT * (r.low > 0 ? 1.06 : 1) ? 1 : 0, dt / 0.4);
      drawNumbers(h, v, m, { sides, scale, words: r.words, low: r.low, thrustSeen: Math.min(1, r.thrust), ttg, blink: 0.65 + 0.35 * Math.cos(now / 90), speed: !preview, own: land, run: preview ? null : runtime.finishGame?.low });
      drawHeading(h, v, m, scale, !busy || !r.api.drawsRun); // on a line the clock stands there
      const steep = Math.abs(state.pitch) > 0.35 || Math.abs(Math.asin(m.fpv[1])) > 0.35 || Math.abs(state.bank) > 1.05;
      r.ladder = toward(r.ladder, steep ? 1 : 0, dt / 0.3);
      r.horizon = toward(r.horizon, Math.abs(state.bank) > 1.05 || (runtime.sky?.air.inCloud ?? 0) > 0.5 ? 1 : 0, dt / 0.3);
      if (r.ladder > 0 || r.horizon > 0) {
        h.group('pitch', v.cx - 200 * v.u, v.cy - 160 * v.u, v.cx + 200 * v.u, v.cy + 160 * v.u);
        drawPitch(h, v, m, (az, el) => project(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)), { horizon: r.horizon, ladder: r.ladder, scale });
      }
    }
    const p = preview || film ? null : project(m.fpv[0], m.fpv[1], m.fpv[2]);
    if (p && !inside) {
      h.group('path', p.x - 14 * v.u, p.y - 14 * v.u, p.x + 14 * v.u, p.y + 14 * v.u, true);
      (land?.marker ?? drawPath)(h, p.x, p.y, v.u * scale);
    }
    const { near, on, distance, ball } = state.deck; // PHYSICS: from the seat as well
    if (p && near && !on && distance > 0 && distance < 3200 && state.surf.gear > 0.5) {
      const x = p.x - 74 * v.u * scale;
      h.group('ball', x - 26 * v.u, p.y - 38 * v.u, x + 26 * v.u, p.y + 38 * v.u, true);
      drawBall(h, x, p.y, v.u * scale, ball, now);
    }
    if (r.api.drawsRun && runtime.run && !preview) drawRun(h, v, runtime.run, now, (at) => projectPoint(at.x - runtime.origin.anchor.x, at.y, at.z - runtime.origin.anchor.z, camera, v.w, v.h, {}), scale, inside);
    if (r.saying) drawPrompt(h, v, said.prompt, said.alpha, scale);
    if (!out) runtime.foot?.refuses?.draw(h, v, { scale, dt }); // FOOT: J, and the door does not go
    if (place.alpha > 0) drawPlace(h, v, place.shown, place.alpha, scale);
    if (out) runtime.foot.words?.(h, v, { scale, now, dt, project: (x, y, z) => projectPoint(x - runtime.origin.anchor.x, y, z - runtime.origin.anchor.z, camera, v.w, v.h, {}) });
    for (const [kind, group, args] of r.api.queue) {
      const [x, y] = kind === 'text' ? [args[1], args[2]] : args;
      h.group(group, x - 30 * v.u, y - 30 * v.u, x + 30 * v.u, y + 30 * v.u, true);
      h[kind](...args);
    }
    r.api.queue.length = 0;
    h.draw();
    r.press.draw(dt, w, size.height, runtime.sky?.light, readReducedMotion());
    r.ms[r.at = (r.at + 1) % r.ms.length] = performance.now() - now;
  }), 50);
  return null;
}
