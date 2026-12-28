import { airportLabel } from '../../ops-labels.mjs';
import { CITIES } from '../../poi/cities.js';
import { inputDevice } from '../screens/focus-stack.js';
import { AMBER, ASPHALT, CONCRETE, PAINT, RESCUE } from '../screens/hud-batch.js';
import { drawPath, thousands } from '../screens/hud-layout.js';
import { keepLanding, landingsFlown } from './book.js';

/**
 * What a landing and a take-off say on the picture (service.js knows it, HudRig.jsx draws it). Each place has one thing:
 *   left    the speed, large, and where it has to go: a bar, amber, that closes as it comes near; right, all of it is green
 *   right   the height over the runway, and from its beginning on the runway that is left, with a mark where one will stand or leave it
 *   middle  in the sky over the runway, never on it or on the aircraft: the one answer, the last feet, how it was
 * and once it stands a few calm lines on the left, for the eye walks round the aircraft then. Lengths in interface units.
 */
const KT = 1.9438;
const FEET = 3.28084;
const GREEN = [0.36, 0.93, 0.47];
const PAPER = [...PAINT]; // on a key's dark cap, whatever the light behind
const BIG = 108;
const BAR = 210;
const AIM = 300; // m past the beginning: where the helped path points (physics/crew.js)
const STEEP = [4.8, 6.8].map((d) => Math.tan((d * Math.PI) / 180)); // a little and far too high for the way down
const NEAR = 3000; // m before it: from here on the lit box on the runway (marks.js) is where one looks, and the mark of the path steps back
const CARD = { sec: 16, wide: 500 }; // how long the lines at the stand stay; the aircraft begins right of them on every screen
const mix = (a, b, k) => a + (b - a) * k;
const toward = (v, to, step) => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));
const ease = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const tint = (a, b, k) => (k <= 0 ? a : k >= 1 ? b : [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]);
const hundreds = (m) => Math.max(0, Math.round((m * FEET) / 100) * 100);
const pad = () => inputDevice() === 'pad';

const TOUCH = { butter: 'Butter', smooth: 'Smooth', firm: 'Firm', hard: 'Hard' };
export const touchWord = (r) => (r.quality === 'Recovered bounce' ? 'A hop' : TOUCH[r.level] ?? 'Down');
export const feetAMinute = (sink) => Math.max(5, Math.round((sink * 60 * FEET) / 5) * 5);
/** How an aircraft is called in a sentence: '777-300ER' is the 777. */
export const craftWord = (name = '') => name.match(/^A?\d{3}/)?.[0] ?? (name || 'aircraft');
const BOROUGHS = ['Manhattan', 'Brooklyn', 'Queens', 'The Bronx', 'Staten Island']; // the list has these, nobody flies to them
/** 'Harry Reid, Las Vegas'. The town only where the airport's own name does not say it. */
export function fieldWords(a) {
  const name = (airportLabel(a)?.name ?? '').replace(/ (International|Regional|Municipal)$/, '');
  if (!a?.a) return name;
  const { lat, lon } = a.a;
  const near = CITIES.map(([town, y, x]) => [town, Math.hypot(y - lat, (x - lon) * Math.cos(lat / 57.3)) * 111]).filter(([, km]) => km < 35).sort((p, q) => p[1] - q[1]);
  const bare = (town) => town.replace(/ [A-Z]{2}$/, '');
  if (near.some(([town]) => name.includes(bare(town)))) return name;
  const town = near.find(([t]) => t === bare(t)) ?? near[0];
  return town ? `${name}, ${BOROUGHS.includes(town[0]) ? 'New York' : bare(town[0])}` : name;
}

/** The same facts in the words of a head-up display: what stands under its speed and under its height, or null (cockpit/hud.js). */
export function glassRows(L) {
  if (!L) return null;
  const left = `RWY ${thousands(hundreds(L.left))}`;
  if (L.phase === 'approach' || L.phase === 'flare') return { speed: [`LAND ${Math.round(L.want * KT)}`, L.slot > 0.6 ? 'IN SLOT' : L.fast > 0.07 ? 'FAST' : ''], height: [`R ${thousands(Math.max(0, L.height * FEET))}`, L.along > 0 ? left : ''] };
  if (L.phase === 'roll') return { speed: ['', ''], height: [left, ''] };
  if (L.phase === 'off' && L.off) return { speed: [`LIFT ${Math.round(L.off.v * KT)}`, ''], height: [left, L.off.spare < 0 ? 'TOO SHORT' : ''] };
  if (L.gear?.refused < 3.2) return { speed: ['GEAR LOCK', L.gear.locked === 'high' ? `MAX ${thousands(L.gear.ft)}` : `MAX ${L.gear.kt}`], height: null };
  return null;
}

