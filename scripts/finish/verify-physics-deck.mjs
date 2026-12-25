/** A deck at sea: 20 kt ahead, two metres of heave, a degree and a half of pitch; and the three jets with a hook on it. */
import { D, check, imp, world } from './_physics-world.mjs';
import { createNovice } from './fixtures/novice.mjs';

const { Deck, SLOPE } = await imp('finish/physics/deck.js');
const { createOffers } = await imp('finish/physics/ship/offers.js');
const { shipSolid } = await imp('finish/physics/ship/solid.js');
const { registerBuildingLayer } = await imp('building-contact.js');
const list = (bad) => bad.join('; ');
const hash = (i, j) => { const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return x - Math.floor(x); };
const ROUGH = { heave: 2, pitch: 1.5 / D, roll: 2 / D };

/** wind: kt from the left and against, as seen from the ship. */
function sea({ at = 0, wind = [0, 12], type = 'military', ...swell } = {}) {
  const s = world(type, { terrain: () => 0 });
  const heading = 0.35;
  const [a, b] = wind.map((q) => q * 0.5144);
  const [ux, uz] = [Math.sin(heading), -Math.cos(heading)];
  Object.assign(s.runtime.sky, { windX: -uz * a - ux * b, windZ: ux * a - uz * b });
  s.runtime.waterAt = () => true;
  s.told = [];
  s.runtime.finishFlight = { event: (e) => s.told.push({ t: s.t, ...e }), touch: () => {} };
  s.deck = s.runtime.deck = new Deck({ x: 0, z: -4.9e6, heading, ...swell });
  registerBuildingLayer(s.runtime, shipSolid(s.runtime)); // hull, island, parked jets
  s.deck.update(at);
  s.hit = null;
  s.go = (cmd) => { s.frame(cmd); s.hit ??= s.world.takeHit(); return s.core; };
  return s;
}
/** `out` m before the ramp on its slope, off m to the right, high m over it. */
function final(s, out, { off = 0, high = 0 } = {}) {
  const { deck, flight } = s;
  const { strip, aim, height } = deck.plan;
  const x = strip.x + Math.sin(strip.turn) * out + Math.cos(strip.turn) * off;
  const z = strip.z + Math.cos(strip.turn) * out - Math.sin(strip.turn) * off;
  flight.pos.set(deck.pos.x + (-x * deck.ahead.z - z * deck.ahead.x) * deck.k, height + (out + aim) * Math.tan(SLOPE / D) + high + s.core.wheels.clearance, deck.pos.z + (x * deck.ahead.x - z * deck.ahead.z) * deck.k);
  Object.assign(flight, { heading: deck.heading - strip.turn, pitch: 0, bank: 0, speed: flight.dynamics.crew.gear.approach * 1.3, groundElev: 0 });
  return s;
}
/** On the first catapult, with the way of the ship on it. */
function spot(s) {
  const { flight, core } = s;
  s.deck.spot(flight, core.wheels);
  flight.groundElev = 0;
  s.world.ground.update(flight, core, 0);
  core.wheels.ground = s.world.ground;
  flight.dynamics.seed(flight);
  core.wheels.stand(core, flight.heading, 0);
  flight.pos.y = core.pos.y;
  flight.dynamics.publish(flight, 1);
  return s;
}
/** Down to the deck and until it stands or has flown off again. hand: (s) => stick. */
function land(s, hand = () => ({})) {
  const o = { sink: 0, stop: null, low: Infinity };
  let down = null;
  for (let i = 0; i < 60 * 220 && !s.hit; i++) {
    const c = s.go({ speedPreset: 'slow', ...(down == null ? hand(s) : null) });
    if (c.wheels.touching && down == null) down = s.t;
    if (down != null) {
      if (!c.wheels.touching) o.low = Math.min(o.low, s.flight.pos.y - c.wheels.clearance - s.deck.plan.height);
      if (o.stop == null && c.wheels.touching && c.wheels.rolls < 0.5) { o.stop = s.t - down; o.left = s.runway.left; }
      if (s.t > down + 9) break;
    }
  }
  o.sink = s.events.find((e) => e.type === 'touchdown')?.sink ?? 0;
  o.trap = s.told.find((e) => e.type === 'trap');
  o.off = Math.abs(o.trap?.lateral ?? 99);
  return o;
}

