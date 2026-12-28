import { plainer, sweep } from './mesh.js';
import { tagged } from './shell.js';
import { SLOT } from './slots.js';
import { unit } from './solid.js';

/**
 * What a joiner makes to measure: holes in walls with their reveals, casings,
 * sills, sashes with bars and panes. All of it is a profile run along a line,
 * so every size has true mitres and edges as wide as they are. A hole's own
 * frame: X to the right of who stands before it, Y up, N out of the wall;
 * its origin is the middle of its sill on the face of the wall. A hole is
 * closed at its back, so that no joint in it lets the sky through.
 */
const TURN = 18; // corners of a half circle
/** What of a window from afar is drawn by rule: bits of the byte of Mesh.rule(). The lowest two: columns less one, the next two: rows of a sash less one. */
export const RULE = { hung: 16, low: 32, frame: 64, pane: 128 };
/** How the parts of a window share its width; which of these, times three, and which part it is stand in the number of its thing, above the lowest six bits. */
export const SHARES = [[1], [1, 1], [1, 1, 1], [1, 2, 1], [1, 3, 1]];
const partOf = (parts, i) => { const n = parts.length, r = parts[1] / parts[0]; return 64 * ((n < 3 ? n - 1 : r < 1.5 ? 2 : r < 2.5 ? 3 : 4) * 3 + i); };

/** The outline of a hole, counter-clockwise from before it, from the lower left. arch: 'round' or the rise of a flatter bow (m). */
export function outline(w, h, arch, grow = 0, turn = TURN) {
  const r = w / 2 + grow, low = -grow;
  if (!arch) return [[-r, low], [r, low], [r, h + grow], [-r, h + grow]];
  const rise = (arch === 'round' ? w / 2 : arch), R = (w * w / 4 + rise * rise) / (2 * rise), cy = h - R, a = Math.asin(Math.min(1, w / 2 / R)), Q = R + grow, n = Math.max(4, Math.round(turn * a / (Math.PI / 2))), arc = Array.from({ length: n + 1 }, (_, i) => { const t = a - (2 * a * i) / n; return [Q * Math.sin(t), cy + Q * Math.cos(t)]; });
  return [[-r, low], [r, low], ...(arch === 'round' ? arc : [[r, Math.max(low + 0.01, arc[0][1])], ...arc.slice(1, -1), [-r, Math.max(low + 0.01, arc[0][1])]])];
}

/** h: { x: where along the wall (the house's x in front and behind, its z at the sides), y: height of the sill, w, h, arch, out: how far before the wall its edge lies, on stone or on a plate } in side e of body B. solid: what it hollows out, with `depth` metres to its back. */
export function holeOf(B, e, h) {
  const along = Math.abs(e.d[0]) > 0.95 ? 0 : Math.abs(e.d[1]) > 0.95 ? 1 : 2, c = B.inner[e.k][3], n = e.n, foot = B.corner[e.k];
  // On a slanted side x counts from its left end; else it is the house's own.
  const t = along === 2 ? h.x : along === 0 ? (h.x - foot[0]) / e.d[0] : (h.x - foot[1]) / e.d[1], out = h.out ?? 0, O = [foot[0] + e.d[0] * t + n[0] * out, h.y, foot[1] + e.d[1] * t + n[1] * out], X = e.D3, N = e.N3, line = outline(h.w, h.h, h.arch, 0, h.turn);
  const solid = line.map((p, i) => { const q = line[(i + 1) % line.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), a = (q[1] - p[1]) / l, b = -(q[0] - p[0]) / l, m = [X[0] * a, b, X[2] * a]; return [...m, m[0] * O[0] + m[1] * O[1] + m[2] * O[2] + a * p[0] + b * p[1]]; }), face = n[0] * O[0] + n[1] * O[2], depth = h.niche ?? h.shell ?? (h.deep ?? 0.03) + 0.14, side = { slot: SLOT[h.lining ?? (h.niche ? h.slot ?? 'inner' : h.shell ? 'inner' : h.trim === 'band' ? 'trim' : 'frame')] };
  const hollow = tagged([...solid.map((p, i) => [p, h.niche && p[1] > 0.9 ? { slot: SLOT.ceiling } : { ...side, sill: i === 0 }]), [[n[0], 0, n[1], face], side], [[-n[0], 0, -n[1], depth - face], { slot: h.niche || h.shell ? side.slot : SLOT.dark, back: true }]]);
  return { ...h, e, B, O, X, N, line, depth, face, solid: hollow, at: (u, v, z = 0) => [O[0] + X[0] * u + N[0] * z, O[1] + v, O[2] + X[2] * u + N[2] * z] };
}

