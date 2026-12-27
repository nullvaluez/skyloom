/** Builds the arrays of export.py again from the one file of pack.py. bench.js finds them in window.PACKED. */
export async function unpack() {
  const J = JSON.parse(document.getElementById('scene').textContent), node = document.getElementById('data'), text = node.textContent; node.remove(); window.say?.('Unpacking the street …'); await new Promise((r) => setTimeout(r, 30));
  const zip = new DecompressionStream('gzip'), out = new Uint8Array(J.bytes), w = zip.writable.getWriter(), r = zip.readable.getReader();
  const fed = (async () => { for (let i = 0; i < text.length; i += 1 << 20) { const s = atob(text.slice(i, i + (1 << 20))), b = new Uint8Array(s.length); for (let k = 0; k < s.length; k++) b[k] = s.charCodeAt(k); await w.write(b); } await w.close(); })();
  for (let at = 0; ;) { const { done, value } = await r.read(); if (done) break; out.set(value, at); at += value.length; } await fed;
  let p = 0; const u8 = (n) => out.subarray(p, p += n), u16 = (n) => { const a = u8(n), b = u8(n), v = new Uint16Array(n); for (let i = 0; i < n; i++) v[i] = a[i] | b[i] << 8; return v; };
  const place = (n, lo, hi) => { const P = new Float32Array(n * 3); for (let c = 0; c < 3; c++) { const d = u16(n), k = Math.max(hi[c] - lo[c], 1e-6) / 65535; let v = 0; for (let i = 0; i < n; i++) { v = v + d[i] & 65535; P[i * 3 + c] = lo[c] + v * k; } } return P; };
  const three = (n) => { const v = new Uint16Array(n * 3); for (let c = 0; c < 3; c++) { const a = u16(n); for (let i = 0; i < n; i++) v[i * 3 + c] = a[i]; } return v; }, arrays = {};
  for (const [name, m] of Object.entries(J.meshes)) {
    if (m.blades) { arrays[name] = blades(m, place, u8); continue; }
    const n = m.points, a = arrays[name] = m.like ? { ...arrays[m.like] } : {};
    if (!m.like) {
      a.pos = place(n, m.lo, m.hi); a.nor = new Int8Array(n * 4); a.tone = new Uint8Array(n * 4); a.tri = new Uint32Array(m.corners);
      for (let c = 0; c < 3; c++) { const b = u8(n); for (let i = 0; i < n; i++) a.nor[i * 4 + c] = b[i] << 24 >> 24; }
      for (let c = 0; c < 2; c++) { const b = u8(n); for (let i = 0; i < n; i++) a.tone[i * 4 + c] = b[i]; }
      const k = m.corners, b0 = u8(k), b1 = u8(k), b2 = u8(k); u8(k); let top = 0; for (let i = 0; i < k; i++) { const v = top - (b0[i] | b1[i] << 8 | b2[i] << 16); a.tri[i] = v; if (v >= top) top = v + 1; }
    }
    if (m.light) { a.sky = three(n); a.bounce = three(n); }
  }
  const S = J.stand, floor = u16(S.nx * S.ny), wall = u8(S.nx * S.ny), half = u16(J.sky), sky = new Float32Array(J.sky), t = u16(J.tone), tone = new Float32Array(J.tone);
  for (let i = 0; i < J.sky; i++) { const h = half[i], e = h >> 10 & 31, f = h & 1023; sky[i] = e ? 2 ** (e - 15) * (1 + f / 1024) : f * 2 ** -24; } for (let i = 0; i < J.tone; i++) tone[i] = t[i] / 65535;
  window.PACKED = { info: J, arrays, sky, tone, stand: { ...S, floor: new Int16Array(floor.buffer), wall } };
}

/** Seven points a blade, as blade_mesh in ../look/lot.py bends them, in cells of 4 m so that what lies behind the eye is not drawn. */
export function blades(m, place, u8) {
  const n = m.blades, P = place(n, m.lo, m.hi), H = u8(n), B = u8(n), L = u8(n), A = u8(n), T = u8(n), pos = new Float32Array(n * 21), nor = new Int8Array(n * 28), tone = new Uint8Array(n * 28), tri = new Uint32Array(n * 15);
  const F = [0, .38, .74, 1], E = [1, .92, .62, 0], ORDER = [0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4, 4, 5, 6], z = [0, 0, 0, 0], b = [0, 0, 0, 0], u = [0, 0, 0, 0], v = [0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const h = H[i] / 255 * .25, w = .0005 * 2 ** (B[i] / 32), l = L[i] / 255 * 1.2, a = A[i] / 256 * 2 * Math.PI, dx = Math.cos(a), dy = Math.sin(a), x = P[i * 3], y = P[i * 3 + 1], g = P[i * 3 + 2];
    for (let k = 0; k < 4; k++) { b[k] = l * F[k] ** 1.7 * h; z[k] = h * F[k] * Math.sqrt(Math.max(1 - (l * F[k]) ** 2 * .6, .1)); }
    for (let k = 0; k < 3; k++) { const p = z[k + 1] - z[k], q = b[k] - b[k + 1], s = 1 / (Math.hypot(p, q) || 1); u[k] = p * s; v[k] = q * s; }          // how each piece leans
    for (let q = 0; q < 7; q++) {
      const k = q >> 1, e = q === 6 ? 0 : (q & 1 ? 1 : -1) * w * E[k], o = i * 7 + q, r = Math.max(k - 1, 0), s = Math.min(k, 2), nh = u[r] + u[s], nz = v[r] + v[s], c = 127 / (Math.hypot(nh, nz) || 1);
      pos[o * 3] = x + dx * b[k] - dy * e; pos[o * 3 + 1] = y + dy * b[k] + dx * e; pos[o * 3 + 2] = g + z[k]; nor[o * 4] = dx * nh * c; nor[o * 4 + 1] = dy * nh * c; nor[o * 4 + 2] = nz * c; tone[o * 4] = T[i]; tone[o * 4 + 1] = F[k] * 255;
    }
    for (let c = 0; c < 15; c++) tri[i * 15 + c] = i * 7 + ORDER[c];
  }
  return { pos, nor, tone, tri, cells: m.cells.map((c) => c * 15) };
}
