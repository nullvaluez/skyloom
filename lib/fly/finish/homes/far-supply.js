import { FINISH_XMAS_ON, US_LANDMARKS_ON } from '../../finish-line.js';

/**
 * No block without houses. Which z14 tiles round the player have simple houses by the map alone, and when: all within the reach of
 * far-homes.js, those in the picture first and of them the nearest, asked of a worker of its own (far.worker.js) that waits for
 * nothing but the map. They stand at every distance until the true ones take over, tile by tile. With them come the towers of
 * the villages (towers/), which stay.
 */
const WORLD = 2 * Math.PI * 6378137, N = 2 ** 14, SPAN = WORLD / N, WIDE = 0.95; // half of what one sees and a little beside it, radians
/** Map metres within which the curtain waits for a field of ruins as well, and seconds at most. */
const STONES_M = 3000, STONES_S = 12;
/** Workers; questions a worker has in hand; seconds after which one is taken for hung; seconds before a tile that failed is asked for again, more each time. */
const HANDS = 2, IN_HAND = 4, HANGS_S = 30, AGAIN_S = [1, 3, 8, 20];

export class FarSupply {
  /** far: far-homes.js, towers: towers/store.js, which are told. make: a new worker. */
  constructor(far, towers, make = () => new Worker(new URL('./far.worker.js', import.meta.url), { type: 'module' })) {
    Object.assign(this, { far, towers, make, tiles: new Map(), at: null, stats: { asked: 0, told: 0, failed: 0, lost: 0, bare: 0, error: null } }); // bare: fields of ruins without their stones
    this.hands = Array.from({ length: HANDS }, () => this._hand());
  }
  _hand() {
    const h = { worker: this.make(), jobs: new Set(), since: 0 };
    h.worker.onmessage = ({ data }) => { if (data.ruins !== undefined) { this._stones(data); return; } h.jobs.delete(data.id); h.since = this.now ?? 0; this._told(data); }; h.worker.onerror = () => this._lost(h);
    return h;
  }
  _lost(h) {
    const i = this.hands.indexOf(h); if (i < 0) return; h.worker.terminate(); this.stats.lost++; this.hands[i] = this._hand();
    for (const id of h.jobs) this._told({ id, error: 'lost' });
  }
  _told({ id, error, ...made }) {
    const t = this.tiles.get(id); if (!t || t.state !== 'asked') return; t.at = this.now ?? 0;
    if (error) { t.state = 'error'; t.tries++; this.stats.failed++; this.stats.error = error; return; }
    t.state = 'told'; t.n = made.n; t.stones = !!made.stones; this.stats.told++; this.far.setTile(t.tx, t.ty, made); this.towers?.setTile(t.tx, t.ty, made.towers, t.base);
  }

  /** The ruins of a tile come after its houses. */
  _stones({ id, base, ruins, error }) { if (error) { this.stats.bare++; this.stats.error = error; } const t = this.tiles.get(id); if (t?.state !== 'told' || t.base !== base.join()) return; t.stones = false; if (ruins) this.towers?.setTile(t.tx, t.ty, ruins, t.base, 'ruins'); }

