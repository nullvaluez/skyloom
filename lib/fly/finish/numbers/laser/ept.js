import { readLaz } from './laz.js';

/**
 * The open laser scans of the United States as a page may read them (USGS 3DEP, public domain, on an open shelf; no key, no package, no server of ours). A survey is
 * a cube cut into eight again and again; every cube is one small file, the deeper the finer, and no point lies in two of them (EPT 1.0). All that is told to anybody
 * is which files one wants, as with every map tile.
 *
 *   const shelf = openShelf({ fetch });
 *   const plan = await shelf.plan(survey, boxes, { frame, enough, budget });   which files, and about how many bytes, before one of them is asked; null: it knows nothing of the place
 *   const houses = await shelf.read(plan, each);                               what lies in every box; each(i, house) as soon as one is complete
 *
 * boxes: [x0, z0, x1, z1] in true metres of the frame, what matters most first. frame: { x, z, f }: a place of the scene, and the true metres of one of its units.
 * A house gets all of its files or none: what is known by half is not known. Pure but for `fetch`.
 */
export const SHELF = 'https://usgs-lidar-public.s3.amazonaws.com/';
const LINES = 6, PATIENCE = 9000, REST = 60e3; // a browser opens six lines to this shelf: a seventh question would lose its patience in the queue
const DEEP = 24, THIN = 0.2; // depths of a tree; points a true m2 below which a survey has not been here
/** Bytes of a file, before it is asked for: the farther apart (m) its points lie, the more each has to say. In 681 files of 30 surveys eight of ten come out at .8 to 1.7 times the truth. */
export const weigh = (n, apart) => n * Math.min(12, Math.max(5, 7 + Math.log2(apart)));
const broken = (what) => { throw new Error(`scan: ${what}`); };

