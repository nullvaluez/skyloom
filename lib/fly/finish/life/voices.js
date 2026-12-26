import { KINDS } from './kinds.js';
import { MODE } from './modes.js';
import { BURNS, h1 } from './table.js';

/**
 * What lives there is heard: a flight of geese that talks on its way, the grunting of a thousand gnus and their hooves, an elephant
 * that does not like jets, the burner of a balloon one passes. Said through the land's own door (flight/audio/places.js: `say`), so
 * it lies behind the engine and the canopy, comes late by the distance and dull from afar. Asked five times a second, near things only.
 * A march of thousands is a murmur, not a wall: its nearest bunches speak for all, a few clips at a time, and all are silent when the land is.
 */
const BUNCHES = 3, CLIPS = 6, AGAIN = 20; // bunches of a herd that speak; clips of animals at once; s before a file that failed is asked for again
const FILE = '../../life/voices'; // beside the sounds of the flight
const HERDS = { wildebeest: 'gnus', zebra: 'gnus', buffalo: 'gnus', bison: 'gnus', migration: 'gnus', zebramarch: 'gnus' };

const CRAFT = { helicopter: 'rotor', lightplane: 'prop' };

/** Where balloon q of a group hangs now, metres from the group's place along x and z, and over the ground: as table.js reckons it. */
export function balloonAt(g, dice, t) {
  const [p0, p1] = g.p ?? g.row.p, wide = g.wide ?? g.row.wide, r = p0 * (0.5 + 0.7 * h1(dice + 1)), w = (g.v * (0.7 + 0.6 * h1(dice + 2))) / r, a = w * t + 6.2831853 * h1(dice + 3), low = 7 + 34 * h1(dice + 5), top = low + p1 * h1(dice + 6) ** 1.7 + 25;
  const qx = h1(dice + 4), qy = h1(dice + 4 + 17.31), far = wide * Math.sqrt(qx), fx = Math.sin(g.yaw), fz = -Math.cos(g.yaw), c = r * Math.cos(a), s = 40 * Math.sin(a * 2 + dice);
  return [far * Math.cos(6.2831853 * qy) + fx * c - fz * s, far * Math.sin(6.2831853 * qy) + fz * c + fx * s, low + (top - low) * (0.5 + 0.5 * Math.sin(a))];
}

export class LifeVoices {
  constructor() { this.last = new Map(); this.at = -1; this.state = 0; this.count = 0; this.again = -1e9; this.ends = []; }
  _fetch(audio, t) {
    this.state = 1; this.again = t + AGAIN;
    Promise.all([audio.fetchSound(`${FILE}.json`), audio.fetchSound(`${FILE}.ogg`)]).then(([{ cues }, strip]) => { audio.places.learn(cues, strip); this.cues = cues; this.state = 2; }, () => { this.state = 0; });
  }
  /** director's groups, c: its context (x, z, y, k, t, heading), audio: runtime.audio. */
  update(director, c, audio) {
    const { t } = c; if (t - this.at < 0.2 && t >= this.at) return; this.at = t; if (!audio?.places?.table || c.curtain || !(audio.places.quiet > 0)) return; // rewind, pause
    const near = []; for (const g of director.groups) {
      if (!g || g.death < 1e8) continue; const what = g.row.mode === MODE.balloon ? 'burner' : g.row.mode === MODE.wedge ? 'geese' : g.row.kind === 'elephant' ? 'trumpet' : CRAFT[g.row.kind] ?? HERDS[g.row.kind]; if (!what) continue;
      const [x, z] = director.place(g, t), d = Math.hypot(x - c.x, z - c.z) / c.k; if (d < (what === 'burner' ? 2200 : what === 'geese' ? 520 : what === 'rotor' ? 1300 : 760)) near.push([g, what, x, z, d]);
    }
    if (!near.length) return; if (!this.state && t > this.again) this._fetch(audio, t); if (this.state !== 2) return;
    this.ends = this.ends.filter((s) => s > t); const herds = new Set(near.filter(([, what]) => what === 'gnus').sort((a, b) => a[4] - b[4]).slice(0, BUNCHES).map(([g]) => g));
    const say = (key, every, name, x, y, z, level, rate = 1) => { const beast = name !== 'burner' && name !== 'rotor' && name !== 'prop'; if (t - (this.last.get(key) ?? -1e9) < every || (beast && this.ends.length >= CLIPS)) return; const dx = (x - c.x) / c.k, dz = (z - c.z) / c.k, flat = Math.hypot(dx, dz), far = Math.hypot(flat, y - c.y); this.last.set(key, t); if (beast) this.ends.push(t + far / 340 + (this.cues[name]?.sec ?? 4) / rate); audio.say(name, { far, pan: (Math.sin(Math.atan2(dx, -dz) - c.heading) * flat) / Math.max(1, far), level: level * audio.places.quiet, rate }); this.count++; };
    for (const [g, what, x, z, d] of near) {
      const ground = g.level ?? 0;
      if (what === 'burner') { const s = director.table.seats.image.data; for (let q = 0; q < g.n; q++) { const [bx, bz, up] = balloonAt(g, s[(g.first + q) * 4 + 2], t), px = x + bx * c.k, pz = z + bz * c.k; if (Math.hypot(px - c.x, pz - c.z) / c.k < BURNS) say(`${g.i}:${g.seed}:${q}`, 11, 'burner', px, ground + up + 16, pz, 1.7, 0.86 + 0.24 * h1(q + g.seed)); } }
      else if (what === 'geese') say(`${g.i}:${g.seed}`, 3.1, `geese-${1 + (g.i + this.count) % 3}`, x, g.base, z, 0.55 + 0.02 * g.n, 0.92 + 0.16 * h1(g.i + this.count));
      else if (what === 'rotor' || what === 'prop') say(`${g.i}:${g.seed}`, 3.1, what, x, g.base, z, what === 'rotor' ? 1.25 : 0.32, 1);
      else if (what === 'trumpet') { if (d < 460 && c.agl < 420) say(`${g.i}:${g.seed}`, 19, 'trumpet', x, ground, z, 1.1, 0.9 + 0.2 * h1(g.i + this.count)); }
      else if (herds.has(g)) { say(`${g.i}:${g.seed}`, 2.4 + 1.2 * h1(g.i), `gnus-${1 + (g.i + this.count) % 3}`, x, ground, z, 0.6, 0.92 + 0.16 * h1(this.count)); say(`h${g.i}:${g.seed}`, 3.4, g.haste > 0.25 ? 'hooves-run' : 'hooves-walk', x, ground, z, g.haste > 0.25 ? 0.6 : 0.4); }
    }
    if (this.last.size > 400) this.last.clear();
  }
}
export const HEARD = Object.keys(HERDS).filter((k) => KINDS[k]); // for the check
