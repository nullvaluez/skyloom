import { SLOPE } from './deck.js';

/** What the world does to the aircraft, in the flight state (../flight/state.js), for camera, sound, effects and the drawn wheels. */
export const createWheelState = () => ({
  surface: null, // what the wheels stand on or would find below: 'runway' 'concrete' 'asphalt' 'grass' 'soil' 'sand' 'rock' 'snow' 'ice'; null away from the ground
  lift: 0, wake: 0, // m/s: rising air (hill, thermal, rain); the strongest wind of a vortex or an engine's jet on the wing
  danger: 0, contactIn: 99, // 0..1: how much of what it can still do it takes to miss what lies ahead (0 on a landing); s until then, 99: nothing there
  deck: { near: false, on: false, distance: 0, ball: 0, line: 0, hook: 0, wire: 0, out: 0, shot: 0 }, // a ship ahead or below: m to its ramp, deg over the slope, m right of the line; hook 0..1 down; the wire that holds, 1..4, and m it has run out; m along the catapult
  wheels: [0, 1, 2].map(() => ({ // left main, right main, nose or tail
    body: { x: 0, y: 0, z: 0 }, // m from pos, right, up, aft: where the tyre meets the ground with the strut as at rest. Its place: pos + q * (body + up * travel)
    load: 0, // share of what it carries at rest
    get on() { return this.load > 0; },
    travel: 0, // m the strut is pressed in from where it stands at rest, negative when it hangs
    slip: 0, skid: 0, // rad it runs beside its own direction; 0..1 of rubber lost (smoke, squeal)
    spin: 0, // m/s at the rim
    steer: 0, // rad, + right
  })),
});

export function readWorld(s, flight) {
  const { world, dynamics, path } = flight;
  if (!world || path == null) {
    s.surface = null;
    s.lift = s.wake = s.danger = 0;
    s.contactIn = 99;
    s.deck.near = s.deck.on = false;
    for (const w of s.wheels) w.load = w.travel = w.slip = w.skid = w.steer = 0;
    return;
  }
  const { core } = dynamics;
  const { at } = world.air;
  const { wheels } = core;
  s.gust.copy(at.gust);
  s.tas = s.vel.distanceTo(s.wind);
  s.turb = at.turb;
  world.air.ride.report(s);
  s.lift = at.lift;
  s.wake = at.wake;
  s.danger = world.lookout.danger;
  s.contactIn = Math.min(99, world.lookout.sec);
  s.surface = world.ground.known ? world.ground.kind : null;
  s.grounded = wheels.touching;
  s.surf.gear = core.gear;
  s.surf.spoiler = core.spoiler;
  s.surf.reverse = core.reverse;
  readDeck(s.deck, core.board, world);
  for (let i = 0; i < 3; i++) {
    const w = s.wheels[i];
    const g = wheels.legs[i];
    w.body.x = g.x;
    w.body.y = g.y;
    w.body.z = g.z;
    w.load = g.load;
    w.travel = core.gear > 0.98 ? g.travel - g.rest : -g.rest;
    w.slip = g.slip;
    w.skid = g.skid;
    w.spin = g.spin;
    w.steer = i === 2 ? wheels.angle : 0;
  }
}

function readDeck(d, board, { referee: { site }, ground }) {
  const way = site.runway?.deck ? site.runway : null;
  d.near = !!way;
  d.on = ground.kind === 'deck';
  if (!board) return;
  d.hook = board.hooked;
  d.wire = board.done ? 0 : board.wire;
  d.out = board.out;
  d.shot = board.shot?.s ?? 0;
  if (!way) return;
  d.distance = way.distance;
  d.line = way.lateral;
  const ahead = way.distance + way.aim;
  d.ball = ahead > 5 ? (Math.atan2(way.height, ahead) * 180) / Math.PI - SLOPE : 0;
}
