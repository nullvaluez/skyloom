import { BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Vector2, Vector3, Vector4 } from 'three';
import { shareBendUniforms } from '../../toy-world/world-bend.js';
import { lag } from '../flight/core.js';
import { frameData } from '../image/frame-block.js';
import { GAP, PART, ROW, STATIONS, createMarksMaterials } from './marks-shader.js';

/**
 * How the runway answers somebody who lands on it. Lamps lie in its surface, dark until one means to come down: a box of
 * them burns where the wheels will meet it, with a wing to each side of the runway, a bar across it where the aircraft will stand. They never move; light goes
 * from one row to the next, as the numbers of runtime.landing do. When the landing is taken, a wave of light wakes the
 * edge lamps from the far end to the threshold; at the touch another runs ahead to the bar. Amber is what one steers
 * toward, green holds, red lies past the end. On a take-off the same bar lies where the wheels will leave the ground.
 *
 * Two draws of one program; nothing is made or sent to the card in a frame but a few numbers.
 */
export const MARKS = {
  half: 37.5, // m, half the box along the runway
  wake: 0.55, // s the wave takes from the far end to the threshold
  glide: [0.12, 0.36, 160], // s the box and the bar take to a place close by, and to one so many metres away
  rise: 0.1, // s a wave takes to its full light
  slot: [0.7, 0.6, 0.3], // landing.slot this high for so many seconds is in it, below the last it is out again
  hold: 25, // m of height under which it stays what it was: in the flare speed runs out as it should
  day: 9e4, night: 1.6e4, // candela of one lamp
  rest: 2.6, // s the bar burns on under an aircraft that stands
  room: 150, // m of runway left behind the bar of a take-off: less is tight
  hues: { white: [1, 0.9, 0.74], amber: [1, 0.5, 0.06], green: [0.04, 1, 0.2], red: [1, 0.06, 0.03] },
};
const EDGES = 84; // edge lamps a side, at most
const ACROSS = 24; // lamps each side of the middle line, at most
const BEFORE = 240, BEYOND = 900; // m of ground sampled round the strip
const AGAIN = 1; // s between two looks at the ground: the airfield may still be built while one is far out

/** Light on its way to a new place starts and ends gently, however far that jumped: a critically damped spring, stiff enough
 * for a place that only drifts and soft for one that leaps. S[v]: its speed. */
function glide(x, to, S, v, dt) {
  const [near, far, leap] = MARKS.glide, w = 2 / (near + (far - near) * Math.min(1, Math.abs(x - to) / leap)), q = w * dt, less = 1 / (1 + q + 0.48 * q * q + 0.235 * q * q * q), off = x - to, step = (S[v] + w * off) * dt;
  S[v] = (S[v] - w * step) * less;
  return to + (off + step) * less;
}

/** The lamps, by row and place in it; which are lit is the shader's affair. */
function lampParts() {
  const parts = [];
  for (const side of [-1, 1]) for (let i = 0; i < EDGES; i++) parts.push(PART.edge, i, side, 0);
  for (const side of [-1, 1]) for (let i = -10; i <= 10; i++) parts.push(PART.side, i, side, 0);
  for (const end of [-1, 1]) for (let i = -1; i <= 1; i++) for (let j = -ACROSS; j <= ACROSS; j++) parts.push(PART.end, i, j, end);
  for (let i = -1; i <= 1; i++) for (let j = -ACROSS; j <= ACROSS; j++) parts.push(PART.bar, i, j, 0);
  for (const side of [-1, 1]) for (let i = -1; i <= 1; i++) for (let j = 0; j < 4; j++) parts.push(PART.wing, i, side, j);
  return new Float32Array(parts);
}
function instanced(position, index, parts) {
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setIndex(index);
  g.setAttribute('aPart', new InstancedBufferAttribute(parts, 4));
  g.instanceCount = parts.length / 4;
  return g;
}

