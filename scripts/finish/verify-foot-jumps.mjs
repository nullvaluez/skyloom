/** Whole outings, from the key to the seat again: over real towns, a mountain side, the sea, from 300 and from 38,000 ft, on one's back, in a turn, in a dive for the ground; and whatever breaks puts one back into the seat (lib/fly/finish/foot/service.js). */
import { town } from './_foot-bed.mjs';
import { outing, smoothness } from './_foot-outing.mjs';
import { check } from './_physics-world.mjs';

const FT = 0.3048, num = (v, n = 1) => (Number.isFinite(v) ? v.toFixed(n) : String(v));
const battery = town('battery', { land: () => 8 }), sydney = town('sydney', { land: (x) => 10 + 8 * Math.sin(x / 800) }), powell = town('powell', { land: () => 280 });
const at = (t, dx = 0, dz = 0) => ({ x: t.x + dx, z: t.z + dz });
const alps = (x, z) => 1400 + 1100 * Math.abs(Math.sin(x / 2600)) + 300 * Math.sin(z / 1500), slope = { x: 2600 * 0.45, z: -5.9e6 };
const sea = { x: 1e6, z: -4.9e6 };

/** One who holds only W, presses Space once near the ground, looks round, walks a little and goes home. */
const lazy = ({ dive = true, wait = 2.2, quick = false } = {}) => (o) => {
  const { foot, service } = o;
  if (o.t > 0.5 && !o.jed) { o.jed = true; service.begin(); o.hold('w', dive); }
  if (foot.mode === 'sill' && foot.since > wait && !o.out) { o.out = true; o.press('j'); }
  if (foot.mode === 'canopy' && foot.agl < 14 && !o.flared) { o.flared = true; o.press('space'); }
  if (foot.mode === 'walk' && foot.since > 5 && !o.up) { o.up = foot.since; o.hold('w', false); o.press(quick ? 'escape' : 'j'); }
  if (o.up && !foot.on && (o.after = (o.after ?? 0) + 1) > 240) o.over = true;
};
const PLACES = [
  ['over a city from 1,000 ft', { id: 'fighter', place: at(battery, 500, 500), town: battery, land: () => 8, at: { agl: 1000 * FT } }],
  ['over a suburb from 2,000 ft in a light aircraft', { id: 'prop', place: at(powell), town: powell, land: () => 280, at: { agl: 2000 * FT, speed: 58 } }],
  ['over a mountain side in an airliner', { id: 'a320', place: slope, land: alps, at: { agl: 900, speed: 130, heading: 1.57 } }],
  ['over the sea', { id: 'f35', place: sea, land: () => 0, water: () => true, at: { agl: 700 } }],
  ['at night over Sydney', { id: 'warbird-prop', place: at(sydney, -300), town: sydney, land: (x) => 10 + 8 * Math.sin(x / 800), at: { agl: 800, speed: 110 } }],
  ['from 300 ft at 240 m/s', { id: 'military', place: at(powell, 300), town: powell, land: () => 280, at: { agl: 300 * FT, speed: 240 } }],
  ['from 38,000 ft', { id: 'b777', place: at(battery, 900), town: battery, land: () => 8, at: { alt: 38000 * FT, speed: 250 } }, { quick: true }],
  ['on its back', { id: 'shrike', place: at(sydney), town: sydney, land: (x) => 10 + 8 * Math.sin(x / 800), at: { agl: 900, bank: 3.1, speed: 200 } }],
  ['in a hard turn', { id: 'fighter', place: at(battery, -700, 300), town: battery, land: () => 8, at: { agl: 700, bank: 1.35, speed: 190 } }],
  ['on autopilot', { id: 'bizjet', place: at(powell, 100, 100), town: powell, land: () => 280, at: { agl: 1200, speed: 150, auto: true } }],
  ['in a dive for the ground', { id: 'fighter', place: at(battery, 200, -900), town: battery, land: () => 8, at: { agl: 420, pitch: -1.05, speed: 230 } }, { wait: 0, pulls: 330 }],
  ['from a C-17, hands off', { id: 'c17', place: at(powell, 0, -300), town: powell, land: () => 280, at: { agl: 1500, speed: 120 } }, { dive: false }],
];
const only = process.argv[2], costs = {};
for (const [name, plan, how] of PLACES) {
  if (only && !name.includes(only)) continue;
  const o = outing({ sec: 420, ...plan, script: lazy(how) }), { rows } = o, k = o.service.S.k, first = rows.findIndex((r) => r.on), out = rows.findIndex((r) => r.events.some((e) => e.type === 'out')), seat = rows.findIndex((r, i) => i > first && !r.on);
  const touch = rows.flatMap((r) => r.events).find((e) => e.type === 'touch'), s = smoothness(rows), end = rows.at(-1), modes = [...new Set(rows.map((r) => r.mode))].join(' ');
  let under = 0; for (const r of rows) if (r.on) { const g = plan.land(r.eye.x, r.eye.z), low = r.mode === 'walk' && o.service.body.how === 'swims' ? -1.3 : 0.3; if (r.eye.y < g + low - (plan.water ? 1.6 : 0)) under++; }
  const jets = rows.filter((r) => r.on).every((r) => r.jet.y > plan.land(r.jet.x, r.jet.z) + 15), back = rows[seat], prev = rows[seat - 1];
  for (const [mode, [ms, n]] of Object.entries(o.ms.by)) { const c = (costs[mode] ??= [0, 0]); c[0] += ms; c[1] += n; }
  const ok = o.over && !o.errors.length && !end.on && !o.runtime.simHold.list().length && !o.flight.away && touch && touch.sink < 3.2 && !under && jets && s.eye < 900 && s.rise < 1900 && s.jet < (how?.pulls ?? 160) && s.look < 3.3 && Math.abs(back.jet.tas - prev.jet.tas) < 1;
  check(name, ok, ok ? `down after ${num(rows.find((r) => r.events.includes(touch)).t - rows[out].t, 0)} s with ${num(touch.sink)} m/s on ${touch.surface}, ${o.up ? `back in the seat ${num(back.t - rows.find((r) => r.mode === 'rise').t)} s after the key` : ''}` : `${modes}; over ${!!o.over}, errors ${o.errors[0]?.slice(0, 300) ?? 'none'}, touch ${JSON.stringify(touch)}, under the ground ${under}, aircraft clear ${jets}, away ${!!o.flight.away}, ${JSON.stringify(s)}`);
}