const ring = (H, line) => line.map(([u, v]) => H.at(u, v));
/** A frame round a line: from its outside inwards by wide, its face at z, its inner side in to `back`. */
const frame = (M, H, line, z, wide, back, slot, edge = 0.004) => sweep(M, ring(H, line), H.N, [[z - 0.012, 0], [z, 0], [z, -wide + edge], [z - edge, -wide], [back, -wide]], slot, { closed: true });

/** Trims round a hole. board: planed boards with a head and a sill, as on lap siding; band: a band of render or cast stone, all round or over an arch; brick: a narrow moulding. head: false, where the hole goes up to the board of the eave. */
export function casing(M, H, style, slot = SLOT.trim) {
  if (!style || style === 'none') return; const { w, h, X, N } = H, A = { X, Y: [0, 1, 0], Z: N };
  if (style === 'board') {
    const s = 0.105, t = 0.012; M.box(H.at(-w / 2 - s / 2, h / 2, t), [s / 2, h / 2, t], slot, { ...A, hide: 'zyY' }); M.box(H.at(w / 2 + s / 2, h / 2, t), [s / 2, h / 2, t], slot, { ...A, hide: 'zyY' });
    if (H.head !== false) { M.box(H.at(0, h + 0.07, 0.014), [w / 2 + s + 0.012, 0.07, 0.014], slot, { ...A, hide: 'z' }); M.box(H.at(0, h + 0.155, 0.026), [w / 2 + s + 0.034, 0.015, 0.026], slot, { ...A, hide: 'z' }); }
    if (!H.door) { M.box(H.at(0, -0.022, 0.028), [w / 2 + s + 0.02, 0.022, 0.028], slot, { ...A, hide: 'z' }); M.box(H.at(0, -0.085, 0.01), [w / 2 + s, 0.041, 0.01], slot, { ...A, hide: 'zY' }); }
    return;
  }
  if (style === 'head') { // white wood in brick: a narrow moulding, a moulded head with its cornice, a sill of bricks on edge
    casing(M, H, 'brick', slot); const y = h + 0.055, L = w / 2 + 0.15; if (H.head !== false) M.box(H.at(0, y + 0.075, 0.022), [L, 0.075, 0.022], slot, { ...A, hide: 'z' }); if (H.head !== false) sweep(M, [H.at(-L, y + 0.15, 0), H.at(-L, y + 0.15, 0.044), H.at(L, y + 0.15, 0.044), H.at(L, y + 0.15, 0)], [0, 1, 0], [[-0.03, 0], [-0.03, 0.008], [-0.012, 0.014], [0.004, 0.034], [0.018, 0.04], [0.03, 0.04], [0.036, 0], [0.036, -0.044]], slot, { round: 0.6 });
    M.box(H.at(0, -0.055 - 0.034, 0.012), [w / 2 + 0.10, 0.034, 0.03], SLOT.wall, { ...A, edge: 0.006, hide: 'z' }); return;
  }
  const b = style === 'brick' ? 0.055 : H.band ?? 0.15, t = style === 'brick' ? 0.022 : 0.038, p = [[0, b], [t - 0.009, b], [t, b - 0.009], [t, 0.009], [t - 0.009, 0], [0, 0]];
  if (!H.arch) { const [a, b_, c, d] = H.line; if (H.head === false) sweep(M, ring(H, [d, a, b_, c]), N, p, slot, { caps: [true, true] }); else sweep(M, ring(H, H.line), N, p, slot, { closed: true }); if (style === 'band') M.box(H.at(0, -b - 0.03, 0.045), [w / 2 + b + 0.03, 0.03, 0.045], slot, { ...A, edge: 0.008, hide: 'z' }); return; }
  sweep(M, ring(H, H.line.slice(1)).concat([H.at(...H.line[0])]), N, p, slot, { caps: [true, true] }); if (H.y > 0.3) M.box(H.at(0, -0.045, 0.045), [w / 2 + b + 0.03, 0.045, 0.045], slot, { ...A, edge: 0.008, hide: 'z' });
}

