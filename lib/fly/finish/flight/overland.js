import { G, clamp, lag, smooth } from './core.js';

const HANDS = { off: 0.05, sec: 0.8, run: 2.5 }; // the stick that counts as let go; s until the aircraft looks for itself, and in a run
const LAND = [1.5, 2.7, 4.2, 6.2, 9, 13, 18, 25]; // s ahead the ground is asked for
const ROOFS = 8; // pieces of the way the town is asked for
const PIECE = 1.25; // s each
const ASIDE = 0.6; // rad to either side a way round is looked for
const SIDE = LAND.slice(2, 7);
const OVER = { least: 12, share: 0.6, most: 60, roof: 25 }; // m above a ridge: a share of the height one flies at now; above a roof
const BESIDE = 4; // m a wingtip may pass a wall at
const STEEP = 0.7; // rad at most
const HIGH = 5000; // m above the land there is nothing to look for

/**
 * Nobody at the stick: level flight goes on for as long as the land allows it. Where a ridge or a tower stands in the
 * way the aircraft climbs over it in good time, as a fighter of today does for a pilot who has passed out, and where
 * the land rises faster than it can, it turns to the lower side. One question a frame, only while the hands are off.
 */
export function createOverland({ flight, around }) {
  const slot = (way, sec) => ({ way, sec, x: 0, z: 0, top: -Infinity, over: 0 });
  const land = LAND.map((sec) => slot(0, sec));
  const roofs = Array.from({ length: ROOFS }, (_, i) => slot(0, (i + 1) * PIECE));
  const sides = [-1, 1].flatMap((way) => SIDE.map((sec) => slot(way, sec)));
  const all = [...land, ...roofs, ...sides];
  const ridge = slot(0, 0); // the steepest found so far: kept until it is passed, or the climb would come and go with the questions
  const known = [ridge, ...all];
  const worst = [0, 0, 0]; // left, straight on, right: the climb it takes against the climb there is
  const from = { x: 0, y: 0, z: 0 };
  const to = { x: 0, y: 0, z: 0 };
  let next = 0;
  let still = 0; // s without a hand
  let climbs = false;
  let climb = 0; // rad, what it holds
  let turns = 0; // -1, 1: round it

  const forget = () => {
    for (const s of all) s.top = -Infinity;
    ridge.top = -Infinity;
    climbs = false;
    climb = turns = 0;
  };
  /** The point `sec` ahead on the present track, or `way` beside it. */
  const ahead = (out, sec, way, k) => {
    const { vel } = flight.dynamics.core;
    const c = Math.cos(way * ASIDE);
    const s = Math.sin(way * ASIDE);
    out.x = flight.pos.x + (vel.x * c - vel.z * s) * sec * k;
    out.z = flight.pos.z + (vel.z * c + vel.x * s) * sec * k;
    return out;
  };
  /** One question to the land or to the town. */
  const ask = (k, agl, tight) => {
    const s = all[next];
    next = (next + 1) % (tight ? all.length : land.length + roofs.length);
    ahead(to, s.sec, s.way, k);
    s.x = to.x;
    s.z = to.z;
    if (roofs.includes(s)) {
      s.over = OVER.roof + 0.5 * flight.dynamics.F.b;
      from.y = flight.pos.y - 4;
      const roof = agl > 700 ? -Infinity : around.roofAlong(ahead(from, s.sec - PIECE, 0, k), to, BESIDE + 0.5 * flight.dynamics.F.b);
      s.top = roof + s.over;
      return;
    }
    s.over = clamp(OVER.share * agl, OVER.least, OVER.most);
    s.top = (around.groundAt(s.x, s.z) ?? -Infinity) + s.over;
  };

  return {
    /** After a rewind nobody waits: what the aircraft was about to hit is still there. */
    hurry() { still = 9; },
    /** The frame's stick, once the player has had his say. free: the aircraft is his, off the ground, and he is not landing. */
    steer(command, dt, { free, running, k }) {
      const { core, F } = flight.dynamics;
      const hands = Math.max(Math.abs(command.pitch || 0), Math.abs(command.turn || 0), Math.abs(command.roll || 0)) > HANDS.off;
      if (hands || !free) {
        if (still) forget();
        still = 0;
        return;
      }
      still += dt;
      const { vel } = core;
      const agl = flight.pos.y - flight.groundElev;
      const flat = Math.hypot(vel.x, vel.z);
      if (flat < 10 || agl > HIGH) return;
      const v = core.speed;
      const slow = 1.15 * F.ias.slow * (v / Math.max(1, core.eas));
      const zoom = Math.max(0, v * v - slow * slow) / (2 * G); // m the speed is worth
      const can = (along) => along * Math.max(0.01, 0.85 * core.excess) + 0.7 * zoom;
      const path = vel.y / flat;
      worst.fill(0);
      let steep = 0;
      let short = false;
      let found = null;
      for (const s of known) {
        if (s.top === -Infinity) continue;
        const x = (s.x - flight.pos.x) / k;
        const z = (s.z - flight.pos.z) / k;
        const along = (x * vel.x + z * vel.z) / flat;
        const rise = s.top - flight.pos.y;
        if (s.way) {
          worst[s.way + 1] = Math.max(worst[s.way + 1], rise / can(Math.hypot(x, z)));
          continue;
        }
        // Behind already, or beside the way since the aircraft has turned.
        if (along < 0.25 * v || Math.abs(x * vel.z - z * vel.x) / flat > 60 + 0.15 * along) {
          if (s === ridge) s.top = -Infinity;
          continue;
        }
        worst[1] = Math.max(worst[1], rise / can(along));
        const up = Math.atan(rise / Math.max(0.4 * v, along - 0.7 * v));
        if (up > steep) {
          steep = up;
          found = s;
        }
        short ||= rise - 0.4 * s.over > along * Math.min(path, 0.02);
      }
      if (found && found !== ridge) Object.assign(ridge, { x: found.x, z: found.z, top: found.top, over: found.over });
      ask(k, agl, worst[1] > 0.5 || turns);
      if (still < (running ? HANDS.run : HANDS.sec)) return;
      climbs = short || (climbs && steep > 0.004);
      const aim = climbs ? Math.min(steep, STEEP, Math.max(0.03, core.excess) + 0.45 * smooth(1, 1.8, v / slow)) : 0;
      // Up as fast as it takes, down again as slowly as a passenger likes it.
      climb = aim > climb ? lag(climb, aim, 5, dt) : Math.max(aim, climb - 0.045 * dt);
      if (climb > 0.003) {
        command.climb = Math.max(command.climb || 0, climb);
        command.over = true;
      }
      // Where all three are too steep, at the head of a valley, it goes on turning until it looks back down it.
      if (!turns && worst[1] > 0.85 && (worst[1] > 1.1 || Math.min(worst[0], worst[2]) < worst[1] - 0.1)) turns = worst[0] < worst[2] ? -1 : 1;
      if (turns && worst[1] < 0.5) turns = 0;
      if (turns) command.turn = 0.7 * turns;
    },
  };
}