export function openShelf({ fetch: get = globalThis.fetch.bind(globalThis), now = () => Date.now(), patience = PATIENCE, lines = LINES } = {}) {
  const stats = { asks: 0, bytes: 0, failed: 0, lost: 0 }, known = new Map(), queue = []; let free = lines, rests = 0, heard = -1;

  /**
   * One file, as soon as a line is free. What came is kept by the browser and never asked for again. Nine seconds without an answer: if the shelf has answered others
   * meanwhile, one line has hung, and the file is asked for once more; if not, the shelf is given up, and nobody asks for a minute.
   */
  async function ask(path) {
    if (free > 0) free--; else await new Promise((go) => queue.push(go));
    try {
      for (let again = false; ; again = true) {
        if (now() < rests) broken('the line rests'); const from = now();
        try {
          stats.asks++; const r = await get(SHELF + path, { mode: 'cors', credentials: 'omit', cache: 'force-cache', priority: 'low', signal: AbortSignal.timeout(patience) });
          if (!r.ok) throw Object.assign(new Error(`scan: ${r.status} for ${path}`), { status: r.status });
          const b = await r.arrayBuffer(); stats.bytes += b.byteLength; heard = now(); return new Uint8Array(b);
        } catch (e) {
          stats.failed++; if (e.status < 500) throw e; // the shelf is there, the file is not
          if (e.status || (heard < from && (again || e.name === 'TimeoutError'))) rests = now() + REST;
          if (again || now() < rests) { stats.lost++; throw e; } // not the file is missing, the line is
        }
      }
    } finally { const next = queue.shift(); if (next) next(); else free++; }
  }
  /** The head of a survey or a page of its index: asked once. */
  function told(path) {
    if (!known.has(path)) known.set(path, ask(path).then((b) => JSON.parse(new TextDecoder().decode(b))).catch((e) => { known.delete(path); throw e; }));
    return known.get(path);
  }

  /** For every box its cubes, depth by depth: { dense: points a true m2 at its middle, cubes }. Down to where the middle one of the houses has `enough`: the finer half of a dense scan is not even looked up. */
  async function cubesOf(survey, map, f, enough) {
    const [head, root] = await Promise.all([told(`${survey}/ept.json`), told(`${survey}/ept-hierarchy/0-0-0-0.json`)]); if (head.dataType !== 'laszip' || head.bounds?.length !== 6) broken(`${survey} is packed in another way`);
    const [west, south, , east] = head.bounds, of = map.map(() => []), have = new Float64Array(map.length), middle = []; let front = [{ x: 0, y: 0, z: 0, page: root, boxes: map.map((_, i) => i) }];
    for (let d = 0; front.length && !(middle.at(-1) >= enough); d++) {
      if (d > DEEP) broken(`the index of ${survey} has no end`);
      const side = (east - west) / 2 ** d, area = (side * f) ** 2, here = []; for (const depths of of) depths.push({ dense: 0, cubes: [] });
      for (const q of front) {
        const key = `${d}-${q.x}-${q.y}-${q.z}`, x = west + q.x * side, y = south + q.y * side, boxes = q.page[key] === undefined ? [] : q.boxes.filter((i) => map[i][0] < x + side && map[i][2] > x && map[i][1] < y + side && map[i][3] > y);
        if (boxes.length) here.push({ ...q, key, boxes, inside: (i) => { const u = (map[i][0] + map[i][2]) / 2 - x, v = (map[i][1] + map[i][3]) / 2 - y; return u >= 0 && u < side && v >= 0 && v < side; } });
      }
      await Promise.all(here.filter((q) => q.page[q.key] < 0).map(async (q) => { q.page = await told(`${survey}/ept-hierarchy/${q.key}.json`); if (!(q.page[q.key] >= 0)) broken(`the index of ${survey} goes in circles`); })); // the index goes on in a page of its own
      for (const { key, page, boxes, inside } of here) { const n = page[key], cube = { key, d, n, bytes: n && weigh(n, Math.sqrt(area / n)) }; for (const i of boxes) { if (n) of[i][d].cubes.push(cube); if (inside(i)) { of[i][d].dense += n / area; have[i] += n / area; } } }
      const some = have.filter((v) => v > THIN).sort(); middle.push(some[some.length >> 1] ?? 0);
      front = here.flatMap((q) => Array.from({ length: 8 }, (_, c) => ({ x: 2 * q.x + (c & 1), y: 2 * q.y + ((c >> 1) & 1), z: 2 * q.z + (c >> 2), page: q.page, boxes: q.boxes })));
    }
    // From one depth to the next a scan gets two to six times as dense, and dearer: where the last step went farther over than the one before fell short, that one will do.
    if (middle.at(-2) * middle.at(-1) > enough ** 2) for (const depths of of) depths.pop();
    return of;
  }

  /** For each house from its finest cubes up until it has `enough`; a coarser one that adds next to nothing stays on the shelf, for it is far larger than what one wants of it. Then house by house, as far as the budget goes. */
  async function plan(survey, boxes, { frame: { x, z, f }, enough = 6, budget = 8e6 }) {
    const map = boxes.map(([a, b, c, d]) => [x + a / f, -z - d / f, x + c / f, -z - b / f]); // the shelf counts to the north
    const of = (await cubesOf(survey, map, f, enough)).map((depths) => { const mine = []; let got = 0; for (const { dense, cubes } of depths.reverse()) { if (got >= enough || dense < 0.2 * got) break; got += dense; mine.push(...cubes); } return got < THIN ? [] : mine; });
    const files = new Map(), served = []; let bytes = 0, left = 0;
    of.forEach((mine, i) => {
      const cost = mine.reduce((a, q) => a + (files.has(q) ? 0 : q.bytes), 0); if (!mine.length) return; if (bytes + cost > budget) { left++; return; }
      bytes += cost; served.push(i); for (const q of mine) (files.get(q) ?? files.set(q, []).get(q)).push(i);
    });
    return served.length || left ? { survey, map, frame: { x, z, f }, files: [...files], served, left, bytes } : null;
  }

  /**
   * For every box { x, y, z, kind, back, whole }, or null where nothing lies in it. x and z in the frame, y in metres over the sea, the others as laz.js
   * has them; whole: all its files came. each(i, house): told as soon as the last file of a house is there, the first houses first; a file that fails does not stop the others.
   */
  async function read({ survey, map, frame, files, served }, each = () => {}) {
    const houses = map.map(() => null), open = new Map(served.map((i) => [i, { left: 0, whole: true, pieces: [] }])); for (const [, mine] of files) for (const i of mine) open.get(i).left++;
    await Promise.all(files.map(async ([{ key }, mine]) => {
      let p = null; try { p = readLaz(await ask(`${survey}/ept-data/${key}.laz`)); } catch { /* its houses are not whole */ }
      for (const i of mine) { const h = open.get(i); if (p) cut(p, map[i], frame, h.pieces); else h.whole = false; if (--h.left || !h.pieces.length) continue; houses[i] = { ...joined(h.pieces), whole: h.whole }; h.pieces = null; each(i, houses[i]); }
    }));
    return houses;
  }
  return { stats, plan, read, get resting() { return now() < rests; } };
}

/** The same columns of several files as one. */
function joined(pieces) {
  const size = pieces.reduce((n, q) => n + q.x.length, 0), all = {};
  for (const k of Object.keys(pieces[0])) { const a = (all[k] = new pieces[0][k].constructor(size)); let at = 0; for (const q of pieces) { a.set(q[k], at); at += q[k].length; } }
  return all;
}
/** What of a file lies in a box, but for noise (classes 7 and 18) and what those who measured have taken back. */
function cut(p, [x0, y0, x1, y1], { x, z, f }, into) {
  const [sx, sy, sz] = p.scale, [px, py, pz] = p.offset, a0 = (x0 - px) / sx, a1 = (x1 - px) / sx, b0 = (y0 - py) / sy, b1 = (y1 - py) / sy, at = [];
  for (let k = 0; k < p.n; k++) if (p.x[k] >= a0 && p.x[k] <= a1 && p.y[k] >= b0 && p.y[k] <= b1 && p.kind[k] < 128 && (p.kind[k] & 31) !== 7 && (p.kind[k] & 31) !== 18) at.push(k);
  const take = (A, of) => A.from(at, of); if (!at.length) return;
  into.push({ x: take(Float32Array, (k) => (p.x[k] * sx + px - x) * f), y: take(Float32Array, (k) => p.z[k] * sz + pz), z: take(Float32Array, (k) => (-z - p.y[k] * sy - py) * f), kind: take(Uint8Array, (k) => p.kind[k] & 31), back: take(Uint8Array, (k) => p.back[k]) });
}