export function createLandingMarks({ runtime }) {
  const u = shareBendUniforms({
    uStation: { value: Array.from({ length: STATIONS }, () => new Vector4()) }, uFrom: { value: new Vector2(0, 1) }, uSize: { value: new Vector2(2560, 1440) },
    uMist: { value: 0 }, uRain: { value: 0 }, uWet: { value: 0 }, uDark: { value: 0 }, uPull: { value: 0 }, uPower: { value: 0 }, uGlass: { value: 0 }, uShut: { value: 1 }, uShine: { value: 0 },
    uEdge: { value: new Vector4(0, 0, 0, 0) }, // m along of the first, m between two, m from the middle, how much
    uBox: { value: new Vector4(0, 0, 0, 0) }, // m along, half its length, half its width, how much
    uBar: { value: new Vector4(0, 0, 0, 0) }, // m along, where it was just now, half its width, how much
    uWave: { value: new Vector4(0, 0, 0, 0) }, // the one that wakes the runway: m along, how much; the one that runs ahead at the touch
    uWhite: { value: new Vector3(...MARKS.hues.white) }, uBoxHue: { value: new Vector3() }, uBarHue: { value: new Vector3() },
  });
  const materials = createMarksMaterials(u);
  const group = new Group();
  group.name = 'landing-marks';
  group.matrixAutoUpdate = false;
  const grid = [], tri = [];
  for (let i = 0; i <= 8; i++) { grid.push(-1, i / 4 - 1, 0, 1, i / 4 - 1, 0); if (i) tri.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1); }
  const add = (name, geometry, material, order) => {
    const mesh = new Mesh(geometry, material);
    Object.assign(mesh, { name, frustumCulled: false, renderOrder: order });
    group.add(mesh);
    return mesh;
  };
  const native = [
    add('landing-light', instanced(grid, tri, new Float32Array([PART.boxLight, 0, 0, 0, PART.barLight, 0, 0, 0])), materials.ground, -2), // before the lamps of the field: it lights the ground, not them
    add('landing-lamps', instanced([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3], lampParts()), materials.lamps, 2),
  ];
  for (const m of [materials.ground, materials.lamps]) m.side = 2;

  const hue = Object.fromEntries(Object.entries(MARKS.hues).map(([k, v]) => [k, new Vector3(...v)]));
  const HUE_OF = { good: hue.green, tight: hue.amber, no: hue.red };
  const S = { phase: 'none', strip: null, since: 0, looked: 0, k: 1, wake: 1e5, wakeUp: 0, woke: 0, run: 0, runUp: 0, ran: 0, edge: 0, box: 0, bar: 0, blink: 9, slot: false, right: 0, at: null, burn: 1, offered: null, boxV: 0, barV: 0, x: 0, z: 0, top: 0, near: 0 };
  const p = {}, q = {};
  const { uStation, uFrom, uEdge, uBox, uBar, uWave } = u;

  /** The ground under the strip and round it: on it the surface one lands on, beyond its ends what the airfield says. */
  function look(strip) {
    strip.point(0, 0, p);
    strip.point(100, 0, q);
    const k = (S.k = Math.hypot(q.x - p.x, q.z - p.z) / 100), { x, y, z } = p, step = (strip.length + BEFORE + BEYOND) / (STATIONS - 1);
    uFrom.value.set(-BEFORE, step);
    for (let i = 0; i < STATIONS; i++) {
      const along = i * step - BEFORE, off = along < -60 || along > strip.length + 60;
      const high = (o) => (off && runtime.airfields?.heightAt(o.x, o.z)) || o.y;
      strip.point(along, 10, q);
      const right = high(q);
      strip.point(along, 0, q);
      const h = high(q);
      uStation.value[i].set((q.x - x) / k, h - y, (q.z - z) / k, (right - h) / 10);
    }
    group.matrix.makeScale(k, 1, k).setPosition(x, y, z);
    group.matrixWorldNeedsUpdate = true;
    Object.assign(S, { x, z, top: y });
  }
  /** Where the field's own edge lamps stand (airports/lamps.js): sixty metres apart from the pavement's end, 2.4 m beside it. */
  function edges(strip) {
    const own = runtime.airfields?.fields.get(strip.airport)?.data?.runways.find((r) => r.id === strip.a?.id);
    const long = own?.len ?? strip.length, n = Math.max(2, Math.round(long / 60)), from = strip.a ? (strip.reverse ? strip.a.thresholdB : strip.a.thresholdA) || 0 : 0;
    const most = Math.ceil(n / EDGES); // a very long one: every second of them
    uEdge.value.set((most * long) / n - from, (most * long) / n, (own?.half ?? strip.width / 2) + 2.4, uEdge.value.w);
    S.edges = Math.floor((n - 1) / most);
  }
  function take(L) {
    if (S.strip !== L.strip) { S.strip = L.strip; S.looked = 0; S.edge = S.box = S.bar = 0; S.wakeUp = S.runUp = 0; S.wake = 1e5; S.slot = false; S.burn = 1; uBar.value.x = uBar.value.y = L.stop.along; }
  }
  const greeted = new Set();
  /** A runway ahead that one could take: once, a quiet light runs down its edges from where its name stands. */
  function greet(L) {
    S.offered = L.strip;
    const key = `${L.strip.airport} ${L.strip.name}`;
    if (greeted.has(key) || group.visible) return;
    greeted.add(key);
    take(L);
    Object.assign(S, { run: -20, runUp: 0.6, ran: 0 });
  }
  function enter(phase, was, L) {
    const lands = phase === 'approach' || phase === 'flare', before = was === 'approach' || was === 'flare';
    if (lands && !before && was !== 'roll') { S.wake = S.strip.length + 100; S.wakeUp = 1; S.woke = 0; S.slot = false; S.right = 0; uBox.value.x = L.touch.along; S.boxV = S.barV = 0; uBar.value.x = uBar.value.y = L.stop.along; }
    if (phase === 'roll' && before) { S.run = L.result?.along ?? L.along; S.runUp = 1; S.ran = 0; }
    if (phase === 'round' || phase === 'off') { S.run = Math.max(0, L.along); S.runUp = 1; S.ran = 0; }
    S.since = 0;
    S.phase = phase;
  }

  return {
    group, native, uniforms: u, state: S,
    /** Reads runtime.landing. camera: the picture's, rows: of its canvas; picture: IMAGE's, whose exposure must not touch a lamp. */
    update(dt, camera, width, rows, picture) {
      const L = runtime.landing;
      if (!L) { group.visible = false; return; }
      const course = !!runtime.finishGame?.session?.course?.runway; // it has a box of its own (game/approaches)
      const off = L.strip && L.off ? L.off : null; // rolling to take off: { along, spare }
      if (off || (L.strip && L.phase !== 'none' && L.phase !== 'offer')) take(L);
      else if (L.phase === 'offer' && L.strip && L.strip !== S.offered) greet(L);
      if (L.phase !== S.phase && S.strip) enter(L.phase, S.phase, L);
      const { strip, phase } = S, lands = phase === 'approach' || phase === 'flare', rolls = phase === 'roll', leaves = phase === 'off';
      S.since += dt;
      S.woke += dt;
      S.ran += dt;
      S.blink += dt;
      // The wave from the far end, then the box; the bar as it passes.
      if (strip) {
        S.wake -= ((strip.length + 160) / MARKS.wake) * dt;
        S.run += 1100 * dt;
      }
      const awake = S.wake < -60, { value: box } = uBox, { value: bar } = uBar;
      if (awake) S.wakeUp *= Math.exp(-dt / 0.16);
      S.runUp *= Math.exp(-dt / (S.bar > 0.05 && S.run > bar.x ? 0.12 : 0.9));
      S.edge = lag(S.edge, lands || rolls || leaves ? 1 : 0, lands ? 12 : 3, dt);
      S.box = lag(S.box, lands && awake && !course ? 1 : 0, lands ? 9 : 6, dt);
      // What the bar means: where one will stand, and once one has stood a while or goes, where one would leave the ground. It changes in the dark.
      const means = off && (leaves || S.since > MARKS.rest + 0.6) ? 'off' : (lands && S.wake < bar.x) || rolls || (phase === 'stopped' && S.since < MARKS.rest) ? 'stand' : null;
      const unseen = S.bar < 0.03;
      if (unseen && means) S.at = means;
      S.bar = lag(S.bar, means && S.at === means ? (means === 'off' && !leaves ? 0.55 : 1) : 0, phase === 'stopped' ? 2.6 : means ? 9 : 6, dt);
      S.burn = lag(S.burn, rolls ? 1.7 + 1.1 * Math.min(1, L.foot) : leaves ? 1.7 : 1, 7, dt);
      group.visible = !!strip && S.edge + S.box + S.bar + S.wakeUp + S.runUp > 0.01;
      if (!group.visible) { if (L.phase === 'none' && !off) S.strip = null; return; }

      if (L.strip === strip) {
        let told = false; // lamp, tone and word in the same picture
        for (const e of L.events) told ||= e.type === 'slot';
        S.right = L.slot > MARKS.slot[0] ? S.right + dt : 0;
        if (!S.slot && lands && (told || S.right > MARKS.slot[1])) { S.slot = true; S.blink = 0; }
        else if (S.slot && phase === 'approach' && L.height > MARKS.hold && L.slot < MARKS.slot[2]) S.slot = false;
        box.x = glide(box.x, L.touch.along, S, 'boxV', dt);
        const goes = S.at === 'off' && off, to = goes ? off.along : S.at === 'off' ? bar.x : phase === 'stopped' ? Math.round(bar.x / ROW) * ROW : L.stop.along, room = goes ? (off.spare > MARKS.room ? 'good' : off.spare > 0 ? 'tight' : 'no') : phase === 'stopped' ? 'good' : L.verdict;
        if (unseen) { bar.x = bar.y = to; S.barV = 0; u.uBarHue.value.copy(HUE_OF[room]); }
        bar.x = glide(bar.x, to, S, 'barV', dt);
        bar.y = lag(bar.y, bar.x, 1.6, dt);
        u.uBoxHue.value.lerp(S.slot ? hue.green : hue.amber, 1 - Math.exp(-6 * dt));
        u.uBarHue.value.lerp(HUE_OF[room], 1 - Math.exp(-6 * dt));
      }
      S.looked -= dt;
      if (S.looked <= 0) { S.looked = S.near > 9000 || L.along < -600 ? AGAIN : 1e9; look(strip); edges(strip); }

      const { anchor } = runtime.origin, sky = runtime.sky, dark = Math.min(1, Math.max(0, (4 - picture.sunDeg) / 11)), night = dark * dark * (3 - 2 * dark), e = camera.matrixWorld.elements;
      const half = strip.width / 2, high = Math.max(1, e[13] - S.top), wind = 1 + 1.1 * Math.min(1, S.blink / MARKS.rise) * Math.exp(-S.blink / 0.35); // once in the slot
      box.y = MARKS.half; box.z = Math.floor((half - Math.max(2.5, 0.2 * half)) / GAP) * GAP; box.w = S.box * wind;
      bar.z = half; bar.w = S.bar * S.burn;
      uEdge.value.w = S.edge;
      uWave.value.set(S.wake, S.wakeUp * Math.min(1, S.woke / MARKS.rise), S.run, S.runUp * Math.min(1, S.ran / MARKS.rise));
      u.uSize.value.set(width, rows);
      u.uPull.value = (0.055 + 0.009 * high) / high + 0.0012;
      u.uDark.value = night;
      u.uMist.value = 1.5e-5 + 0.02 * (sky?.air?.inCloud ?? 0) + 5.5e-4 * (sky?.air?.rain ?? 0) + 7.5e-4 * (sky?.air?.snow ?? 0);
      u.uRain.value = sky?.air?.rain ?? 0;
      u.uWet.value = Math.min(1, frameData.wet[1] * 1.3);
      u.uPower.value = MARKS.day + (MARKS.night - MARKS.day) * night;
      u.uGlass.value = 0.72 - 0.34 * night;
      u.uShine.value = 1.2 + 4.8 * night;
      u.uShut.value = 1 / (picture.exposure || 1);
      S.near = Math.hypot(e[12] + anchor.x - S.x, e[14] + anchor.z - S.z) / S.k;
    },
    dispose() { for (const m of native) m.geometry.dispose(); materials.ground.dispose(); materials.lamps.dispose(); },
  };
}