export function createWords(L, runtime) {
  const told = new Set(); // runways that have been offered
  const S = {};
  const own = { fade: 1, big: false, lamps: false, marker }; // for HudRig.jsx: what is drawn here, and how far the rest steps back
  const reset = () => {
    told.clear();
    Object.assign(S, { k: 0, rest: 0, ok: 0, was: 0, from: 1, aim: 0, goal: 0, word: '', lacks: 0, spare: 0, right: 0, green: true, show: 0, next: null, bars: [0, 0], ring: 9, offer: null, seen: 0, climbs: 0, sec: 0, say: null, call: null, card: null, doubt: 0, knock: 9, locked: 0, over: 0, lamp: 0, dim: 0 });
  };
  reset();
  /** One sentence at a time: what stands there goes softly, then the next one comes. */
  const speak = (id, sec, why) => {
    const say = { id, sec, age: 0, why, lines: null };
    if (S.say) S.next = say;
    else S.say = say;
  };
  const advise = (key, on, text) => runtime.prompts?.push({ id: 'landing', key, pad: on, text, priority: 6, ttlMs: 7000 });

  function hear(e) {
    switch (e.type) {
      case 'taken':
        S.from = Math.max(0.25, L.fast);
        if (L.verdict === 'no') speak('doubt', Infinity);
        else speak('answer', 2.6);
        if (landingsFlown() === 2) advise('Shift', 'RT', 'Round again, whenever you do not like it');
        break;
      case 'slot': S.ring = 0; break;
      case 'call': S.call = { ft: e.ft, age: 0, sec: 0.9, fade: 0.35, alpha: 0 }; break;
      case 'touch':
        if (S.call) Object.assign(S.call, { sec: S.call.age + 0.1 * S.call.alpha, fade: 0.1 }); // it makes room at once
        speak('touch', 2.8);
        if (landingsFlown() === 1) advise('Space', 'LT', 'Hold it to brake, let it go to roll on');
        break;
      case 'stopped': {
        const { a, reverse, name } = L.strip;
        S.card = { sec: 0, title: fieldWords(a), name, best: keepLanding(`${a.id}${reverse ? 'r' : ''}`, runtime.flight?.cfg?.aircraftId, L.result.sink) };
        break;
      }
      case 'off': speak(L.off?.spare < 0 ? 'long' : 'go', 2.4); break;
      case 'round': speak('round', 2.2); break;
      case 'refused': S.knock = 0; speak('locked', 3.2, e.why ?? L.gear.locked); break;
      case 'stowed': if (S.climbs <= 0) speak('stowed', 3); break; // after a take-off or going round that is what one expects
      default: // flaps, wheels, chute: one sees and hears them
    }
  }

  const draw = (h, v, c) => {
    const { m, scale, inside, clean, dt } = c;
    const s = v.u * scale;
    S.climbs = L.phase === 'off' || L.phase === 'round' ? 15 : S.climbs - dt; // s
    for (const e of L.events) hear(e);
    const lands = L.phase === 'approach' || L.phase === 'flare';
    const rolls = L.phase === 'roll' || (L.phase === 'off' && !!L.off);
    const rest = L.phase === 'stopped' && S.card?.sec < CARD.sec;
    if (S.card) S.card.sec += dt;
    S.rest = toward(S.rest, rest ? 1 : 0, dt / 0.6);
    if (S.rest === 1) S.k = 0;
    else S.k = toward(S.k, !clean && !inside && (lands || rolls || L.phase === 'off' || rest) ? 1 : 0, dt / 0.45);
    const leaves = L.phase === 'off' && (!!L.off || S.word === 'lift off at'); // on its wheels, and in the first metres of air
    const word = lands ? 'land at' : L.phase === 'off' && L.off ? 'lift off at' : null;
    if (word) { // a number to reach stands still: a knot or two of wind and height do not move it
      const to = Math.round((lands ? L.want : L.off.v) * KT); if (word !== S.word || Math.abs(to - S.goal) > 3) S.goal = to; S.word = word;
    }
    if (L.phase !== 'off') S.spare = L.stop.spare;
    else if (L.off) S.spare = L.off.spare;
    const holds = S.ok > 0 && L.height < 40 && Math.abs(L.fast) < 0.12; // the flare leaves the path on purpose: what was right stays right to the touch
    S.ok = toward(S.ok, lands ? (L.slot > 0.6 || holds ? 1 : 0) : leaves && m.kt > 0.97 * S.goal ? 1 : 0, dt / 0.35);
    S.aim = toward(S.aim, lands || leaves ? 1 : 0, dt / 0.4);
    if (lands || leaves) { // what is reached goes with the colour it had
      S.was = S.ok;
      S.lacks = lands ? L.fast / S.from : 1 - m.kt / S.goal;
    }
    if (lands || rolls || leaves || L.phase === 'stopped') S.right = toward(S.right, !lands || L.along > 0 ? 1 : 0, dt / 0.45);
    else if (S.k === 0) S.right = 0;
    if (m.gear > 0.01) S.green = m.gear > 0.98; // on its wheels nobody asks for the lamps: they go in the colour they had
    S.lamp = toward(S.lamp, m.gear > 0.01 ? 1 : 0, dt / 0.25);
    S.dim = toward(S.dim, lands && L.along > -NEAR ? 1 : 0, dt / 0.8);
    S.ring += dt;
    S.knock += dt;
    const steep = lands && L.along < -250 && L.height > 30 ? L.height / (AIM - L.along) : 0;
    for (let i = 0; i < 2; i++) S.bars[i] = toward(S.bars[i], steep > STEEP[i] ? 1 : 0, dt / 0.35);
    // Said once it has lasted; gone as soon as it is no longer true.
    S.doubt = lands && L.verdict === 'no' ? S.doubt + dt : 0;
    if (S.doubt > 0.5 && (S.next ?? S.say)?.id !== 'doubt') speak('doubt', Infinity);
    if ((S.next ?? S.say)?.id === 'doubt' && !S.doubt) {
      if (lands) speak('answer', 2.2);
      else (S.next ?? S.say).sec = 0;
    }
    offer(h, v, c, s);
    wheels(dt, lands);
    if (S.k > 0 || S.rest > 0) {
      speed(h, v, c, s, m, lands);
      runway(h, v, c, s);
    }
    if (S.locked > 0 && !clean && !inside) lock(h, v, c, s);
    if (S.rest > 0 && S.card && !inside) card(h, v, s);
    middle(h, v, c, s);
    own.fade = (1 - ease(S.k * 2.2)) * (1 - ease(S.rest));
    own.big = S.k > 0 || S.rest > 0;
    own.lamps = own.big || S.locked > 0;
    return own;
  };

  /** The speed and its goal: to land with, or to leave the ground with. */
  function speed(h, v, { sides }, s, m, lands) {
    const x = v.cx - sides[0];
    const y = v.cy - 34 * s;
    const size = mix(68, BIG, ease(S.k)) * s;
    const kt = String(Math.round(m.kt));
    const alpha = 1 - ease(S.rest);
    const more = ease(S.k * 1.8 - 0.8) * alpha;
    h.group('speed', x - Math.max(h.width(kt, size, 'run'), BAR * s * S.k), y - 80 * s, x + 4 * s, y + mix(34, 90, S.k) * s);
    h.text(kt, x, y, size, { font: 'run', align: 1, edge: 2.4, alpha, color: lands && L.fast < -0.12 ? RESCUE : S.ok > 0 ? tint(PAINT, GREEN, ease(S.ok)) : PAINT });
    if (more <= 0) return;
    const aim = more * ease(2 * S.aim - 1);
    const plain = more * ease(1 - 2 * S.aim);
    if (aim > 0) {
      const len = BAR * s * Math.min(1, Math.max(0, S.lacks)) * (1 - ease(S.was));
      h.line(x - BAR * s, y + 26 * s, x, y + 26 * s, 2 * s, { color: S.was > 0.5 ? GREEN : CONCRETE, alpha: mix(0.6, 1, S.was) * aim });
      if (len > 1) h.line(x - len, y + 26 * s, x, y + 26 * s, 10 * s, { color: AMBER, alpha: aim });
      const n = h.text(String(Math.round(S.goal)), x, y + 84 * s, 58 * s, { font: 'num', align: 1, edge: 2, alpha: aim, color: tint(AMBER, GREEN, S.was) });
      h.text(S.word, x - n - 12 * s, y + 84 * s, 42 * s, { align: 1, edge: 2, alpha: aim });
    }
    if (plain > 0) h.text('knots', x, y + 42 * s, 36 * s, { align: 1, alpha: plain });
    if (S.lamp > 0 && S.locked <= 0) lampRow(h, x, y + 132 * s, s, more * S.lamp, S.green ? GREEN : AMBER, 'gear');
  }

  /** Three lamps and a word, right-aligned; returns its left edge. hollow: the wheels are in. */
  function lampRow(h, x, y, s, alpha, color, word, hollow = false) {
    const size = 34 * s;
    h.group('gear', x - 7 * size, y - size, x + 4 * s, y + 0.3 * size, true);
    let at = x - h.text(word, x, y, size, { align: 1, alpha }) + 0.1 * size;
    for (let i = 0; i < 3; i++) {
      at -= 0.68 * size;
      if (hollow) h.ring(at, y - 0.3 * size, 0.18 * size, 0.075 * size, { alpha, edge: 1.6 });
      else h.ring(at, y - 0.3 * size, 0.115 * size, 0.23 * size, { color, alpha, edge: 1.6 });
    }
    return at - 0.3 * size;
  }

  /** The height over it, or the runway that is left. */
  function runway(h, v, { sides }, s) {
    const more = ease(S.k * 1.8 - 0.8) * (1 - ease(S.rest));
    if (more <= 0) return;
    const x = v.cx + sides[1];
    const y = v.cy - 34 * s;
    const alpha = more * ease(Math.abs(S.right - 0.5) * 2);
    h.group('height', x - 4 * s, y - 80 * s, x + BAR * s, y + 90 * s);
    if (S.right <= 0.5) {
      const ft = Math.max(0, L.height * FEET);
      h.text(thousands(ft > 200 ? Math.round(ft / 10) * 10 : ft), x, y, 84 * s, { font: 'run', edge: 2.4, alpha });
      h.text('feet above the runway', x, y + 38 * s, 34 * s, { alpha });
      return;
    }
    const { spare } = S;
    const red = spare < 0;
    h.text(thousands(hundreds(L.left)), x, y, BIG * s, { font: 'run', edge: 2.4, alpha });
    h.line(x, y + 26 * s, x + BAR * s, y + 26 * s, 2 * s, { color: CONCRETE, alpha: 0.6 * alpha });
    h.line(x, y + 26 * s, x + BAR * s * Math.min(1, Math.max(0.01, L.left / L.has)), y + 26 * s, 10 * s, { color: red ? RESCUE : PAINT, alpha });
    if (!red) { // where one will stand, or leave the ground
      const at = x + BAR * s * Math.min(1, spare / L.has);
      h.line(at, y + 11 * s, at, y + 41 * s, 6 * s, { color: AMBER, alpha });
    }
    h.text('feet of runway left', x, y + 84 * s, 42 * s, { edge: 2, alpha });
  }

  /** Whether the lamps have to say that the wheels are locked, or soon will be. */
  function wheels(dt, lands) {
    const { gear } = L;
    if (!gear) return;
    const warns = gear.warn > 0 && !lands;
    const before = S.over;
    S.over = warns ? S.over + dt : 0;
    if (S.over > 0.3 && before <= 0.3) speak('near', 3);
    S.locked = toward(S.locked, gear.refused < 3.2 || warns ? 1 : 0, dt / 0.25);
  }

  /** At the lamps: a padlock for a lever that does not move, and it knocks; the limit while the wheels are out and close to it. */
  function lock(h, v, { sides, m }, s) {
    const { gear } = L;
    const x = v.cx - sides[0] + (S.knock < 0.7 ? 11 * s * Math.exp(-7 * S.knock) * Math.sin(48 * S.knock) : 0);
    const y = v.cy + mix(46, 98, S.k) * s;
    const refused = gear.refused < 3.6;
    const left = lampRow(h, x, y, s, S.locked, m.gear > 0.98 && !(gear.warn > 0) ? GREEN : AMBER, refused ? 'gear locked' : `gear, ${gear.kt} at most`, !(m.gear > 0.01));
    if (!refused) return;
    const look = { color: AMBER, alpha: S.locked, edge: 1.8 };
    h.ring(left - 22 * s, y - 20 * s, 7.5 * s, 4 * s, look);
    h.box(left - 22 * s, y - 8 * s, 13 * s, 10.5 * s, 2.5 * s, look);
  }

  /** The runway ahead, at its beginning in the world: its name, and the key. */
  function offer(h, v, { project, dt }, s) {
    const { strip } = L;
    if (L.phase === 'offer' && strip && strip !== S.offer) {
      const id = `${strip.a?.id}${strip.reverse}`;
      if (!told.has(id)) {
        told.add(id);
        S.offer = strip;
        S.sec = 0;
        if (landingsFlown() === 0 && L.verdict !== 'no') advise('Space', 'LT', 'Hold it: speed, flaps and wheels come by themselves');
      }
    }
    S.sec += dt;
    S.seen = toward(S.seen, S.offer && S.offer === strip && L.phase === 'offer' && S.sec < 8 ? 1 : 0, dt / 0.4);
    if (S.seen <= 0) return;
    S.offer.point(0, 0, probe);
    const p = project(probe.x, probe.y, probe.z);
    if (p.behind) return;
    const x = p.x + 92 * s;
    const y = p.y - 104 * s;
    h.alpha = ease(S.seen);
    h.group('offer', x - 10 * s, y - 60 * s, x + 330 * s, y + 60 * s);
    h.line(p.x + 6 * s, p.y - 7 * s, x - 14 * s, y + 4 * s, 2 * s, {});
    h.text(S.offer.name, x, y, 84 * s, { font: 'run', edge: 2.2 });
    if (L.verdict === 'no') h.text(`too short for the ${craftWord(runtime.flight?.cfg?.name)}`, x, y + 48 * s, 36 * s);
    else h.text('hold to land', x + cap(h, pad() ? 'LT' : 'Space', x, y + 48 * s, 32 * s, s, L.holding) + 14 * s, y + 48 * s, 36 * s);
    h.alpha = 1;
  }

  /** In the sky over the runway, one thing at a time. In the seat it stands beside the glass. */
  function middle(h, v, { dt, clean, inside }, s) {
    const x = v.cx + (inside ? 620 * s : 0);
    const y = inside ? 300 * s : v.cy - 196 * s;
    const { call } = S;
    if (call) {
      call.age += dt;
      call.alpha = Math.min(1, call.age / 0.06, (call.sec - call.age) / call.fade);
      if (call.alpha <= 0) S.call = null;
      else if (!clean) {
        h.group('call', x - 100 * s, y - 100 * s, x + 100 * s, y + 20 * s);
        h.text(String(call.ft), x, y + 14 * s, 150 * s, { font: 'run', align: 0, edge: 2.6, alpha: 0.96 * call.alpha });
      }
    }
    const { say } = S;
    if (!say) return;
    const on = !S.next && say.age < say.sec && !(S.call && say.id !== 'doubt');
    S.show = toward(S.show, on ? 1 : 0, dt / (on ? 0.18 : 0.25));
    if (on) {
      say.age += dt;
      if (!say.lines || say.id === 'doubt') say.lines = lines(say.id, say.why); // while it goes it keeps the words it had
    }
    if (S.show <= 0) {
      if (S.next || say.age >= say.sec) [S.say, S.next] = [S.next, null];
      return;
    }
    const { over, text, color, small, key } = say.lines;
    h.alpha = ease(S.show);
    h.group('answer', x - 260 * s, y - 90 * s, x + 260 * s, y + 90 * s);
    if (over) h.text(over, x, y - 38 * s, 100 * s, { font: 'run', align: 0, edge: 2.6 });
    h.text(text, x, y + 26 * s, 60 * s, { align: 0, edge: 2.4, color });
    if (key) {
      const w = capWidth(h, key, 36 * s) + 14 * s;
      const left = x - (w + h.width(small, 40 * s)) / 2;
      cap(h, key, left, y + 80 * s, 36 * s, s, false);
      h.text(small, left + w, y + 80 * s, 40 * s, { edge: 2 });
    } else if (small) h.phrase(small, x, y + 76 * s, 40 * s, { align: 0, edge: 2 });
    h.alpha = 1;
  }

  /** over: the name of the runway; text: the answer; small: what to do, or how much. */
  function lines(id, why) {
    const { gear, strip } = L;
    const over = strip?.name || null;
    const craft = craftWord(runtime.flight?.cfg?.name);
    if (id === 'answer') return L.verdict === 'tight' ? { over, text: 'It will be tight', color: AMBER } : { over, text: 'You can land', color: GREEN };
    if (id === 'doubt') return { text: { high: 'Too high', short: `Too short for the ${craft}` }[L.why] ?? 'Too fast', color: RESCUE, small: 'go round', key: pad() ? 'RT' : 'Shift' };
    if (id === 'touch') return { text: touchWord(L.result ?? {}), small: `${feetAMinute(L.result?.sink ?? 0)} feet a minute` };
    if (id === 'go') return { over, text: 'You can take off', color: GREEN };
    if (id === 'long') return { over, text: `Too short for the ${craft}`, color: RESCUE, small: 'stop', key: pad() ? 'LT' : 'Space' };
    if (id === 'locked') return why === 'high' ? { text: 'Too high for the wheels', color: AMBER, small: `Below ${thousands(gear.ft)} feet` } : { text: 'Too fast for the wheels', color: AMBER, small: `Below ${gear.kt} knots` };
    if (id === 'near') return { text: 'Wheels in, or slower', color: AMBER, small: `${gear.kt} knots at most` };
    if (id === 'stowed') return { text: 'The wheels went in', small: `They stand ${gear.kt} knots` };
    return { text: 'Round again' };
  }

  /** Where one stands, how it was, and what one can do now. */
  function card(h, v, s) {
    const a = ease(S.rest * 1.6 - 0.6);
    const r = L.result;
    if (a <= 0 || !r) return;
    const { title, name, best } = S.card;
    const x = v.cx - v.half + 30 * s;
    let y = v.cy - 130 * s;
    const aside = Math.round(Math.abs(r.cross) * FEET);
    h.alpha = a;
    let line = 0; // each line has an ink of its own: the upper ones stand before the sky, the lower ones before the runway
    const ink = (size) => h.group(`card${line++}`, x - 6 * s, y - size * s, x + CARD.wide * s, y + 0.25 * size * s);
    const row = (text, gap, size, look) => { y += gap * s; ink(size); h.phrase(text, x, y, Math.min(size * s, (size * s * CARD.wide * s) / h.width(text, size * s)), { edge: 2, ...look }); };
    row(title, 0, 60);
    row(`${touchWord(r)} on ${name}`, 62, 46);
    row(`${feetAMinute(r.sink)} feet a minute`, 50, 38);
    row(aside < 2 ? 'On the middle line' : `${aside} feet ${r.cross < 0 ? 'left' : 'right'} of the middle`, 46, 38);
    row(`${thousands(hundreds(r.spare ?? L.left))} feet to spare`, 46, 38);
    if (best) row('Your softest here', 46, 38, { color: AMBER });
    y += 72 * s; ink(36);
    let at = x;
    const key = (cap0, text) => { at += cap(h, cap0, at, y, 32 * s, s, false) + 12 * s; at += h.text(text, at, y, 36 * s, { edge: 2 }) + 34 * s; };
    if (L.off?.spare < 0) at += h.text('Turn round to take off', at, y, 36 * s, { edge: 2, color: AMBER }) + 34 * s;
    else key(pad() ? 'RT' : 'Shift', 'off again');
    if (runtime.foot) key(pad() ? 'B' : 'E', 'climb out'); // FINISH_FOOT
    key(pad() ? 'Start' : 'Esc', 'more');
    h.alpha = 1;
  }

  /** The mark of the flight path: green when speed and path are right, bars under it while one is too high for the way down. */
  function marker(h, x, y, s) {
    h.alpha = mix(1, 0.35, ease(S.dim));
    drawPath(h, x, y, s, L.phase === 'off' ? AMBER : tint(AMBER, GREEN, ease(S.ok)));
    h.alpha = 1;
    for (let i = 0; i < 2; i++) {
      const half = (15 - 4 * i) * s;
      const at = y + (23 + 10 * i) * s;
      if (S.bars[i] > 0) h.line(x - half, at, x + half, at, 4 * s, { color: AMBER, alpha: S.bars[i], edge: 1.8 });
    }
    const t = S.ring / 0.7;
    if (t < 1) h.ring(x, y, mix(11, 74, 1 - (1 - t) ** 3) * s, 3 * s, { color: GREEN, alpha: 1 - t, edge: 0 });
  }

  draw.reset = reset;
  return draw;
}

const capWidth = (h, key, size) => Math.max(1.5 * size, h.width(key, size) + 0.9 * size);
/** A key cap, `y` the baseline of its letters; pressed it sinks and lights. Returns its width. */
function cap(h, key, x, y, size, s, pressed) {
  const w = capWidth(h, key, size);
  const down = pressed ? 2.5 * s : 0;
  h.box(x + w / 2, y - 0.34 * size + down, w / 2, 0.78 * size, 6 * s, { color: pressed ? AMBER : ASPHALT, edge: 1.2 });
  h.text(key, x + w / 2, y + down, size, { align: 0, edge: 0, color: pressed ? ASPHALT : PAPER });
  return w;
}
const probe = {};
