// The eval step of a course survey: scripts/finish/shoot.cjs --posefile=<stops> --eval=art/finish/game/survey.js
// Runs in the page once the world round a stop stands, and returns what an aircraft could hit there: the ground and
// the highest building top in every cell of a square round the aircraft, from the game's own elevation and columns.
// build-courses.mjs lays the squares of all stops together.
(() => {
  const CELL = 25, HALF = 3300; // m, scene units: the stretch of the map stays in, so cells line up between stops
  const r = window.__fly, f = r.flight, e = r.engine;
  const x0 = Math.round((f.pos.x - HALF) / CELL), z0 = Math.round((f.pos.z - HALF) / CELL), n = Math.round((2 * HALF) / CELL);
  const ground = new Int16Array(n * n).fill(-32768), top = new Int16Array(n * n).fill(-32768);
  const p = f.pos.clone();
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const geo = e.worldToGeo(p.set((x0 + i) * CELL, 0, (z0 + j) * CELL));
    const h = e.getElevationAt(geo.x, geo.y);
    if (h != null) ground[j * n + i] = Math.round(h * 10);
  }
  const seen = new Set();
  let columns = 0;
  for (const c of r.satBuildings?.queryColumns?.(f.pos.x, f.pos.z, HALF) ?? []) {
    const key = c.x + ',' + c.z;
    if (seen.has(key)) continue;
    seen.add(key);
    columns++;
    for (let j = Math.max(0, Math.floor((c.z - c.r) / CELL) - z0); j <= Math.min(n - 1, Math.ceil((c.z + c.r) / CELL) - z0); j++) {
      for (let i = Math.max(0, Math.floor((c.x - c.r) / CELL) - x0); i <= Math.min(n - 1, Math.ceil((c.x + c.r) / CELL) - x0); i++) {
        const o = j * n + i;
        top[o] = Math.max(top[o], Math.round(c.topY * 10));
      }
    }
  }
  const b64 = (a) => { const b = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
  // The tallest things, one by one: a course threads between them.
  const tall = [...(r.satBuildings?.queryColumns?.(f.pos.x, f.pos.z, HALF, Infinity, false, 170) ?? [])].map((c) => [Math.round(c.x), Math.round(c.z), Math.round(c.topY), Math.round(c.r)]);
  return { cell: CELL, n, x0, z0, columns, ground: b64(ground), top: b64(top), tall: [...new Map(tall.map((t) => [t.join(), t])).values()] };
})()
