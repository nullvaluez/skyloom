/** The game in it: how long one stays with it. The height at which one was last within half a kilometre of it, one best, one medal; and whether one was there when it came home. */
const KEY = 'fly-rocket', NEAR_M = 500, HOME_M = 600, FT = 3.28084, MEDALS = [['gold', 25000], ['silver', 18000], ['bronze', 10000]];
export const medalFor = (ft) => MEDALS.find(([, h]) => ft >= h)?.[0] ?? null;
const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return { best: +v?.best || 0, home: !!v?.home }; } catch { return { best: 0, home: false }; } };
const words = (ft) => (Math.round(ft / 100) * 100).toLocaleString('en-US');
export class Chase {
  constructor(say) { this.say = say; this.saved = read(); this.again(); }
  again() { this.high = 0; this.told = this.landed = false; this.was = null; }
  /** t: of the launch; d: m to it; y: m over the pad, of the pilot; home: m from the first stage as it stands. */
  update(t, d, y, home) {
    if (t < 0) { if (this.high || this.landed || this.told) this.again(); return; }
    if (t > 6 && t < 104 && d < NEAR_M) this.high = Math.max(this.high, y * FT);
    if (!this.told && this.high > 1500 && t > 12 && (d > 1600 || t > 104)) { // it has gone for good
      this.told = true; const best = this.high > this.saved.best, medal = medalFor(this.high); if (best) { this.saved.best = Math.round(this.high); this.keep(); }
      this.say(`You stayed with it to ${words(this.high)} ft${medal ? `: ${medal}` : ''}${best ? '' : `. Your best is ${words(this.saved.best)}`}`);
    }
    if (!this.landed && t > 237 && t < 246 && home < HOME_M) { this.landed = true; if (!this.saved.home) { this.saved.home = true; this.keep(); } this.say(medalFor(this.high) ? 'Up with it, and there when it came home' : 'You were there when it came home'); }
  }
  keep() { try { localStorage.setItem(KEY, JSON.stringify(this.saved)); } catch { /* a full store costs a record, not the game */ } }
}