  /** x, z: the player on the map; vx, vz: map metres a second; heading and look: where he flies and where the camera looks; k: map metres a true metre; reach: true metres to the last house; photo: address of the aerial photograph. */
  update({ x, z, vx = 0, vz = 0, heading, look = heading, k, reach, photo, now }) {
    this.now = now; this.view = { x, z, look, reach: reach * k }; const base = this.towers?.at(x, z); if (base !== this.base) { this.base = base; this.again(); }
    for (const h of [...this.hands]) if (h.jobs.size && now - h.since > HANGS_S * (1 + this.stats.lost)) this._lost(h);
    const r = reach * k, ex = x + vx * 6, ez = z + vz * 6, sig = `${Math.floor(x / 200)}/${Math.floor(z / 200)}/${Math.round(look * 4)}`, idle = this.hands.some((h) => h.jobs.size < IN_HAND);
    if (!idle || (sig === this.sig && !this.waiting && !(now > this.soon))) return;
    this.sig = sig; const wanted = []; this.soon = Infinity;
    for (let ty = Math.max(0, Math.floor((Math.min(z, ez) - r) / SPAN + N / 2)); ty <= Math.min(N - 1, Math.floor((Math.max(z, ez) + r) / SPAN + N / 2)); ty++) for (let tx = Math.floor((Math.min(x, ex) - r) / SPAN + N / 2); tx <= Math.floor((Math.max(x, ex) + r) / SPAN + N / 2); tx++) {
      const gap = Math.min(this._gap(tx, ty, x, z), this._gap(tx, ty, ex, ez)), id = `${tx}/${ty}`, t = this.tiles.get(id); if (gap > r) continue;
      if (t?.state === 'error') { const again = t.at + AGAIN_S[Math.min(AGAIN_S.length, t.tries) - 1]; if (now < again) { this.soon = Math.min(this.soon, again); continue; } } else if (t) continue;
      wanted.push({ id, tx, ty, rank: gap + (this._seen(tx, ty) ? 0 : 2 * r) });
    }
    wanted.sort((a, b) => a.rank - b.rank);
    for (const { id, tx, ty } of wanted) {
      const h = this.hands.reduce((a, b) => (b.jobs.size < a.jobs.size ? b : a)); if (h.jobs.size >= IN_HAND) { this.waiting = true; return; }
      if (!h.jobs.size) h.since = now; h.jobs.add(id); this.tiles.set(id, { tx, ty, state: 'asked', n: 0, at: now, tries: this.tiles.get(id)?.tries ?? 0, base: base?.join() }); this.stats.asked++; h.worker.postMessage({ id, x: tx, y: ty, base, photo, ...(US_LANDMARKS_ON && { us: true }), ...(FINISH_XMAS_ON && { xmas: true }) });
    }
    this.waiting = false;
    for (const [id, t] of this.tiles) if (t.state !== 'asked' && this._gap(t.tx, t.ty, x, z) > 2.5 * r) { this.tiles.delete(id); this.far.forget(t.tx, t.ty); this.towers?.forget(t.tx, t.ty); }
  }
  _gap(tx, ty, x, z) { return Math.hypot(Math.max(0, Math.abs(x - (tx - N / 2 + 0.5) * SPAN) - SPAN / 2), Math.max(0, Math.abs(z - (ty - N / 2 + 0.5) * SPAN) - SPAN / 2)); }
  /** Is any of the tile in the picture? */
  _seen(tx, ty) {
    const { x, z, look } = this.view, dx = (tx - N / 2 + 0.5) * SPAN - x, dz = (ty - N / 2 + 0.5) * SPAN - z, d = Math.hypot(dx, dz), corner = SPAN * Math.SQRT1_2; if (d < corner) return true;
    return Math.acos(Math.max(-1, Math.min(1, (dx * Math.sin(look) - dz * Math.cos(look)) / d))) < WIDE + Math.asin(corner / d);
  }
  /** For the curtain: has every tile in the picture, as far as this share of the reach, been told of, once at least? One that fails is asked again in flight. */
  arrived(share = 1) {
    const v = this.view, r = v?.reach * share; if (!v) return false;
    for (let ty = Math.max(0, Math.floor((v.z - r) / SPAN + N / 2)); ty <= Math.min(N - 1, Math.floor((v.z + r) / SPAN + N / 2)); ty++) for (let tx = Math.floor((v.x - r) / SPAN + N / 2); tx <= Math.floor((v.x + r) / SPAN + N / 2); tx++) {
      if (this._gap(tx, ty, v.x, v.z) > r || !this._seen(tx, ty)) continue; const t = this.tiles.get(`${tx}/${ty}`); if (!t || (t.state === 'asked' && !t.tries) || (t.stones && (this.now ?? 0) - t.at < STONES_S && this._gap(tx, ty, v.x, v.z) < STONES_M)) return false;
    }
    return true;
  }
  /** All tiles are asked for once more: the towers have lost theirs. */
  again() { this.tiles.clear(); this.sig = null; }
  dispose() { for (const h of this.hands) h.worker.terminate(); this.hands = []; }
}
