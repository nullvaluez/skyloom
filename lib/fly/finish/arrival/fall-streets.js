/**
 * The streets of a town, out of a tile of OpenFreeMap: what one sees by night from a height is not the ground but its lit roads.
 * Runs in the worker of the fall (worker-text.js writes it there as text), so it may use nothing from outside itself.
 * Gives pieces of road, five numbers each: from x, y to x, y in parts of the tile, and how much light stands along it, 0..1.
 */
export function streets(bytes) {
  const LIGHT = { motorway: 1, trunk: 0.86, primary: 0.66, secondary: 0.46, tertiary: 0.32, minor: 0.2 }, text = new TextDecoder(), out = [];
  let at = 0;
  const num = () => { let v = 0, s = 1, b; do { b = bytes[at++]; v += (b & 127) * s; s *= 128; } while (b > 127); return v; };
  const each = (end, run) => { while (at < end) { const tag = num(), kind = tag & 7; if (kind === 2) { const stop = num() + at; run(tag >> 3, stop); at = stop; } else if (kind === 0) run(tag >> 3, 0, num()); else at += kind === 5 ? 4 : 8; } };
  const word = (end) => text.decode(bytes.subarray(at, end));
  each(bytes.length, (field, end) => {
    if (field !== 3) return;
    const begin = at, keys = [], values = [], roads = []; let name = '', extent = 4096;
    each(end, (f, stop) => { if (f === 1) name = word(stop); });
    if (name !== 'transportation') return;
    at = begin;
    each(end, (f, stop, v) => { if (f === 2) roads.push([at, stop]); else if (f === 3) keys.push(word(stop)); else if (f === 4) { let s = null; each(stop, (k, e) => { if (k === 1) s = word(e); }); values.push(s); } else if (f === 5) extent = v; });
    for (const [from, to] of roads) {
      let light = 0, shape = null, line = false;
      at = from;
      each(to, (f, stop, v) => {
        if (f === 2) while (at < stop) { const k = keys[num()], w = values[num()]; if (k === 'class') light = LIGHT[w] ?? 0; else if (k === 'brunnel' && w === 'tunnel') light = -9; } else if (f === 3) line = v === 2; else if (f === 4) shape = [at, stop];
      });
      if (!(light > 0) || !line || !shape) continue;
      let x = 0, y = 0; at = shape[0];
      while (at < shape[1]) { const c = num(); for (let n = c >> 3; n > 0; n--) { if ((c & 7) === 7) continue; const a = num(), b = num(), x0 = x, y0 = y; x += (a >>> 1) ^ -(a & 1); y += (b >>> 1) ^ -(b & 1); if ((c & 7) === 2) out.push(x0 / extent, y0 / extent, x / extent, y / extent, light); } }
    }
  });
  return new Float32Array(out);
}
