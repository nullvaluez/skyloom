import { Matrix4, Quaternion, Vector3 } from 'three';

/**
 * From the flight to actuators, from actuators to one matrix a moving part.
 * A drive's number k is what the pilot's systems ask for; a part turns by
 * k * range about its axis, moves by k * travel, and rides on its parent.
 * Signs: aileron, flap, stab + trailing edge down, rudder + trailing edge right,
 * gear 0 down 1 up, door 0 shut 1 open, wheel and fan in radians, oleo in metres,
 * spoiler 1 up (an airliner's lids rise one after the other: dump and spoil, late 0 beside the body, 1 the last), flex in g beyond level flight, split 1 open, droop 1 = nose down for landing,
 * look 1 = the pilot's head 75 degrees to the right, nod 1 = 35 degrees up, reverse 1 = sleeves slid back.
 * A part can be put away: `hide` while that k is 1, `show` only while it is 1 (the blur of a fan that turns).
 */
const m = Array.from({ length: 96 }, () => new Matrix4());
const q = new Quaternion();
const LID = 0.45; // share of the whole wave that one spoiler takes to rise
const AWAY = 4; // s after which a canopy that was blown off is seven hundred metres behind
const axis = new Vector3();
const pivot = new Vector3();
const arm = new Vector3();
const local = new Matrix4();
const one = new Vector3(1, 1, 1);

export function solveParts(parts, k, out) {
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const v = p.late === undefined ? k[p.drive] ?? 0 : Math.max(p.late > 0.2 ? k[p.spoil] ?? 0 : 0, smooth(p.late * (1 - LID), p.late * (1 - LID) + LID, k.dump ?? 0));
    p.crew ??= p.name === 'canopy' ? 3 : p.name === 'cabin' ? 2 : /^(neck|head)/.test(p.name ?? '') ? 1 : 9; // FOOT: 1, its pilot has left it; 2, his own cockpit is drawn round him
    const off = p.crew === 3 ? k.blown ?? 0 : 0; // FOOT: s since the canopy over a seat that flies was blown off: it turns on beyond its stop, up and away with the air
    if ((p.hide !== undefined && k[p.hide] >= 1) || (p.show !== undefined && !(k[p.show] >= 1)) || k.left >= p.crew || off > AWAY) {
      m[i].makeScale(0, 0, 0);
    } else {
      pivot.fromArray(p.pivot);
      q.setFromAxisAngle(axis.fromArray(p.axis), (v + 5 * off) * p.range);
      // T(pivot) R T(-pivot) T(travel k)
      arm.fromArray(p.travel).multiplyScalar(v).sub(pivot).applyQuaternion(q).add(pivot);
      if (off) { arm.y += (10 - 4.9 * off) * off; arm.z += (200 * off * off) / (off + 0.7); }
      if (p.crew === 2 && k.sunk) arm.y -= k.sunk; // FOOT: its rim comes up under the rail of the finer cockpit (foot/exit/looks.js)
      local.compose(arm, q, one);
      if (p.parent >= 0) m[i].multiplyMatrices(m[p.parent], local);
      else m[i].copy(local);
    }
    m[i].toArray(out, i * 16);
  }
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const go = (from, to, step) => (from < to ? Math.min(to, from + step) : Math.max(to, from - step));

const TRUCKS = [[0, 'truck-left'], [1, 'truck-right']];
const OLEO = ['oleo-left', 'oleo-right', 'oleo-nose'];
/**
 * Where the pilot looks: into the turn and up through the top of the canopy when he pulls, over his shoulder now
 * and then, down at the instruments, out to the wingtips. Heads move fast and then rest.
 */
function look(k, g, s, dt) {
  g.t += dt;
  if (g.t > g.next) {
    const r = Math.sin(g.t * 91.7) * 0.5 + 0.5;
    const q = Math.sin(g.t * 37.3 + 1) * 0.5 + 0.5;
    g.next = g.t + 0.7 + 3.2 * q;
    g.yaw = r < 0.4 ? 0 : (r - 0.7) * 2.6;
    g.up = r < 0.18 ? -0.6 : (q - 0.45) * 0.4;
  }
  const turn = clamp(Math.sin(s.bank) * (s.n - 0.6) * 0.55, -1, 1);
  const busy = clamp(Math.abs(turn) * 1.6, 0, 1);
  const yaw = clamp(turn + g.yaw * (1 - busy), -1, 1);
  const up = clamp(g.up * (1 - busy) + Math.max(0, s.n - 1.6) * 0.22 * Math.abs(Math.cos(s.bank * 0.5)), -0.7, 1);
  g.yawRate += (90 * (yaw - k.look) - 17 * g.yawRate) * dt;
  g.upRate += (90 * (up - k.nod) - 17 * g.upRate) * dt;
  k.look += g.yawRate * dt;
  k.nod += g.upRate * dt;
}

