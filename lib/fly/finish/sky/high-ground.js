const RINGS = [[3500, 7], [8000, 9], [14000, 8]], PLACES = RINGS.flatMap(([far, n], r) => Array.from({ length: n }, (_, i) => [far, ((i + r * 0.4) * 2 * Math.PI) / n]));
const R = 6378137, FINE_Z = 11, FAIR_Z = 8, FAR_M = 20000; // the tile level whose heights are final, the one that must do when three seconds bring no finer; how far a place counts

/**
 * The land the clouds stand over, in metres above the sea.
 *   floor    the height of one place: where the player arrived, asked again until its land is fine enough to be final, and another place only
 *            after twenty kilometres, eased in at four metres a second. Never the ground under the aircraft: behind the title that flies on
 *            over rim and valley, and the whole sky went up and down with it.
 *   m        four of five places within fourteen kilometres are lower: in the mountains fair-weather clouds stand over the ridges, not in the valley.
 *   peak     the highest of these places
 *   settled  the floor of this arrival is final
 * One place is asked every tenth of a second, so that no frame pays for it.
 */
export class HighGround {
  constructor() {
    this.found = PLACES.map(() => NaN);
    this.next = 0;
    this.lag = 0;
    this.warp = null;
    this.at = [NaN, NaN];
    this.m = this.peak = NaN;
    this.spot = null;
    this.floor = NaN;
    this.settled = false;
  }

  stand(pos, arrives) {
    this.spot = { x: pos.x, z: pos.z, level: arrives ? 0 : FINE_Z, arrives, age: 0, last: 0, height: arrives ? NaN : this.floor };
    this.settled = !arrives;
  }

  update(engine, pos, k, warp, dt) {
    const jump = warp !== this.warp || !(Math.hypot(pos.x - this.at[0], pos.z - this.at[1]) < 15000 * k); // as SkyField sees it: the first place comes without a warp
    this.at = [pos.x, pos.z];
    if (jump) {
      this.found.fill(NaN);
      this.stand(pos, true);
    } else if (this.settled && Math.hypot(pos.x - this.spot.x, pos.z - this.spot.z) > FAR_M * k) this.stand(pos, false);
    this.warp = warp;
    this.lag += dt;
    const spot = this.spot;
    spot.age += dt;
    if (!spot.arrives && Number.isFinite(spot.height)) this.floor += Math.max(-4 * dt, Math.min(4 * dt, (spot.height - this.floor) * (1 - Math.exp(-dt / 120))));
    if (!engine?.getGroundAt || (!jump && this.lag < 0.1)) return this.m;
    this.lag = 0;
    const at = (x, z) => engine.getGroundAt((x / R) * (180 / Math.PI), (2 * Math.atan(Math.exp(-z / R)) - Math.PI / 2) * (180 / Math.PI));
    if (!spot.done) {
      const g = at(spot.x, spot.z), level = g?.tileZ ?? 0;
      if (Number.isFinite(g?.elev) && level >= spot.level) {
        spot.height = Math.max(0, g.elev);
        if (level > spot.level) spot.last = spot.age;
        spot.level = level;
        if (spot.arrives) this.floor = spot.height;
      }
      spot.done = spot.age > 15 || (level >= FINE_Z && spot.level === level) || (spot.arrives && spot.level >= FAIR_Z && spot.age - spot.last > 3);
      this.settled ||= spot.done;
    }
    for (let n = jump ? PLACES.length : 1; n > 0; n--) {
      const i = this.next, [far, way] = PLACES[i], elev = at(pos.x + Math.sin(way) * far * k, pos.z - Math.cos(way) * far * k)?.elev;
      this.next = (i + 1) % PLACES.length;
      if (Number.isFinite(elev)) this.found[i] = elev;
    }
    const known = this.found.filter(Number.isFinite).sort((a, b) => a - b);
    this.m = known.length > 5 ? known[Math.floor(known.length * 0.8)] : NaN;
    this.peak = known.length > 5 ? known.at(-1) : NaN;
    return this.m;
  }
}
