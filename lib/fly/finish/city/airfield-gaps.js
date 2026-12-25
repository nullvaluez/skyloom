/**
 * Where an airport builds its own halls and hangars (runtime.airfields, finish/airports) the
 * city's building on the same outline goes: a detailed one folds into a point with what stands
 * on its roof and what one could hit, a far box loses its size. Asked twice a second, one tile a frame.
 */
const half = Math.PI * 6378137 / 2 ** 14; // of a detailed tile, scene units

export function createAirfieldGaps(runtime) {
  const seen = new WeakMap(); // tile -> the fields it has made room for
  const fresh = (tile, field) => { const s = seen.get(tile) ?? new Set(); if (s.has(field)) return false; seen.set(tile, s.add(field)); return true; };
  /** The field's own buildings within reach of a tile's middle: [x, z, radius of what they replace], scene units. */
  const taken = ({ x0, z0, k, built }, cx, cz, reach) => built.taken.map(([x, z, size]) => [x0 + x * k, z0 + z * k, Math.max(6, 0.28 * size) * k]).filter(([x, z]) => Math.abs(x - cx) < reach && Math.abs(z - cz) < reach);

  function near(c, list) {
    const position = c.mesh.geometry.attributes.position, step = position.itemSize;
    for (const run of c.drapeRuns) {
      if (run.gone || !list.some(([x, z, r]) => Math.hypot(c.cx + run.ax - x, c.cz + run.az - z) < r)) continue;
      run.gone = true;
      for (let i = run.start + 1; i < run.end; i++) for (let q = 0; q < 3; q++) position.array[i * step + q] = position.array[run.start * step + q];
      position.addUpdateRange(run.start * step, (run.end - run.start) * step);
      position.needsUpdate = true;
      c.columns.data[run.column * 4 + 2] = -1e6;
    }
    if (c.kit?.baked) c.kit.baked.at = 0; // kit-layer.js lays its pieces out again
  }
  function far(c, list) {
    const { ax, az, n } = c.standIns, dim = c.mesh.geometry.attributes.aStandInDim;
    const [x0, x1, z0, z1] = list.reduce((b, [x, z]) => [Math.min(b[0], x), Math.max(b[1], x), Math.min(b[2], z), Math.max(b[3], z)], [Infinity, -Infinity, Infinity, -Infinity]).map((v, i) => v - (i < 2 ? c.cx : c.cz) + (i % 2 ? 200 : -200));
    for (let i = 0; i < n; i++) {
      if (ax[i] < x0 || ax[i] > x1 || az[i] < z0 || az[i] > z1 || !list.some(([x, z, r]) => Math.hypot(c.cx + ax[i] - x, c.cz + az[i] - z) < r)) continue;
      dim.array.fill(0, i * 4, i * 4 + 3);
      dim.addUpdateRange(i * 4, 4);
      dim.needsUpdate = true;
    }
  }

  let next = 0;
  return function update(now) {
    if (now < next || !runtime.airfields) return;
    for (const f of runtime.airfields.fields.values()) {
      if (f.state !== 'ready' || !f.data.built.taken.length) continue;
      for (const [engine, room] of [[runtime.satBuildings, near], [runtime.satSkyline, far]]) for (const c of engine?.chunks.values() ?? []) {
        if (!c.mesh || !(room === near ? c.drapeRuns : c.standIns) || !fresh(c, f)) continue;
        const list = taken(f.data, c.cx, c.cz, room === near ? half * 1.1 : half * 5);
        if (list.length) return void room(c, list); // the next tile in the next frame
      }
    }
    next = now + 0.5;
  };
}
