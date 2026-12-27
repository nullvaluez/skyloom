import { HEARTS } from '../game/catalog.js';
import { placeAt } from '../screens/place.js';
import { finder, verdict, worth } from './judge.js';

const EARTH = 6378137, RAD = Math.PI / 180;
const HEART_M = 850, KT = 130; // so near a landmark, and at least so fast
const LOW_M = 62, LOW_KT = 300, LOW_S = 5; // a wild low pass, held for so long
const REST_S = 420; // between two of them, wherever
const ROUND = [0, 24, -24, 48, -48, 78, -78], OFF = [170, 240, 330, 440]; // degrees off the line landmark, aircraft; metres from the aircraft

const all = Object.values(HEARTS).flat().map((h) => ({ ...h, x: EARTH * h.lon * RAD, z: -EARTH * Math.log(Math.tan(Math.PI / 4 + (h.lat * RAD) / 2)) }));
const note = () => ({ t: 0, x: 0, y: 0, z: 0, q: [0, 0, 0, 1], vel: [0, 0, 0], p: 0, qr: 0, n: 1, reheat: 0, kt: 0, bank: 0, agl: 0 });
function write(m, st) {
  Object.assign(m, { t: st.t, x: st.pos.x, y: st.pos.y, z: st.pos.z, p: st.p, qr: st.qr, n: st.n, reheat: st.reheat, kt: st.tas * 1.943844, bank: st.bank / RAD, agl: st.agl });
  m.q[0] = st.q.x; m.q[1] = st.q.y; m.q[2] = st.q.z; m.q[3] = st.q.w; m.vel[0] = st.vel.x; m.vel[1] = st.vel.y; m.vel[2] = st.vel.z;
}

/**
 * Everywhere else in the world there may be one with a camera: whoever flies close by a landmark, or wild and low, is
 * caught once in a while and told only afterwards. He stood where the landmark is behind the aircraft, on the ground or
 * on a roof, with nothing in between.
 */
export function createStray(runtime) {
  const best = note(), low = note(), seen = new Set();
  let near = null, least = Infinity, away = 0, lowFor = 0, rest = 60, look = 0;
  const ground = (x, z) => runtime.engine?.getGroundAt(x / EARTH / RAD, (2 * Math.atan(Math.exp(-z / EARTH)) - Math.PI / 2) / RAD)?.elev;
  const roof = (x, z, r, k) => { let top = ground(x, z) ?? NaN; for (const c of runtime.satBuildings?.queryColumns?.(x, z, r * k, Infinity, true, -Infinity) ?? []) if (c.topY > top) top = c.topY; return top; };

  /** Where he stood: the best of some thirty spots round that moment. */
  function spot(m, heart, craft, sun, k) {
    let won = null;
    const h = heart ? Math.atan2(m.x - heart.x, m.z - heart.z) : 0;
    for (const off of OFF) for (const a of heart ? ROUND : [90, -90, 65, -65, 115, -115]) {
      const way = heart ? h + a * RAD : Math.atan2(m.vel[0], m.vel[2]) + a * RAD, x = m.x + Math.sin(way) * off * k, z = m.z + Math.cos(way) * off * k, foot = roof(x, z, 6, k);
      if (!Number.isFinite(foot)) continue;
      const eye = { x, y: foot + 1.7, z }, rel = [(m.x - x) / k, m.y - eye.y, (m.z - z) / k];
      if (Math.abs(rel[1]) > 1.1 * off) continue; // no picture of a belly straight overhead
      let free = true;
      for (let i = 1; i < 10 && free; i++) { const u = i / 10; if (roof(x + (m.x - x) * u, z + (m.z - z) * u, 3, k) > eye.y + rel[1] * u - 1) free = false; }
      if (!free) continue;
      const f = finder({ ...m, rel, vapour: Math.min(1, Math.max(0, (m.n - 4) / 3)) }, craft, sun), score = worth(f) * (heart ? 1 - Math.abs(a) / 260 : 1);
      if (!won || score > won.score) won = { score, eye, f: { ...f } };
    }
    return won;
  }

  return {
    /** One frame of a free flight away from the known hills. Returns a pass, ready for the darkroom, or null. */
    step(dt, st, k, craft, sun) {
      rest -= dt; look -= dt;
      const fast = st.tas * 1.943844;
      if (st.agl < LOW_M && fast > LOW_KT) { lowFor += dt; if (lowFor < dt * 1.5 || st.agl < low.agl) write(low, st); } else if (lowFor > 0) {
        const held = lowFor; lowFor = 0;
        if (held > LOW_S && rest <= 0 && !near) return this.caught(low, null, craft, sun, k);
      }
      if (look <= 0 && !near) {
        look = 0.5;
        if (rest <= 0 && st.agl < 700) for (const h of all) if (!seen.has(h.name) && Math.hypot(st.pos.x - h.x, st.pos.z - h.z) / k < 2600) near = h;
        least = Infinity; away = 0;
      }
      if (!near) return null;
      const d = Math.hypot((st.pos.x - near.x) / k, st.pos.y - near.at, (st.pos.z - near.z) / k);
      if (d < least) { least = d; away = 0; if (d < HEART_M && fast > KT) write(best, st); } else away += dt;
      if (d > 3200 || away > 1.2) {
        const heart = near; near = null;
        if (least < HEART_M && best.kt > KT && Math.abs(st.t - best.t) < 6) return this.caught(best, heart, craft, sun, k);
      }
      return null;
    },
    caught(m, heart, craft, sun, k) {
      const won = spot(m, heart, craft, sun, k), says = won && verdict(won.f, true);
      if (!says || says.rank < 2) return null; // whoever has nothing good to show says nothing
      rest = REST_S;
      if (heart) seen.add(heart.name);
      const lat = (2 * Math.atan(Math.exp(-m.z / EARTH)) - Math.PI / 2) / RAD, lon = m.x / EARTH / RAD, at = placeAt(lat, lon);
      return { ...says, ...won, t: m.t, kt: m.kt, bank: m.bank, agl: m.agl, stand: { id: 'stray', name: heart?.name ?? at.name, lat }, place: { id: heart ? `by-${heart.name}` : `low-${at.key}`, name: heart ? at.name : 'on the deck', grit: heart ? 0.35 : 1 } };
    },
    now() { rest = 0; },
  };
}
