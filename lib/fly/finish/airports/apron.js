import { Group, Matrix4 } from 'three';
import { pose } from './bridge.js';
import { spell } from './letters.js';
import { NearThings } from './near.js';

/**
 * The part of an airport one stands in: which vehicles, people and bridges are drawn from the detailed kit (near.js) and
 * where they are. life.js says who works where; what is taken over here is left out of its one far mesh.
 */
const NEAR = 130, OUT = 155, BRIDGES = 1500; // m: taken over, given back; bridges in their plain form
const TINTS = [0xd6d7d3, 0xe2a41c, 0xd6d7d3, 0xc9cdd0], CURTAINS = [0x8a9096, 0x4a6a86, 0x9a3b2c, 0x5c6b52, 0xb0b4b2];
/** What a vehicle of life.js looks like here: model, and what is set on it. */
const AS = {
  tug: ['tractor', { tint: 0xe2a41c }], 'tug-white': ['tractor', { tint: 0xd6d7d3 }], cart: ['cart', {}], 'cart-red': ['cart-shut', { tint: 0x9a3b2c }], 'belt-loader': ['belt-loader', {}], pushback: ['pushback', {}], 'pushback-heavy': ['pushback-heavy', {}], gpu: ['gpu', {}],
  catering: ['catering', { lift: 0 }], 'catering-up': ['catering', { lift: 2.4 }], 'catering-up-wide': ['catering', { lift: 3.6 }], 'gear-regional': ['gear-regional', {}], 'gear-narrow': ['gear-narrow', {}], 'gear-wide': ['gear-wide', {}], crew: ['crew', {}], loader: ['loader', {}], marshal: ['marshal', {}], pair: ['talker', {}],
};
const m4 = () => new Matrix4(), hinge = ([x, y, z], angle) => m4().makeTranslation(x, y, z).multiply(m4().makeRotationX(angle)).multiply(m4().makeTranslation(-x, -y, -z));

export class Apron {
  constructor(d, kit, texture, uniforms) {
    this.d = d; this.near = new NearThings(kit, texture, uniforms); this.group = new Group(); this.group.add(this.near.solid, this.near.glass);
    this.spots = Array.from({ length: d.life.still.length / 8 }, (_, i) => ({ i, kind: d.life.names[d.life.kinds[i]], x: d.life.still[i * 8], y: d.life.still[i * 8 + 1], z: d.life.still[i * 8 + 2], heading: d.life.still[i * 8 + 3], seed: d.life.still[i * 8 + 7], rise: d.life.rise[i], stand: d.life.of[i] })).filter((s) => AS[s.kind] && this.near.has(AS[s.kind][0]));
    this.bridges = d.bridges.map((b) => ({ b, k: 1, thing: null }));
    this.looked = -1; this.taken = new Set(); this.changed = false;
  }
  dress(s) {
    const [model, more] = AS[s.kind], t = this.near.add(model, { seed: s.seed, lamps: 0 }); if (!t) return null;
    t.tint = more.tint ?? (model === 'cart' ? CURTAINS[Math.floor(s.seed * CURTAINS.length)] : TINTS[Math.floor(s.seed * 97) % TINTS.length]); t.at(s.x, s.y, s.z, s.heading);
    if (model === 'belt-loader') { t.part(1, hinge(t.model.parts.boom[1], Math.asin(Math.min(0.45, Math.max(0, (s.rise - 1.12) / 6.4))))); t.lamps = 1; }
    if (model === 'catering') { const up = Math.max(0, (s.rise || more.lift + 0.95) - 0.95); t.part(1, m4().makeTranslation(0, more.lift ? up : 0, 0)); t.part(2, m4().makeTranslation(0, 0.72, 0).multiply(m4().makeScale(1, Math.max(0.12, more.lift ? up : 0.12), 1))); }
    return t;
  }
  /** From now on somebody else (cast.js) says when and where the things of this stand are drawn. Its spots; give() ends that. */
  take(stand) {
    const { of } = this.d.life; for (let i = 0; i < of.length; i++) if (of[i] === stand) this.taken.add(i);
    const mine = this.spots.filter((s) => s.stand === stand); for (const s of mine) { if (s.thing) this.near.remove(s.thing); s.thing = null; s.held = true; }
    this.changed = true; return mine;
  }
  give(stand) { const { of } = this.d.life; for (let i = 0; i < of.length; i++) if (of[i] === stand) this.taken.delete(i); for (const s of this.spots) if (s.stand === stand) s.held = false; this.changed = true; }
  /** x, y, z: the eye in field metres; now: s. True when the far mesh has to choose anew. */
  update(x, y, z, now) {
    if (now - this.looked > 0.25) {
      this.looked = now; let work = 3;
      const high = y - this.d.runways[0].ya;
      for (const s of this.spots) {
        if (s.held) continue;
        const d = Math.hypot(s.x - x, s.z - z, high * 0.6);
        if (!s.thing && d < NEAR && work > 0) { s.thing = this.dress(s); if (s.thing) { this.taken.add(s.i); this.changed = true; work--; } }
        else if (s.thing && d > OUT) { this.near.remove(s.thing); s.thing = null; this.taken.delete(s.i); this.changed = true; }
      }
      for (const q of this.bridges) {
        const d = Math.hypot(q.b.x - x, q.b.z - z), want = d < (q.fine ? OUT : NEAR) ? 'bridge-glass' : d < BRIDGES ? 'bridge-far' : null;
        if (want === (q.thing?.name ?? null) || work <= 0) continue;
        work--; if (q.thing) this.near.remove(q.thing); q.fine = want === 'bridge-glass'; q.thing = want && this.near.add(want, { seed: (q.b.x * 0.37) % 1, letters: spell(q.b.text), lamps: 0, tint: 0xd8d9d6 }); if (q.thing) pose(q.thing, q.b, q.k);
      }
    }
    this.near.flush();
    const c = this.changed; this.changed = false; return c;
  }
  dispose() { this.near.dispose(); this.group.removeFromParent(); }
}