{
  const s = spot(sea(ROUGH));
  const from = { ...s.deck.local(s.flight.pos.x, s.flight.pos.z) };
  let moved = 0;
  let air = 0;
  for (let i = 0; i < 3600; i++) {
    const c = s.go({});
    const p = s.deck.local(s.flight.pos.x, s.flight.pos.z);
    moved = Math.max(moved, Math.hypot(p.x - from.x, p.z - from.z));
    air += +!c.wheels.touching;
  }
  check('stands a minute on a deck that heaves 2 m and pitches 1.5 degrees: within a metre, on its wheels, no harm', moved < 1 && !air && !s.hit, `${moved.toFixed(2)} m, off its wheels ${air} frames`);
}
for (const type of ['military', 'fighter', 'f35']) {
  const bad = [];
  const wires = [0, 0, 0, 0, 0];
  let hard = 0;
  for (let i = 0; i < 16; i++) {
    const o = land(final(sea({ type, at: i * 7.3, wind: [[0, 12], [4, 10], [-6, 15], [0, 0]][i % 4], ...(i > 7 ? ROUGH : {}) }), 3000, { off: [0, 60, -120, 0][i % 4], high: [0, 20, -15, 0][(i >> 1) % 4] }));
    hard = Math.max(hard, o.sink);
    if (!o.trap || o.stop == null || o.stop > 6 || o.off > 2 || o.left < 20) bad.push(`${i}: ${o.trap ? `wire ${o.trap.wire}, ${o.off.toFixed(1)} m off, stands after ${o.stop?.toFixed(1)} s` : 'no wire'}`);
    else wires[o.trap.wire]++;
  }
  check(`${type}, hands off from 3 km, 16 seas and winds: a wire every time, stopped in the middle with deck to spare`, !bad.length, bad.length ? list(bad) : `wires 1 to 4: ${wires.slice(1).join(' ')}, hardest ${hard.toFixed(1)} m/s`);
}
{
  const bad = [];
  const wires = [0, 0, 0, 0, 0];
  for (const keys of [false, true]) for (let i = 0; i < 12; i++) {
    const s = final(sea({ at: 40 * hash(i, 9), heave: 0.5 + 1.5 * hash(i, 8), pitch: (0.4 + 0.9 * hash(i, 7)) / D, wind: [12 * (hash(i, 6) - 0.5), 18 * hash(i, 5)] }), 3500 + 2500 * hash(i, 2), { off: (hash(i, 3) - 0.5) * 1400, high: 150 * (hash(i, 4) - 0.4) });
    const novice = createNovice({ seed: i + 1, keys, aim: 75, near: 150 });
    const o = land(s, ({ runway: r, core }) => { const h = r ? novice(1 / 60, { distance: r.distance, height: r.height, lateral: r.lateral, track: -r.trackError, gamma: core.gamma }) : {}; return { turn: h.turn ?? 0, pitch: h.pitch ?? 0 }; });
    if (o.trap) wires[o.trap.wire]++;
    else bad.push(`${keys ? 'keys' : 'stick'} ${i}${s.hit ? ' hit' : ''}`);
  }
  check('first traps by people who have never landed: 22 of 24 at least', bad.length <= 2, `${24 - bad.length} of 24, wires ${wires.slice(1).join(' ')} ${list(bad)}`);
}
{
  const s = final(sea(ROUGH), 2000);
  s.core.board.hook = [0, 9, 6]; // it will not come down
  const o = land(s);
  check('no wire: full power, off the end of the strip and away, never below the deck by more than 3 m', !s.hit && !o.trap && o.stop == null && o.low > -3 && s.flight.pos.y > 25, `lowest ${o.low.toFixed(1)} m, at ${s.flight.pos.y.toFixed(0)} m after nine seconds`);
}
for (const type of ['military', 'fighter', 'f35']) {
  const bad = [];
  for (const at of [0, 3, 6, 9]) {
    const s = spot(sea({ type, at, ...ROUGH }));
    let g = 0;
    let low = Infinity;
    let off = null;
    for (let i = 0; i < 60 * 14 && !s.hit; i++) {
      const c = s.go({ powerPreset: i === 60 ? 2 : null });
      g = Math.max(g, c.ax);
      if (s.told.some((e) => e.type === 'shot') && !c.wheels.touching) { off ??= c.eas; low = Math.min(low, s.flight.pos.y - c.wheels.clearance); }
    }
    if (s.hit || !off || off < 1.1 * s.flight.dynamics.crew.gear.rotate || g < 1.5 || g > 4 || low < 10 || s.flight.pos.y < 60) bad.push(`${at}: ${off ? `off at ${off.toFixed(0)} m/s with ${g.toFixed(1)} g, lowest ${low.toFixed(0)} m` : 'never fired'}`);
  }
  check(`${type}, key 3 on the catapult: held until the engines give all they have, shot with 1.5 to 4 g, dips and climbs away`, !bad.length, list(bad));
}
for (const type of ['fighter', 'military', 'f35']) {
  // A whole visit with the keys the sentences ask for: way in, wire, catapult, off the bow.
  const s = sea({ type });
  const { flight, runtime, deck } = s;
  const keys = new Set();
  const said = [];
  let asks = null;
  runtime.prompts = { push: (p) => { asks = p; said.push(p.key); }, drop: () => { asks = null; } };
  runtime.input = { speedPreset: 'cruise', padIndex: null, consumePress: (k) => keys.delete(k) };
  runtime.operations = s.operations;
  const offers = createOffers({ runtime, flight, free: () => true, board: () => { spot(s); } });
  flight.pos.set(deck.pos.x + 4000 * deck.k, 300, deck.pos.z - 3000 * deck.k);
  Object.assign(flight, { heading: 4, speed: 180, pitch: 0, bank: 0 });
  let read = 0;
  let was = null;
  for (let i = 0; i < 60 * 95 && !s.hit && !s.told.some((e) => e.type === 'shot' && s.t > e.t + 9); i++) {
    offers.hand();
    s.go({ speedPreset: runtime.input.speedPreset, powerPreset: keys.delete('3') ? 2 : null });
    offers.update(1 / 60, deck, Math.hypot(flight.pos.x - deck.pos.x, flight.pos.z - deck.pos.z) / deck.k);
    read = asks && asks === was ? read + 1 : 0;
    was = asks;
    if (read === 90) { if (asks.key === 'Enter') keys.add('enter'); else { keys.add('3'); runtime.input.speedPreset = 'boost'; } }
  }
  const told = s.told.map((e) => e.type).filter((e) => e === 'trap' || e === 'shot').join(' ');
  check(`${type}: Enter, Enter, 3: onto her deck, onto the catapult, off the bow`, !s.hit && told === 'trap shot' && said.join(' ') === 'Enter Enter 3' && flight.pos.y > 60, `${said.join(' ')}: ${told}, at ${flight.pos.y.toFixed(0)} m${s.hit ? `, hit ${s.hit.part}` : ''}`);
}