/** One pane: bent a hair and set a hair askew, or a whole wall of glass mirrors like one sheet. box: [u0, v0, u1, v1]; code: its bars are drawn by rule; own: the lower left corner of the pane it stands for, which says how askew it is. */
function pane(M, H, box, z, id, line = null, code = 0, own = box) {
  const from = M.n; M.mark();
  const [a, b, c, d] = box, more = code ? 0 : 0.006, r = (k) => { const s = Math.sin(((id & 63) * 12.9898 + k * 78.233 + own[0] * 3.1 + own[1] * 7.7) * 43.7) * 43758.5453; return s - Math.floor(s) - 0.5; }, tx = r(1) * 0.012, ty = r(2) * 0.012, bow = 0.006 + 0.008 * (r(3) + 0.5), mu = (a + c) / 2, mv = (b + d) / 2, pts = (line ?? [[a, b], [c, b], [c, d], [a, d]]).map(([u, v]) => [u + Math.sign(u - mu) * more, v + Math.sign(v - mv) * more]); // it goes on behind its sash
  const corner = ([u, v]) => { const x = tx + bow * ((u - mu) / (c - a)) * 2, y = ty + bow * ((v - mv) / (d - b)) * 2; return M.corner(H.at(u, v, z), unit([H.N[0] + H.X[0] * x, y, H.N[2] + H.X[2] * x]), SLOT.glass, u, v, id, 1, 1, 0, 0); };
  if (code && !line) { const k = pts.map(corner); M.tri(k[0], k[1], k[2]); M.tri(k[0], k[2], k[3]); } else { const o = corner([mu, mv]), k = pts.map(corner); for (let i = 0; i < k.length; i++) M.tri(o, k[i], k[(i + 1) % k.length]); }
  if (code) M.rule(from, code, H.w, H.h);
}
/** Bars before a pane, their middles at u and v. */
function bars(M, H, [a, b, c, d], z, us, vs, slot, w = 0.0095) {
  const A = { X: H.X, Y: [0, 1, 0], Z: H.N, edge: 0.003 }; for (const u of us) M.box(H.at(u, (b + d) / 2, z), [w, (d - b) / 2, 0.007], slot, { ...A, hide: 'zyY' }); for (const v of vs) M.box(H.at((a + c) / 2, v, z - 0.0016), [(c - a) / 2, w, 0.007], slot, { ...A, hide: 'zxX' });
}
const even = (a, b, n) => Array.from({ length: Math.max(0, n - 1) }, (_, i) => a + ((b - a) * (i + 1)) / n);

/**
 * A window in its hole. kind: 'hung' two sashes one over the other; 'fixed' one pane; bars: [columns, rows] in the upper sash or the pane, and
 * low: the same for the lower one. parts: beside each other, the shares of the width, with posts between. deep: how far its face stands back.
 */
