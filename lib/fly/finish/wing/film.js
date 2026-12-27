/** What a film and a rewind need of him: a minute and a half of his poses, on the clock of the flight. */
const ROW = 27;
const ROWS = 5400;
export class WingFilm {
  constructor() { this.d = new Float64Array(ROW * ROWS); this.n = 0; }
  clear() { this.n = 0; }
  get last() { return this.n ? this.d[((this.n - 1) % ROWS) * ROW] : -Infinity; }
  keep(t, m) {
    while (this.n && this.last >= t) this.n--; // the flight goes on from an earlier moment
    if (t - this.last < 1 / 61) return;
    const { pos: p, q, vel: v, pathRate: r, surf: f } = m;
    this.d.set([t, p.x, p.y, p.z, q.x, q.y, q.z, q.w, v.x, v.y, v.z, r.x, r.y, r.z, m.p, m.qr, m.r, m.alpha, m.n, m.spool, m.reheat, f.aileron, f.elevator, f.rudder, f.brake, m.nz ?? m.n, m.bank], (this.n % ROWS) * ROW);
    this.n++;
  }
  /** The moment t into m. False: he was not there. */
  read(t, m) {
    const { d, n } = this;
    let a = Math.max(0, n - ROWS);
    let b = n - 1;
    if (b <= a || t < d[(a % ROWS) * ROW] || t > this.last + 0.1) return false;
    while (b - a > 1) { const c = (a + b) >> 1; if (d[(c % ROWS) * ROW] <= t) a = c; else b = c; }
    const i = (a % ROWS) * ROW;
    const j = (b % ROWS) * ROW;
    const gap = d[j] - d[i];
    if (gap > 0.6) return false;
    const u = Math.min(1, Math.max(0, (t - d[i]) / (gap || 1)));
    const at = (k) => d[i + k] + (d[j + k] - d[i + k]) * u;
    m.pos.set(at(1), at(2), at(3));
    const turn = d[i + 4] * d[j + 4] + d[i + 5] * d[j + 5] + d[i + 6] * d[j + 6] + d[i + 7] * d[j + 7] < 0 ? -1 : 1;
    const q = (k) => d[i + k] * (1 - u) + turn * d[j + k] * u;
    m.q.set(q(4), q(5), q(6), q(7)).normalize();
    m.vel.set(at(8), at(9), at(10));
    m.pathRate.set(at(11), at(12), at(13));
    m.p = at(14); m.qr = at(15); m.r = at(16); m.alpha = at(17); m.n = at(18); m.spool = at(19); m.reheat = at(20);
    m.surf.aileron = at(21); m.surf.elevator = at(22); m.surf.rudder = at(23); m.surf.brake = at(24); m.bank = at(26);
    return true;
  }
}
