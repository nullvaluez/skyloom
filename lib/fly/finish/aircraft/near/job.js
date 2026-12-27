import { airframeLayout, doorFrame } from '../../../fleet-layout.js';
import { commercialPaintOn } from '../../../airline-art.js';
import { OPERATOR_PALETTE_START } from '../../../operator-livery-render.js';
import { AIRLINERS } from '../airliners.js';

// Doors of the hold on the right side: station, width, height, height above the axis. What is not listed takes them by its length.
const CARGO = {
  a320: [[9.0, 1.82, 1.24, -0.72], [23.2, 1.82, 1.23, -0.72], [26.3, 0.95, 0.77, -0.62]],
  b737: [[8.6, 1.22, 0.89, -0.8], [26.2, 1.22, 0.79, -0.72]],
};
const hash = (text) => { let h = 2166136261; for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

/**
 * What near/coat.js is told of one aircraft: plain numbers and names, for they travel into a worker. palette: the fleet's own
 * table of colours, so that nobody changes his coat when he comes near; row, seed: his line in it and the seed of his paint.
 */
export function coatJob(f, spec, track, shape, { palette, row, seed, scheme }) {
  const L = airframeLayout(f), { win } = f, hh = L.hh, line = scheme ? OPERATOR_PALETTE_START + scheme.index : row, { data, width } = palette;
  const [body, belly, fin, nacelle, wing, accent, radome, flags] = Array.from({ length: 8 }, (_, slot) => Array.from(data.subarray((line * width + slot) * 4, (line * width + slot) * 4 + 3)));
  const engine = L.engines.find((e) => e.side === 1 && (!e.variant || e.variant & spec.variant)) ?? L.engines[0], T = L.fin, size = Math.min(T.h * 0.72, (T.root + T.tip) * 0.28), start = Math.max(f.fus.nose + 0.1, f.length * 0.145);
  const style = scheme ? -1 : Math.floor((((seed * 0.1373 + row * 0.211) % 1) + 1) % 1 * 9), mark = scheme ? -1 : Math.floor((((seed * 0.0731 + row * 0.377) % 1) + 1) % 1 * 6);
  return {
    ...shape, length: f.length, high: f.fus.h, nose: f.fus.nose, tail: AIRLINERS[f.id]?.tail ?? f.fus.tail, plug: f.plug ? [f.plug.fwd, f.plug.aft] : [1e6, 1e6], add: [spec.plugF, spec.plugA], gear: f.gear.nose, main: f.gear.main,
    win: { pitch: win.pitch, w: win.w, h: win.h, y: win.y * hh, from: win.from, to: win.to, oval: !!win.oval, row2: win.row2 ? { ...win.row2, y: win.row2.y * hh } : null },
    doors: win.doors.map((_, i) => doorFrame(f, i)).filter(Boolean).map((d) => [d.station, d.width, d.kind === 1, d.sill, d.height]),
    cargo: CARGO[f.id] ?? [[0.24 * f.length, 1.7, 1.2, -0.36 * hh], [0.66 * f.length, 1.7, 1.2, -0.36 * hh]],
    engine: { x: Math.abs(engine.x), d: engine.d, len: engine.len }, fin: { ...shape.fin, bare: f.cockpit !== 'airbus' },
    colors: { body, belly, fin, nacelle, wing, accent, radome }, line: flags[0] < 64 ? null : flags[0] < 200 ? -0.5 : -0.18, cheat: flags[1] > 128, style, mark,
    freighter: !!(spec.variant & 128), dark: body[0] * 0.3 + body[1] * 0.6 + body[2] * 0.1 < 130, seed: hash(track.hex) % 65521, reg: String(track.meta?.r ?? '').toUpperCase().slice(0, 10),
    scheme: scheme ? { id: scheme.id, marking: scheme.marking, code: scheme.code, tail: scheme.tail, colors: { ...scheme.colors }, commercial: commercialPaintOn() && scheme.kind === 'airline' } : null,
    titleAt: [start, Math.max(start + 1, f.length * 0.385)], titleHigh: 0.56 * hh,
    artAt: flags[2] > 128 ? null : { x: T.le + T.h * 0.5 * T.sweep + (T.root + T.tip) * 0.25 - shape.fin.z, y: T.rootY + T.h * 0.5 - shape.fin.y, size },
  };
}