if (!only) {
  const mean = Object.entries(costs).map(([mode, [ms, n]]) => [mode, ms / n]);
  check('it costs little (node, one core, towns as blocks)', mean.every(([, ms]) => ms < 0.4), mean.map(([mode, ms]) => `${mode} ${num(ms * 1000, 0)}`).join(', ') + ' microseconds a picture');

  // ---- J answers in the next picture ----
  const first = outing({ sec: 2, place: at(battery, 500, 500), town: battery, land: () => 8, at: { agl: 600 }, script(o) { if (o.t > 0.5 && !o.jed) { o.jed = true; o.service.begin(); } } }), i = first.rows.findIndex((r) => r.on), a = first.rows[i - 1], c = first.rows[i];
  const near = (r) => Math.hypot((r.eye.x - r.jet.x) / c.k, r.eye.y - r.jet.y, (r.eye.z - r.jet.z) / c.k);
  check('J answers in the next picture', c.mode === 'sill' && near(a) - near(c) > 0.3 && c.events.some((e) => e.type === 'sill'), `the eye is ${num(near(a) - near(c), 2)} m nearer`);

  // ---- J held: straight out; Escape at the edge: the seat again ----
  const held = outing({ sec: 8, place: at(powell), town: powell, land: () => 280, at: { agl: 900 }, script(o) { if (o.t > 0.5 && !o.jed) { o.jed = true; o.service.begin(); o.hold('j'); } } });
  const jjj = outing({ sec: 260, place: at(powell), town: powell, land: () => 280, at: { agl: 900 }, script(o) { if (o.t > 0.5 && !o.jed) { o.jed = true; o.service.begin(); } if (o.jed && o.t - (o.pressed ?? 0) > 1.5) { o.pressed = o.t; o.press('j'); } if (o.foot.mode === 'walk') o.over = true; } });
  check('J, J, J: out, open, down, and never torn out of the sky', jjj.over && !jjj.rows.some((r) => r.mode === 'rise') && jjj.rows.find((r) => r.mode === 'open').agl > 500, `open at ${num(jjj.rows.find((r) => r.mode === 'open')?.agl ?? 0, 0)} m`);
  check('J held goes straight out', held.rows.find((r) => r.mode === 'fall')?.t < 3.3, `${num(held.rows.find((r) => r.mode === 'fall')?.t - 0.5)} s after the key`);
  const back = outing({ sec: 6, place: at(powell), town: powell, land: () => 280, at: { agl: 900 }, script(o) { if (o.t > 0.5 && !o.jed) { o.jed = true; o.service.begin(); } if (o.foot.mode === 'sill' && o.foot.since > 1.2) o.press('escape'); } });
  check('Escape at the edge leads back into the seat', !back.rows.at(-1).on && back.rows.at(-1).jet.mode === 'free' && smoothness(back.rows).jet < 160 && !back.errors.length, JSON.stringify([back.rows.at(-1).mode, back.rows.at(-1).jet.mode, smoothness(back.rows), back.errors]));

  // ---- the turn is held until somebody steers ----
  const turns = outing({ sec: 200, place: at(powell), town: powell, land: () => 280, at: { agl: 600 }, script(o) { lazy({ quick: true })(o); if (o.after === 1) o.bank = o.rows.at(-1).jet.bank; if (o.after === 240) o.bank2 = o.rows.at(-1).jet.bank; } });
  check('back in the seat the turn is held', Math.abs(turns.bank) > 0.4 && Math.abs(turns.bank2 - turns.bank) < 0.35, `${num(turns.bank * 57.3, 0)} degrees at the hand-over, ${num(turns.bank2 * 57.3, 0)} four seconds later`);

  // ---- never without a way home ----
  const low = outing({ sec: 40, id: 'fighter', place: sea, land: () => 0, water: () => true, at: { alt: 18, speed: 230 }, script(o) { if (o.t > 0.5 && !o.jed) { o.jed = true; o.service.begin(); o.press('j'); } } });
  const outAt = low.rows.find((r) => r.mode === 'fall');
  check('J at 18 m over the sea: up first, then out, and the parachute stands', outAt?.agl > 50 && low.rows.some((r) => r.mode === 'canopy') && !low.errors.length, `out at ${num(outAt?.agl ?? 0, 0)} m, the canopy stands at ${num(low.rows.find((r) => r.mode === 'canopy')?.agl ?? 0, 0)} m`);
  const nobody = outing({ sec: 200, place: at(battery, -500), town: battery, land: () => 8, at: { agl: 1200 }, script(o) { if (o.t > 0.5 && !o.jed) { o.jed = true; o.service.begin(); } if (o.foot.mode === 'sill' && o.foot.since > 2 && !o.out) { o.out = true; o.press('j'); } if (o.foot.mode === 'walk' && o.foot.since > 1) o.over = true; } });
  check('whoever does nothing at all lands all the same', nobody.over && nobody.rows.flatMap((r) => r.events).some((e) => e.type === 'touch' && e.level === 'slide'));

  // ---- off a tower: the parachute again ----
  const tower = battery.blocks.filter((b) => b.high > 150 && battery.inside(b.p, b.x, b.z))[0];
  const base = outing({ sec: 150, place: { x: tower.x, z: tower.z }, town: battery, land: () => 8, at: { alt: tower.topY + 900, speed: 90 }, script(o) {
    const { foot, service } = o, { S } = service;
    if (o.t > 0.5 && !o.jed) { o.jed = true; service.begin(); }
    if (foot.mode === 'sill' && foot.since > 2 && !o.out) { o.out = true; o.press('j'); }
    if (foot.mode === 'canopy' && !o.set) { o.set = true; Object.assign(service.c, { x: (tower.x - S.base.x) / S.k, z: (tower.z - S.base.z) / S.k, y: tower.topY + 12, vx: 0, vz: 0, vy: -2 }); }
    if (foot.mode === 'walk' && !o.again) o.hold('w');
    if (foot.events.some((e) => e.again)) o.again = o.t;
    if (o.again && foot.mode === 'walk') o.over = true;
  } });
  check('over the edge of a tower the parachute opens again', base.over && base.again, base.again ? `${num(base.rows.at(-1).t - base.again, 0)} s from the roof to the street` : base.errors[0] ?? base.rows.at(-1).mode);

  // ---- on the ground: out, round it, in again ----
  const { TYPES } = await import('./_physics-world.mjs'), ground = [];
  for (const id of TYPES) {
    const start = {}, o = outing({ id, sec: 60, place: at(powell, 4000), land: () => 280, at: { parks: true, heading: 0.8 }, script(q) {
      const { foot, service, flight } = q;
      if (q.t > 0.3 && !q.eed) { q.eed = true; Object.assign(start, { x: flight.pos.x, y: flight.pos.y, z: flight.pos.z, heading: flight.heading, pitch: flight.pitch, bank: flight.bank, speed: flight.speed }); service.climb(); }
      if (foot.mode === 'walk' && !q.first) { q.first = foot.near; q.walks = q.t; }
      // Round it: along its side to the tail, round the tail, forward again on the other side and round the nose.
      if (foot.mode === 'walk' && q.t - q.walks < 26) { const S = service.S, a = Math.atan2(foot.pos.x - S.base.x, -(foot.pos.z - S.base.z)); service.E.yaw = a - Math.PI / 2 - 0.12 * (Math.hypot(foot.pos.x - S.base.x, foot.pos.z - S.base.z) / S.k > 0.55 * S.long ? 1 : -1); service.E.taken = true; q.hold('w'); q.hold('shift'); q.far = Math.max(q.far ?? 0, Math.hypot(foot.pos.x - S.base.x, foot.pos.z - S.base.z) / S.k);
        for (const [x0, z0, x1, z1] of S.exit.boxes) { const s = Math.sin(0.8), co = Math.cos(0.8), dx = (foot.pos.x - S.base.x) / S.k, dz = (foot.pos.z - S.base.z) / S.k, x = Math.abs(co * dx + s * dz), z = -s * dx + co * dz; if (x > x0 && x < x1 && z > z0 && z < z1) q.inside = true; } }
      if (foot.mode === 'walk' && q.t - q.walks >= 26) { q.hold('w', false); q.hold('shift', false); if (!q.put) { q.put = true; const S = service.S, s = Math.sin(0.8), co = Math.cos(0.8), [fx, fz] = S.exit.foot; Object.assign(service.body, { x: S.base.x + (co * fx - s * fz) * S.k, z: S.base.z + (s * fx + co * fz) * S.k, vx: 0, vz: 0 }); } else if (foot.near) q.press('e'); }
      if (q.put && !foot.on) { q.over = true; q.end = { x: flight.pos.x, y: flight.pos.y, z: flight.pos.z, heading: flight.heading, pitch: flight.pitch, bank: flight.bank, speed: flight.speed }; }
    } });
    ground.push({ id, first: o.first, over: !!o.over, same: JSON.stringify(start) === JSON.stringify(o.end), inside: !!o.inside, errors: o.errors.length, eye: smoothness(o.rows.filter((r) => r.mode !== 'walk' || !o.put)).eye, far: o.far });
  }
  const wrong = ground.filter((g) => !g.first || !g.over || !g.same || g.inside || g.errors);
  check('E beside a runway: out of all 27, round them and in again, and each stands as it stood, to the last bit', !wrong.length, wrong.length ? JSON.stringify(wrong.slice(0, 3)) : `${ground.length} types`);
  const homeward = outing({ id: 'a320', sec: 60, place: at(powell, 4000), land: () => 280, at: { parks: true }, script(q) { if (q.t > 0.3 && !q.eed) { q.eed = true; q.service.climb(); } if (q.foot.mode === 'walk') { q.hold('w'); q.hold('shift'); if (q.foot.since > 20) q.press('escape'); } if (q.eed && q.t > 5 && !q.foot.on) q.over = true; } });
  check('Escape leads back to it from far away', homeward.over && !homeward.errors.length, `from ${num(Math.max(...homeward.rows.map((r) => Math.hypot(r.pos.x - r.jet.x, r.pos.z - r.jet.z) / r.k)), 0)} m`);

  // ---- a ship at sea ----
  const { imp } = await import('./_physics-world.mjs'), { Deck } = await imp('finish/physics/deck.js'), ship = new Deck({ x: sea.x, z: sea.z, heading: 0.4, speed: 0 });
  const boards = outing({ sec: 90, place: sea, land: () => 0, water: () => true, at: { agl: 700 }, script(q) { q.runtime.deck = ship; lazy({ dive: false })(q); const S = q.service.S; if (q.foot.mode === 'canopy' && !q.set) { q.set = true; Object.assign(q.service.c, { x: (ship.pos.x - S.base.x) / S.k, z: (ship.pos.z - S.base.z) / S.k, y: ship.pos.y + 13, vx: 0, vy: -3, vz: 0 }); } if (q.foot.mode === 'walk' && q.foot.since > 1) q.over = true; } });
  const aboard = boards.rows.flatMap((r) => r.events).find((e) => e.type === 'touch');
  check('the deck of a ship is ground', boards.over && !boards.errors.length && aboard?.surface === 'concrete' && Math.abs(aboard.y - ship.pos.y) < 2.5, boards.errors[0]?.slice(0, 200) ?? `${aboard?.surface} at ${num(aboard?.y ?? 0)} m`);

  // ---- the world moves under him ----
  let warp = 3; const moved = outing({ sec: 60, place: at(powell), town: powell, land: () => 280, at: { agl: 900 }, script(q) { q.foot.place = () => warp; lazy()(q); if (q.foot.mode === 'canopy' && !q.warped) { q.warped = true; warp = 4; q.flight.pos.set(sea.x, 900, sea.z); q.there = q.t; } if (q.warped && q.t - q.there > 1) q.over = true; } });
  check('a journey while he is out: he sits in the aircraft, there', moved.over && !moved.foot.on && !moved.flight.away && !moved.errors.length && Math.abs(moved.flight.pos.x - sea.x) < 3000);

  // ---- a chosen mark ----
  const marked = outing({ sec: 200, place: at(powell, 0, 200), town: powell, land: () => 280, at: { agl: 700, speed: 70 }, script(o) { lazy({ quick: true })(o); if (o.foot.mode === 'sill' && o.foot.since > 1.8 && !o.marks) { o.marks = true; o.press('mark'); } if (o.foot.target) o.seen = { ...o.foot.target }; } });
  check('what one looks at becomes the mark, and how close one came is told', marked.seen && Number.isFinite(marked.seen.y) && marked.rows.flatMap((r) => r.events).find((e) => e.type === 'touch')?.from > 0, `${num(marked.rows.flatMap((r) => r.events).find((e) => e.type === 'touch')?.from ?? NaN, 0)} m`);

  // ---- WHATEVER BREAKS PUTS ONE BACK INTO THE SEAT, in every state ----
  const breaks = [
    ['the ground throws', (o) => { o.runtime.engine.getElevationAt = () => { throw Error('no tile'); }; }],
    ['the air throws', (o) => { o.runtime.airMass.wind = () => { throw Error('no air'); }; }],
    ['the houses throw', (o) => { o.runtime.satBuildings.queryColumns = () => { throw Error('no houses'); }; }],
    ['a height is no number', (o) => { o.runtime.engine.getElevationAt = () => NaN; }],
    ['the picture throws', (o) => { o.runtime.camera.position.set = () => { throw Error('no camera'); }; }],
  ];
  let bad = 0, tried = 0; const told = [];
  for (const state of ['sill', 'fall', 'open', 'canopy', 'touch', 'walk', 'rise/calls', 'rise/line', 'rise/flies']) for (const [what, spoil] of breaks) {
    const [mode, phase] = state.split('/');
    const o = outing({ sec: 260, place: at(powell, 40), town: powell, land: () => 280, at: { agl: 420, speed: 90 }, script: lazy({ quick: phase === 'flies' }), spoil(q) {
      if (!q.spoilt && q.foot.mode === mode && (!phase || q.foot.phase === phase) && q.foot.since > 0.05) { q.spoilt = q.t; spoil(q); }
      if (q.spoilt && !q.foot.on) { if (!q.healed) { q.healed = q.t; q.runtime.engine.getElevationAt = q.sim.elevation; q.runtime.airMass.wind = (out) => out.set(0, 0, 0); q.runtime.satBuildings.queryColumns = () => []; delete q.runtime.camera.position.set; } if (q.t - q.healed > 1.5) q.over = true; }
      if (q.spoilt && q.t - q.spoilt > 12) q.over = true;
    } });
    if (!o.spoilt) { told.push(`${state}: never got there`); bad++; continue; }
    tried++;
    const e = o.rows.at(-1), home = !o.foot.on && !o.runtime.simHold.list().length && !o.flight.away && [e.pos.x, e.pos.y, e.pos.z].every(Number.isFinite) && e.pos.y > 280 + 60 && e.jet.mode === 'free';
    const harmless = o.foot.on && o.errors.length === 0; // that state never asks for it
    if (!home && !harmless) { bad++; told.push(`${state}, ${what}: on ${o.foot.on} ${o.foot.mode}, held ${o.runtime.simHold.list()}, y ${num(e.pos.y)}`); }
  }
  check('whatever breaks in any state, one sits in an aircraft that flies', !bad && tried > 40, bad ? told.slice(0, 5).join('; ') : `${tried} times`);
}
