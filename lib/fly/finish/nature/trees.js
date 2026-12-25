import { fetchAgain } from '../fetch-again.js';
import { BufferAttribute, BufferGeometry } from 'three';
import { BIRCH, EMERGENT, FIR, FORMS, MAPLE, OAK, PALM, PINE, RAIN, SPRUCE, STAND_BARE, STAND_BROAD, STAND_CONIFER, STAND_MIXED, STAND_TROPIC, BEECH, BIRCH_BARE, BEECH_BARE, OAK_BARE, TREE_FORMS } from './species.js';

/**
 * The tree models (art/finish/nature/trees.py): one file, three levels a form.
 * Attributes: aPos (x and z in crown radii, y in heights, all / 1.3; w sway),
 * aUv, aOpen (the open side as a direction, and the mean share of light that
 * comes through), aKind (leaf or wood, tone, phase).
 */
export const LEVELS = 3, UNIT = 1.3, REACH = 1.22;
const DIR = '/finish/nature/trees/';

export async function loadTrees() {
  const [facts, bin] = await Promise.all([fetchAgain(`${DIR}trees.json`, 'json'), fetchAgain(`${DIR}trees.bin`, 'arrayBuffer')]);
  return new Trees(facts, bin);
}

const STANDS = {
  [STAND_BROAD]: [OAK, MAPLE, BEECH, OAK, MAPLE, BIRCH, OAK, BEECH, MAPLE], [STAND_CONIFER]: [SPRUCE, SPRUCE, FIR, PINE, SPRUCE, SPRUCE, FIR, SPRUCE],
  [STAND_TROPIC]: [RAIN, RAIN, EMERGENT, RAIN, RAIN, PALM, RAIN, RAIN], [STAND_BARE]: [OAK_BARE, BEECH_BARE, OAK_BARE, BIRCH_BARE, BEECH_BARE], [STAND_MIXED]: [SPRUCE, OAK, FIR, BEECH, SPRUCE, BIRCH, PINE],
};

export class Trees {
  constructor({ forms }, bin) { this.rows = FORMS.slice(0, TREE_FORMS).map((f) => forms[f.model ?? f.name].levels); this.bin = bin; this.made = new Map(); }

  arrays(form, level) {
    const [n, m, p, uv, open, kind, idx] = this.rows[form][level], b = this.bin;
    return { pos: new Int16Array(b, p, n * 4), uv: new Uint16Array(b, uv, n * 2), open: new Uint8Array(b, open, n * 4), kind: new Uint8Array(b, kind, n * 4), index: new Uint16Array(b, idx, m) };
  }

  geometry(form, level) {
    const key = form * LEVELS + level;
    if (!this.made.has(key)) this.made.set(key, toGeometry(form < TREE_FORMS ? this.arrays(form, level) : this.stand(form)));
    return this.made.get(key);
  }

  /** Crowns standing together, from the middle level of each, darker toward the ground between them. Few enough, and of heights so unlike, that three kilometres away one still counts their tops. */
  stand(form) {
    let seed = 911 + form;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const S = FORMS[form], mix = STANDS[form], parts = [], count = form === STAND_CONIFER || form === STAND_MIXED ? 10 : 9;
    for (let i = 0; i < count; i++) {
      const f = mix[i % mix.length], T = FORMS[f], q = Math.sqrt((i + 0.4) / count) * 0.9, a = i * 2.39996 + rand() * 0.8, k = 0.55 + rand() * 0.62;
      parts.push({ a: this.arrays(f, 1), x: Math.cos(a) * q * (S.r - T.r * 0.5), z: Math.sin(a) * q * (S.r - T.r * 0.5), r: T.r * (0.45 + 0.6 * k) * (form === STAND_CONIFER ? 1.25 : 1.12), h: Math.min(S.h, T.h * k), yaw: rand() * 6.283 });
    }
    const n = parts.reduce((s, p) => s + p.a.pos.length / 4, 0), m = parts.reduce((s, p) => s + p.a.index.length, 0);
    const out = { pos: new Int16Array(n * 4), uv: new Uint16Array(n * 2), open: new Uint8Array(n * 4), kind: new Uint8Array(n * 4), index: new Uint16Array(m) };
    let v = 0, t = 0;
    for (const { a, x, z, r, h, yaw } of parts) {
      const c = Math.cos(yaw), s = Math.sin(yaw), k = a.pos.length / 4;
      for (let i = 0; i < k; i++) {
        const px = a.pos[i * 4] * r, py = a.pos[i * 4 + 1] * h, pz = a.pos[i * 4 + 2] * r, o = (v + i) * 4;
        out.pos[o] = Math.max(-32767, Math.min(32767, ((px * c + pz * s) + x * 32767 / UNIT) / S.r)); out.pos[o + 1] = py / S.h; out.pos[o + 2] = Math.max(-32767, Math.min(32767, ((-px * s + pz * c) + z * 32767 / UNIT) / S.r));
        const dx = a.open[i * 4] / 127.5 - 1, dy = a.open[i * 4 + 1] / 127.5 - 1, dz = a.open[i * 4 + 2] / 127.5 - 1, up = Math.min(1, Math.max(0, py * UNIT / 32767 / S.h)), l = Math.hypot(dx, dy + 0.35, dz) || 1;
        out.open[o] = ((dx * c + dz * s) / l + 1) * 127.5; out.open[o + 1] = ((dy + 0.35) / l + 1) * 127.5; out.open[o + 2] = ((-dx * s + dz * c) / l + 1) * 127.5; out.open[o + 3] = a.open[i * 4 + 3] * (0.35 + 0.65 * Math.min(1, up / 0.62));
      }
      out.uv.set(a.uv, v * 2); out.kind.set(a.kind, v * 4);
      for (let i = 0; i < a.index.length; i++) out.index[t + i] = a.index[i] + v;
      v += k; t += a.index.length;
    }
    return out;
  }
  dispose() { for (const g of this.made.values()) g.dispose(); this.made.clear(); }
}

function toGeometry({ pos, uv, open, kind, index }) {
  const g = new BufferGeometry();
  g.setAttribute('aPos', new BufferAttribute(pos, 4, true)); g.setAttribute('aUv', new BufferAttribute(uv, 2, true)); g.setAttribute('aOpen', new BufferAttribute(open, 4, true)); g.setAttribute('aKind', new BufferAttribute(kind, 4, true));
  g.setIndex(new BufferAttribute(index, 1));
  return g;
}