export function windowIn(M, H, id) {
  const { kind = 'hung', bars: B = null, low = null, parts = [1], deep = 0.03, frameSlot = SLOT.frame } = H, z = -deep, F = 0.042, S = 0.045, total = parts.reduce((a, b) => a + b, 0), post = 0.075, free = H.w - post * (parts.length - 1); let u = -H.w / 2;
  if (M.level === 2 || (M.level && H.arch !== 'round')) { // from afar: frame and sash in one, what stands in it by rule
    const far = !H.arch; if (!far) sweep(M, ring(H, H.line), H.N, [[z, 0], [z, -F - S], [z - 0.03, -F - S]], frameSlot, { closed: true });
    parts.forEach((share, i) => {
      const w = (free * share) / total, a = u - (i ? post / 2 : 0), c = u + w + (i === parts.length - 1 ? 0 : post / 2), own = Array.isArray(kind) ? kind[i] : kind, bar = Array.isArray(B?.[0]) ? B[i] : B, lower = Array.isArray(low?.[0]) ? low[i] : low, n = (v, d) => Math.min(4, Math.max(1, v ?? d)) - 1; u += w + post;
      if (i && !far) M.box(H.at(a, H.h / 2, z - 0.015), [post / 2 + S, H.h / 2 - F - S, 0.015], frameSlot, { X: H.X, Y: [0, 1, 0], Z: H.N, hide: 'zyY' });
      const code = RULE.pane | n(bar?.[0], 1) | (n(bar?.[1], 1) << 2) | (own === 'fixed' ? 0 : RULE.hung) | (lower ? RULE.low : 0) | (far ? RULE.frame : 0), back = far ? z : z - 0.028, left = a + (i ? post / 2 : F) + S, mid = H.split ? H.split * H.h : H.h / 2, me = (id & 63) + partOf(parts, i);
      if (H.arch) pane(M, H, [a, 0, c, H.h], back, me, plainer([...H.line, H.line[0]], M.fine * 0.6).slice(0, -1), code); else if (own === 'fixed') pane(M, H, [a, 0, c, H.h], back, me, null, code, [left, F + S]); else { pane(M, H, [a, 0, c, mid], back, me, null, code, [left, F + 0.07]); pane(M, H, [a, mid, c, H.h], back, me, null, code, [left, mid - 0.018 + S]); }
    });
    return;
  }
  frame(M, H, H.line, z, F, z - 0.075, frameSlot);
  M.box(H.at(0, F + 0.004, z - 0.03), [H.w / 2 - F, 0.006, 0.034], frameSlot, { X: H.X, Y: [0, 1, 0], Z: H.N, edge: 0.003, hide: 'zxXy' });
  parts.forEach((share, i) => {
    const w = (free * share) / total, a = u + (i ? -0.004 : F), c = u + w + (i === parts.length - 1 ? -F : 0.004), at = u; u += w + post; // a sash goes a little under the post beside it
    if (i) M.box(H.at(at - post / 2, H.h / 2, z - 0.028), [post / 2, H.h / 2 - F + 0.004, 0.03], frameSlot, { X: H.X, Y: [0, 1, 0], Z: H.N, hide: 'zyY' });
    const b = F, d = H.h - F, sash = (p, q, y0, y1, zz, B2, foot, top, arc = null) => {
      const line = arc ?? [[p, y0], [q, y0], [q, y1], [p, y1]], back = zz - 0.02; frame(M, H, line, zz, S, back, frameSlot);
      if (foot > S) M.box(H.at((p + q) / 2, y0 + S + (foot - S) / 2, zz - 0.0126), [(q - p) / 2 - S + 0.005, (foot - S) / 2, 0.011], frameSlot, { X: H.X, Y: [0, 1, 0], Z: H.N, hide: 'zxXy' });
      const box = [p + S, y0 + Math.max(S, foot), q - S, y1 - S]; if (arc) { const inner = arc.map(([x, y]) => { const m = (p + q) / 2, k = (Math.abs(x - m) - S) / Math.max(1e-6, Math.abs(x - m)); return y > H.h - H.w / 2 ? null : [m + (x - m) * k, Math.max(y, y0 + S)]; }).filter(Boolean); const r = (q - p) / 2 - S, m = (p + q) / 2, cy = H.h - H.w / 2, arch = Array.from({ length: 13 }, (_, j) => { const t = Math.PI / 2 - (Math.PI * j) / 12; return [m + r * Math.sin(t), cy + r * Math.cos(t)]; }); pane(M, H, box, back, id, [inner[0], inner[1], ...arch]); sun(M, H, m, cy, r, zz - 0.012, frameSlot); if (B2) bars(M, H, [box[0], box[1], box[2], cy], zz - 0.012, even(box[0], box[2], B2[0]), even(box[1], cy, B2[1]), frameSlot); return; }
      pane(M, H, box, back, id); if (B2) bars(M, H, box, zz - 0.012, even(box[0], box[2], B2[0]), B2.rows ?? even(box[1], box[3], B2[1]), frameSlot);
    };
    const own = Array.isArray(kind) ? kind[i] : kind, bar = Array.isArray(B?.[0]) ? B[i] : B, lower = Array.isArray(low?.[0]) ? low[i] : low, arc = H.arch === 'round' && parts.length === 1 ? H.line.map(([x, y]) => [x * ((H.w / 2 - F) / (H.w / 2)), y <= 0 ? y : y > H.h - H.w / 2 ? H.h - H.w / 2 + (y - H.h + H.w / 2) * ((H.w / 2 - F) / (H.w / 2)) : y]) : null;
    if (own === 'fixed') { sash(a, c, b, d, z - 0.016, bar, S, S, arc && arc.map(([x, y]) => [x, Math.max(b, y)])); return; }
    const mid = H.split ? H.split * H.h : arc ? (H.h - H.w / 2) * 0.56 : (b + d) / 2;
    sash(a, c, mid - 0.018, d, z - 0.012, bar, S, S, arc && arc.map(([x, y]) => [x, Math.max(mid - 0.018, y)])); sash(a, c, b, mid + 0.018, z - 0.046, lower, 0.07, S);
  });
}
/** The bars of a half round light: rays and a bow. */
function sun(M, H, m, cy, r, z, slot) {
  const A = (t, k) => H.at(m + k * r * Math.cos(t), cy + k * r * Math.sin(t), z), P = [[0, 0.009], [0.007, 0.009], [0.007, -0.009], [0, -0.009]];
  for (let i = 1; i < 6; i++) { const t = (Math.PI * i) / 6; sweep(M, [A(t, 0.36), A(t, 1)], H.N, P, slot); }
  const Q = P.map(([s, t]) => [s - 0.0016, t]); sweep(M, Array.from({ length: 11 }, (_, i) => A((Math.PI * i) / 10, 0.36)), H.N, Q, slot); sweep(M, [H.at(m + r, cy, z), H.at(m - r, cy, z)], H.N, Q, slot);
}
