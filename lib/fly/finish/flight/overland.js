import { G, clamp, lag, smooth } from './core.js';

const HANDS = { off: 0.05, sec: 0.8, run: 2.5 }; // the stick that counts as let go; s until the aircraft looks for itself, and in a run
const LAND = [1.5, 2.7, 4.2, 6.2, 9, 13, 18, 25]; // s ahead the ground is asked for
const ROOFS = 8; // pieces of the way the town is asked for
const PIECE = 1.25; // s each
const ROUND = { turn: 0.7, far: 1.2 }; // a way round: share of the turn key, and rad it turns before it goes straight on
const SIDE = LAND.slice(2, 7);
const OVER = { least: 12, share: 0.6, most: 60, roof: 25 }; // m above a ridge: a share of the height one flies at now, never less than half a wing; above a roof
const BESIDE = 4; // m a wingtip may pass a wall at
const STEEP = 0.7; // rad at most
const HIGH = 5000; // m above the land there is nothing to look for
const LIFT = { most: 1500, turn: 40 }; // m a rewind gives at most, and what a way round must save to be taken instead of the straight one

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
  const can = {};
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

  /** What this type can do at v m/s: a heavy one answers late, bends its path slowly and turns in a wide bow. */
  const read = (v, eas) => {
    const { core: { excess }, F } = flight.dynamics;
    const slow = 1.15 * F.ias.slow * (v / Math.max(1, eas));
    can.v = v;
    can.spare = v / slow;
    can.late = 0.25 + (1 / F.ka + 1 / F.wq) / 0.75; // s, as core.js levels
    can.bends = Math.min(0.42, (0.42 * F.nmax * G) / v); // rad/s
    can.steep = Math.min(STEEP, Math.max(0.03, excess) + 0.45 * smooth(1, 1.8, can.spare));
    can.power = Math.max(0.01, 0.85 * excess); // m of climb for each m of the way, for as long as one likes
    can.zoom = Math.max(0, v * v - slow * slow) / (2 * G); // m the speed is worth
    can.rolls = 0.3 + 40 / F.roll; // s until a turn is one
    can.turns = (ROUND.turn * Math.min(Math.tan(F.bank / 57.3), Math.sqrt((F.steer * F.nmax) ** 2 - 1)) * G) / v; // rad/s
  };
  /** m of height it gains in t seconds: first the path has to bend, then speed and engines pay for the climb. */
  const gains = (t) => {
    const on = Math.max(0, t - can.late);
    const full = can.steep / can.bends;
    const bent = on < full ? 0.5 * can.bends * on * on : can.steep * (on - 0.5 * full);
    return Math.max(1, Math.min(can.v * bent, can.v * t * can.power + 0.7 * can.zoom));
  };
  /** The climb that has gained `rise` metres after t seconds, rad: all it has where nothing less will do. */
  const angle = (rise, t) => {
    const on = Math.max(0.4, t - can.late);
    const left = on * on - (2 * rise) / (can.v * can.bends);
    return left > 0 ? can.bends * (on - Math.sqrt(left)) : STEEP;
  };
  /** The point t seconds ahead of { pos, vel } on its track, or on the way round to one side. */
  const ahead = (out, { pos, vel }, t, way, k) => {
    const on = way ? Math.max(0, t - can.rolls) : 0;
    const turned = Math.min(ROUND.far, on * can.turns);
    const bow = turned / can.turns;
    const along = t - on + Math.sin(turned) / can.turns + (on - bow) * Math.cos(turned); // s of the present way
    const aside = way * ((1 - Math.cos(turned)) / can.turns + (on - bow) * Math.sin(turned));
    out.x = pos.x + (vel.x * along - vel.z * aside) * k;
    out.z = pos.z + (vel.z * along + vel.x * aside) * k;
    return out;
  };
  const wing = () => 0.5 * flight.dynamics.F.b;
  /** m to keep above the land, for one that flies agl metres over it now. */
  const margin = (agl) => clamp(OVER.share * agl, Math.max(OVER.least, wing()), OVER.most);
  /** The highest roof of the piece of the way that ends t seconds ahead. */
  const roof = (m, t, way, k) => {
    from.y = m.pos.y - 4;
    return around.roofAlong(ahead(from, m, t - PIECE, way, k), ahead(to, m, t, way, k), BESIDE + wing()) + OVER.roof + wing();
  };

  /** One question to the land or to the town. */
  const ask = (m, k, agl, tight) => {
    const s = all[next];
    next = (next + 1) % (tight ? all.length : land.length + roofs.length);
    ahead(to, m, s.sec, s.way, k);
    s.x = to.x;
    s.z = to.z;
    if (roofs.includes(s)) {
      s.over = OVER.roof + wing();
      s.top = agl > 700 ? -Infinity : roof(m, s.sec, 0, k);
      return;
    }
    s.over = margin(agl) + (s.way ? 0.5 * wing() : 0); // the inner wing hangs down in a turn
    s.top = (around.groundAt(s.x, s.z) ?? -Infinity) + s.over;
  };

  return {
    /** After a rewind nobody waits: what the aircraft was about to hit is still there. way: where `lacks` has found the way out. */
    hurry(way = 0) {
      forget();
      still = 9;
      turns = way;
    },
    /**
     * m: a moment of the flight (state.js) it is to go on from. What it lacks there, m of height, to get out of it by
     * itself, and the side it would turn to: { lift, way }. Nothing in front of a hill that it can climb.
     */
    lacks(m) {
      const { core } = flight.dynamics;
      read(m.tas, (m.tas * core.eas) / core.speed);
      const agl = m.pos.y - (around.groundAt(m.pos.x, m.pos.z) ?? -Infinity);
      const over = margin(agl);
      let best = { lift: Infinity, way: 0 };
      for (const way of [0, -1, 1]) {
        let lift = way ? LIFT.turn : 0;
        for (const t of LAND) lift = Math.max(lift, (around.groundAt(ahead(to, m, t, way, m.k).x, to.z) ?? -Infinity) + over - m.pos.y - gains(t));
        if (agl < 700) for (let i = 1; i <= ROOFS; i++) lift = Math.max(lift, roof(m, i * PIECE, way, m.k) - m.pos.y - gains(i * PIECE));
        if (lift < best.lift) best = { lift, way };
      }
      if (best.way && best.lift === LIFT.turn) best.lift = 0;
      best.lift = Math.min(LIFT.most, best.lift);
      return best;
    },
    /** The frame's stick, once the player has had his say. free: the aircraft is his, off the ground, and he is not landing. */
    steer(command, dt, { free, running, k }) {
      const { core } = flight.dynamics;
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
      read(core.speed, core.eas);
      const path = vel.y / flat;
      const least = Math.max(OVER.least, 1.2 * wing());
      worst.fill(0);
      let steep = 0;
      let short = false;
      let found = null;
      for (const s of known) {
        if (s.top === -Infinity) continue;
        const rise = s.top - flight.pos.y;
        const must = rise - Math.max(0, s.over - least); // to stay alive, not to be at ease
        if (s.way) {
          worst[s.way + 1] = Math.max(worst[s.way + 1], must / gains(s.sec));
          continue;
        }
        const x = (s.x - flight.pos.x) / k;
        const z = (s.z - flight.pos.z) / k;
        const along = (x * vel.x + z * vel.z) / flat;
        // Behind already, or beside the way since the aircraft has turned.
        if (along < 0.25 * can.v || Math.abs(x * vel.z - z * vel.x) / flat > 60 + 0.15 * along) {
          if (s === ridge) s.top = -Infinity;
          continue;
        }
        worst[1] = Math.max(worst[1], must / gains(along / flat));
        // Room to spare is for what is still far: right before a ridge it is enough to be over it.
        const wants = must + (rise - must) * smooth(1, 6, along / flat);
        const up = wants > 0 ? angle(wants, along / flat) : 0;
        if (up > steep) {
          steep = up;
          found = s;
        }
        short ||= rise - 0.4 * s.over > along * Math.min(path, 0.02);
      }
      if (found && found !== ridge) Object.assign(ridge, { x: found.x, z: found.z, top: found.top, over: found.over });
      ask({ pos: flight.pos, vel }, k, agl, worst[1] > 0.5 || turns);
      if (still < (running ? HANDS.run : HANDS.sec)) return;
      climbs = short || (climbs && steep > 0.004);
      const aim = climbs ? Math.min(steep, can.steep) : 0;
      // Up as fast as it takes, down again as slowly as a passenger likes it.
      climb = aim > climb ? lag(climb, aim, 5, dt) : Math.max(aim, climb - 0.045 * dt);
      if (climb > 0.003) {
        command.climb = Math.max(command.climb || 0, climb);
        command.over = true;
      }
      // Where all three are too steep, at the head of a valley, it goes on turning until it looks back down it.
      if (!turns && worst[1] > 0.85 && (worst[1] > 1.1 || Math.min(worst[0], worst[2]) < worst[1] - 0.1)) turns = worst[0] < worst[2] ? -1 : 1;
      if (turns && worst[1] < 0.5) turns = 0;
      if (turns) command.turn = ROUND.turn * turns;
    },
  };
}