/** Actuators with real rates (per second, 1 = full travel) and the state they need between frames. radius: of the main wheels, m; liner: large fans in sight, lids that rise in a row; { truck, stands, aft, side } of its bogies: m between the lowest wheel and a level beam, m from the ground to its middle, m the legs stand behind and beside that. */
export function createRig(radius = 0.42, liner = null) {
  const k = { gear: 1, folded: 1, roll: 0, castor: 0, seat: 0, door: 0, canopy: 0, fan: 0, spun: 0, beat: 0, reverse: 0, dump: 0, 'truck-right': 0, 'truck-left': 0, 'spoil-right': 0, 'spoil-left': 0, wheel: 0, steer: 0, 'oleo-right': 0, 'oleo-left': 0, 'oleo-nose': 0, look: 0, nod: 0, nozzle: 0, slat: 0, flap: 0, flex: 0, 'spoiler-right': 0, 'spoiler-left': 0, 'elevon-right': 0, 'elevon-left': 0, 'split-right': 0, 'split-left': 0, droop: 0, hook: 0, 'flaperon-right': 0, 'flaperon-left': 0, elevator: 0, rudder: 0, prop: 0, blur: 0, 'rudder-right': 0, 'rudder-left': 0, 'aileron-right': 0, 'aileron-left': 0, 'stab-right': 0, 'stab-left': 0 };
  let heat = 0;
  let wheelRate = 0;
  let flexRate = 0;
  const gaze = { t: 0, next: 0, yaw: 0, up: 0, yawRate: 0, upRate: 0 };
  return {
    k,
    /** glow of the hot section 0..1, cools within seconds */
    get heat() { return heat; },
    update(s, dt, ground) {
      const { surf, stick } = s;
      // FLIGHT fills surf; until then the rates of the aircraft show the stick.
      const roll = clamp(surf.aileron || stick.x || s.p * 0.5, -1, 1);
      const pull = clamp(surf.elevator || stick.y || s.qr * 1.4, -1, 1);
      const yaw = clamp(surf.rudder || stick.yaw || s.r * 1.2, -1, 1);
      const brake = surf.brake || stick.brake;
      const fast = dt * 3.6;
      const alpha = clamp((Math.abs(s.alpha) - 0.09) / 0.16, 0, 1);
      const slow = clamp((130 - s.eas) / 50, 0, 1) * surf.gear;
      const dump = Math.max(brake, surf.spoiler ?? 0); // spoilers: the brake lever, or up by themselves at touchdown
      k['aileron-right'] = go(k['aileron-right'], -roll * 0.85 + slow * 0.3, fast);
      k['aileron-left'] = go(k['aileron-left'], roll * 0.85 + slow * 0.3, fast);
      k['stab-right'] = go(k['stab-right'], clamp(-pull * 0.8 - roll * 0.3, -1, 1), fast);
      k['stab-left'] = go(k['stab-left'], clamp(-pull * 0.8 + roll * 0.3, -1, 1), fast);
      k['rudder-right'] = go(k['rudder-right'], clamp(yaw * 0.8 + brake * 0.9, -1, 1), fast);
      k['rudder-left'] = go(k['rudder-left'], clamp(yaw * 0.8 - brake * 0.9, -1, 1), fast);
      k.slat = go(k.slat, Math.max(surf.slat, alpha, slow), dt * 1.4);
      k.flap = go(k.flap, Math.max(surf.flap, alpha * 0.3, slow), dt * 0.35);
      k['flaperon-right'] = clamp(k.flap * 0.7 + k['aileron-right'] * 0.6, -1, 1);
      k['flaperon-left'] = clamp(k.flap * 0.7 + k['aileron-left'] * 0.6, -1, 1);
      // Spoilers help the ailerons on the wing that goes down, and all rise with the brake.
      k['spoiler-right'] = go(k['spoiler-right'], clamp(dump + Math.max(0, roll - 0.15) * 0.5, 0, 1), dt * 1.6);
      k['spoiler-left'] = go(k['spoiler-left'], clamp(dump + Math.max(0, -roll - 0.15) * 0.5, 0, 1), dt * 1.6);
      if (liner) {
        k.dump = go(k.dump, dump, dt / 0.95);
        // A bogie hangs with one end low; that end meets the ground first and the beam tips level before the leg takes any weight.
        if (liner.truck) for (const [i, side] of TRUCKS) {
          const gap = s.agl - liner.stands + s.wheels[i].travel - liner.aft * Math.sin(s.pitch) - (i ? 1 : -1) * liner.side * Math.sin(s.bank);
          k[side] = go(k[side], clamp(gap / liner.truck, 0, 1), dt * 4);
        }
        k['spoil-right'] = go(k['spoil-right'], Math.max(0, roll - 0.15) * 0.5, dt * 1.6);
        k['spoil-left'] = go(k['spoil-left'], Math.max(0, -roll - 0.15) * 0.5, dt * 1.6);
      }
      // The wing is drawn as it stands in level flight: it sags on the wheels and springs with every pull and gust.
      const lift = ground ? Math.min(1, (s.eas / 75) ** 2) * (1 - 0.75 * k.dump) : clamp(s.n + 2 * (s.ride?.load ?? 0), -1, 3.5); // in rough air the tips work: twice what is felt in the middle
      flexRate += (24 * (lift - 1 - k.flex) - 2.6 * flexRate) * dt;
      k.flex += flexRate * dt;
      // Without a tail the trailing edge does both jobs; without fins the split tips brake one wing.
      k['elevon-right'] = go(k['elevon-right'], clamp(-pull * 0.7 - roll * 0.6, -1, 1), fast);
      k['elevon-left'] = go(k['elevon-left'], clamp(-pull * 0.7 + roll * 0.6, -1, 1), fast);
      k['split-right'] = go(k['split-right'], clamp(brake + Math.max(0, yaw) * 0.6, 0, 1), dt * 2.5);
      k['split-left'] = go(k['split-left'], clamp(brake + Math.max(0, -yaw) * 0.6, 0, 1), dt * 2.5);
      k.elevator = go(k.elevator, -pull * 0.7, fast);
      k.rudder = go(k.rudder, yaw * 0.8, fast);
      k.prop = (k.prop + dt * (6 + 80 * s.spool)) % (2 * Math.PI);
      k.blur = s.spool > 0.06 ? 1 : 0;
      const g = surf.gear; // 0 up .. 1 down, slowed by the flight model
      k.door = smooth(0, 0.24, g);
      k.gear = 1 - smooth(0.18, 1, g);
      k.folded = g > 0.004 ? 0 : 1;
      k.droop = go(k.droop, g > 0.05 ? 1 : 0, dt / 6);
      k.hook = s.deck?.hook ?? 0;
      k.steer = clamp((s.wheels[2].steer || ground?.noseSteerRad || 0) / 0.6, -1, 1);
      s.wheels.forEach((w, i) => { k[OLEO[i]] = clamp(w.travel, -0.5, 0.4); });
      look(k, gaze, s, dt);
      const rim = Math.max(s.wheels[0].spin, s.wheels[1].spin); // m/s, from the wheels that carry it; the old runway model has none
      wheelRate = rim > 0.02 ? rim / radius : s.grounded ? s.tas / radius : wheelRate * Math.exp(-dt * 0.6);
      k.wheel = (k.wheel - wheelRate * dt) % (2 * Math.PI);
      k.roll = k.wheel; // wheels that never fold away
      k.castor = k.steer;
      k.fan = (k.fan + dt * 3) % (2 * Math.PI); // in the wind; from idle on the eye sees a disc
      k.spun = liner || s.spool > 0.05 ? 1 : 0; // the fan of an airliner idles at a fifth of its speed: still a disc, in which one sees the blades
      k.whine = liner ? smooth(0, 0.45, s.spool) : 1;
      k.beat = (k.beat + dt * 7 * Math.sin(31 * s.spool)) % (2 * Math.PI); // blades too fast for the eye seem to creep, now with the turn, now against it, as the shaft gains or loses speed
      if (!liner) k.reverse = surf.reverse;
      else if (surf.reverse < k.reverse || k.dump > 0.6) k.reverse = go(k.reverse, surf.reverse, dt / 1.7); // the lids first, then the sleeves
      k.nozzle = go(k.nozzle, Math.max(0.55 * (1 - smooth(0.15, 0.6, s.spool)), s.reheat), dt / 0.7);
      const hot = Math.max(0.5 * s.spool, s.reheat); // dry, the turbine glows dull red deep in the duct
      heat += (hot - heat) * (1 - Math.exp(-dt / (hot > heat ? 0.35 : 1.3)));
      return k;
    },
  };
}
