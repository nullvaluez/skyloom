/**
 * What else a place does at twelve: the churches of Europe and Latin America ring the year in for minutes, a temple in Japan strikes
 * the hundred and eight that began before it, Korea's great bell strikes thirty-three times after it, and in every harbour the
 * ships lean on their horns. Said through the voices of the land (flight/audio/places.js), so near the ground only. Pure but for `say`.
 */
const TOWERS = [[2.3, 1, -0.5, 340], [1.9, 0.84, 0.35, 520], [2.7, 0.67, 0.1, 760]]; // s between strokes, pitch, side, m

export class Midnight {
  constructor(random = Math.random) { this.r = random; this.last = null; this.next = {}; }
  /** Is it time for `name` again? */
  due(name, since, gap) { if (since < (this.next[name] ?? -Infinity)) return false; this.next[name] = since + gap; return true; }
  /** since: s after midnight here; here: place-ear.js; near: 0..1, how much of the land one hears; say: that of Places. */
  update(since, here, near, say) {
    const { r } = this; if (this.last === null || Math.abs(since - this.last) > 3) this.next = {};
    this.last = since;
    if (!here?.facts || near < 0.02) return;
    const { facts: f, town, salt, shore, waterSide } = here;
    if (f.dusk && town > 0.02) {
      const from = f.honks < 1 ? -1500 : 0; // Japan strikes toward midnight, Korea from it on
      if (since > from && since < (from ? 30 : 270) && this.due('temple', since, from ? 14 : 8)) say(f.dusk, { far: 420, pan: -0.3, level: 1.1 * near });
    }
    if (f.bell && town > 0.03 && since > 0 && since < 480) TOWERS.forEach(([gap, rate, pan, far], i) => { if (since > i * 2.2 && this.due(`tower${i}`, since, gap * (0.97 + 0.06 * r()))) say(f.bell, { far, pan, rate, level: 0.8 * near * Math.min(1, (480 - since) / 60) }); });
    const ships = salt * shore; if (ships > 0.04 && since > 0 && since < 170 && this.due('ship', since, (1.4 + 4 * r()) / Math.min(1, 0.4 + ships))) say('ship', { far: 300 + 1100 * r(), pan: Math.max(-1, Math.min(1, waterSide + 1.2 * r() - 0.6)), rate: 0.66 + 0.6 * r(), level: 1.2 * near });
  }
}
