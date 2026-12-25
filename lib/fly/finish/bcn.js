/**
 * Block compression for the finish-line texture packs: BC7 (mode 6), BC5 and
 * BC4 encoders and correct mip chains in plain JavaScript, shared by the
 * browser worker (texture-pack.worker.js) and the node gate. Images are
 * row-major RGBA8 and square powers of two in practice; sizes below 4 clamp.
 */
const blocks = (n) => Math.max(1, (n + 3) >> 2);
export const levelBytes = (w, h, kind) => blocks(w) * blocks(h) * (kind === 'mask' ? 8 : 16);

const WEIGHTS = [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64];
const NEAREST = new Uint8Array(65);
for (let t = 0; t <= 64; t++) {
  let best = 0;
  for (let i = 1; i < 16; i++) if (Math.abs(WEIGHTS[i] - t) < Math.abs(WEIGHTS[best] - t)) best = i;
  NEAREST[t] = best;
}

const px = new Float32Array(64);
const ends = new Float32Array(8);
const end = new Int32Array(8); // the two end points as stored bytes
const bestEnd = new Int32Array(8);
const idx = new Uint8Array(16);
const bestIdx = new Uint8Array(16);

/** Round an end point to seven bits plus the shared low bit that fits it best. */
function quantise(o, opaque) {
  let p = 1;
  if (!opaque) {
    let e0 = 0;
    let e1 = 0;
    for (let c = 0; c < 4; c++) {
      const v = ends[o + c];
      const d0 = ((v * 0.5 + 0.5) | 0) * 2 - v;
      const d1 = ((v * 0.5) | 0) * 2 + 1 - v;
      e0 += d0 * d0;
      e1 += d1 * d1;
    }
    if (e0 < e1) p = 0;
  }
  for (let c = 0; c < 4; c++) {
    const q = ((ends[o + c] - p) * 0.5 + 0.5) | 0;
    end[o + c] = (q < 0 ? 0 : q > 127 ? 127 : q) * 2 + p;
  }
}

/** Pick the 16 indices for the current end points; returns the squared error. */
function assign() {
  const a0 = end[0];
  const a1 = end[1];
  const a2 = end[2];
  const a3 = end[3];
  const d0 = end[4] - a0;
  const d1 = end[5] - a1;
  const d2 = end[6] - a2;
  const d3 = end[7] - a3;
  const len = d0 * d0 + d1 * d1 + d2 * d2 + d3 * d3;
  const k = len > 0 ? 64 / len : 0;
  let err = 0;
  for (let i = 0, p = 0; i < 16; i++, p += 4) {
    const r = px[p] - a0;
    const g = px[p + 1] - a1;
    const b = px[p + 2] - a2;
    const a = px[p + 3] - a3;
    const t = (r * d0 + g * d1 + b * d2 + a * d3) * k;
    const n = NEAREST[t <= 0 ? 0 : t >= 64 ? 64 : (t + 0.5) | 0];
    idx[i] = n;
    const w = WEIGHTS[n] / 64;
    const e0 = d0 * w - r;
    const e1 = d1 * w - g;
    const e2 = d2 * w - b;
    const e3 = d3 * w - a;
    err += e0 * e0 + e1 * e1 + e2 * e2 + e3 * e3;
  }
  return err;
}

const byte = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** One 4x4 block of `px` to four words at out[o]: principal axis, then a least squares fit of the end points. */
function blockBC7(out, o, opaque) {
  let m0 = 0;
  let m1 = 0;
  let m2 = 0;
  let m3 = 0;
  for (let p = 0; p < 64; p += 4) {
    m0 += px[p];
    m1 += px[p + 1];
    m2 += px[p + 2];
    m3 += px[p + 3];
  }
  m0 /= 16;
  m1 /= 16;
  m2 /= 16;
  m3 /= 16;
  let rr = 0;
  let rg = 0;
  let rb = 0;
  let ra = 0;
  let gg = 0;
  let gb = 0;
  let ga = 0;
  let bb = 0;
  let ba = 0;
  let aa = 0;
  for (let p = 0; p < 64; p += 4) {
    const r = px[p] - m0;
    const g = px[p + 1] - m1;
    const b = px[p + 2] - m2;
    const a = px[p + 3] - m3;
    rr += r * r;
    rg += r * g;
    rb += r * b;
    ra += r * a;
    gg += g * g;
    gb += g * b;
    ga += g * a;
    bb += b * b;
    ba += b * a;
    aa += a * a;
  }
  const top = Math.max(rr, gg, bb, aa);
  let best = 0;
  if (top < 0.5) { // a flat block
    ends[0] = ends[4] = m0;
    ends[1] = ends[5] = m1;
    ends[2] = ends[6] = m2;
    ends[3] = ends[7] = m3;
    quantise(0, opaque);
    quantise(4, opaque);
    best = assign();
    bestIdx.set(idx);
    bestEnd.set(end);
  } else {
    let x = rr;
    let y = rg;
    let z = rb;
    let w = ra;
    if (top === gg) {
      x = rg;
      y = gg;
      z = gb;
      w = ga;
    } else if (top === bb) {
      x = rb;
      y = gb;
      z = bb;
      w = ba;
    } else if (top === aa) {
      x = ra;
      y = ga;
      z = ba;
      w = aa;
    }
    for (let it = 0; it < 4; it++) {
      const X = rr * x + rg * y + rb * z + ra * w;
      const Y = rg * x + gg * y + gb * z + ga * w;
      const Z = rb * x + gb * y + bb * z + ba * w;
      const W = ra * x + ga * y + ba * z + aa * w;
      const k = 1 / (Math.max(Math.abs(X), Math.abs(Y), Math.abs(Z), Math.abs(W)) || 1);
      x = X * k;
      y = Y * k;
      z = Z * k;
      w = W * k;
    }
    const k = 1 / (x * x + y * y + z * z + w * w);
    let lo = Infinity;
    let hi = -Infinity;
    for (let p = 0; p < 64; p += 4) {
      const t = ((px[p] - m0) * x + (px[p + 1] - m1) * y + (px[p + 2] - m2) * z + (px[p + 3] - m3) * w) * k;
      if (t < lo) lo = t;
      if (t > hi) hi = t;
    }
    ends[0] = byte(m0 + x * lo);
    ends[1] = byte(m1 + y * lo);
    ends[2] = byte(m2 + z * lo);
    ends[3] = byte(m3 + w * lo);
    ends[4] = byte(m0 + x * hi);
    ends[5] = byte(m1 + y * hi);
    ends[6] = byte(m2 + z * hi);
    ends[7] = byte(m3 + w * hi);
    quantise(0, opaque);
    quantise(4, opaque);
    best = assign();
    bestIdx.set(idx);
    bestEnd.set(end);
    for (let round = 0; round < 2 && best > 48; round++) {
      let uu = 0;
      let uv = 0;
      let vv = 0;
      let x0 = 0;
      let x1 = 0;
      let x2 = 0;
      let x3 = 0;
      let y0 = 0;
      let y1 = 0;
      let y2 = 0;
      let y3 = 0;
      for (let i = 0, p = 0; i < 16; i++, p += 4) {
        const v = WEIGHTS[bestIdx[i]] / 64;
        const u = 1 - v;
        uu += u * u;
        uv += u * v;
        vv += v * v;
        x0 += u * px[p];
        x1 += u * px[p + 1];
        x2 += u * px[p + 2];
        x3 += u * px[p + 3];
        y0 += v * px[p];
        y1 += v * px[p + 1];
        y2 += v * px[p + 2];
        y3 += v * px[p + 3];
      }
      const det = uu * vv - uv * uv;
      if (det < 1e-4) break;
      const d = 1 / det;
      ends[0] = byte((vv * x0 - uv * y0) * d);
      ends[1] = byte((vv * x1 - uv * y1) * d);
      ends[2] = byte((vv * x2 - uv * y2) * d);
      ends[3] = byte((vv * x3 - uv * y3) * d);
      ends[4] = byte((uu * y0 - uv * x0) * d);
      ends[5] = byte((uu * y1 - uv * x1) * d);
      ends[6] = byte((uu * y2 - uv * x2) * d);
      ends[7] = byte((uu * y3 - uv * x3) * d);
      quantise(0, opaque);
      quantise(4, opaque);
      const err = assign();
      if (err >= best) break;
      best = err;
      bestIdx.set(idx);
      bestEnd.set(end);
    }
  }
  const flip = bestIdx[0] >= 8 ? 15 : 0; // the first index stores three bits
  const a = flip ? 4 : 0;
  const b = 4 - a;
  const g1 = bestEnd[b + 1] >> 1;
  out[o] = (0x40 | ((bestEnd[a] >> 1) << 7) | ((bestEnd[b] >> 1) << 14) | ((bestEnd[a + 1] >> 1) << 21) | (g1 << 28)) >>> 0;
  out[o + 1] = ((g1 >> 4) | ((bestEnd[a + 2] >> 1) << 3) | ((bestEnd[b + 2] >> 1) << 10) | ((bestEnd[a + 3] >> 1) << 17) | ((bestEnd[b + 3] >> 1) << 24) | ((bestEnd[a] & 1) << 31)) >>> 0;
  let w2 = (bestEnd[b] & 1) | ((bestIdx[0] ^ flip) << 1);
  let w3 = 0;
  for (let i = 1; i < 8; i++) {
    w2 |= (bestIdx[i] ^ flip) << (4 * i);
    w3 |= (bestIdx[i + 8] ^ flip) << (4 * i);
  }
  out[o + 2] = w2 >>> 0;
  out[o + 3] = (w3 | (bestIdx[8] ^ flip)) >>> 0;
}

/** Copy one block into `px`; true when its alpha is solid. */
function load(rgba, w, h, bx, by) {
  let solid = 255;
  for (let y = 0; y < 4; y++) {
    const sy = Math.min(h - 1, by * 4 + y);
    for (let x = 0; x < 4; x++) {
      const s = (sy * w + Math.min(w - 1, bx * 4 + x)) * 4;
      const d = (y * 4 + x) * 4;
      px[d] = rgba[s];
      px[d + 1] = rgba[s + 1];
      px[d + 2] = rgba[s + 2];
      px[d + 3] = rgba[s + 3];
      solid &= rgba[s + 3];
    }
  }
  return solid === 255;
}

/** One channel of the loaded block as BC4 in two words. */
function blockBC4(out, o, channel) {
  let hi = 0;
  let lo = 255;
  for (let i = channel; i < 64; i += 4) {
    if (px[i] > hi) hi = px[i];
    if (px[i] < lo) lo = px[i];
  }
  let lowBits = 0;
  let highBits = 0;
  if (hi > lo) {
    const k = 7 / (hi - lo);
    for (let i = 0; i < 16; i++) {
      const t = ((hi - px[i * 4 + channel]) * k + 0.5) | 0;
      const code = t === 0 ? 0 : t === 7 ? 1 : t + 1;
      const bit = 16 + i * 3;
      if (bit < 32) {
        lowBits |= code << bit;
        if (bit > 29) highBits |= code >> (32 - bit);
      } else highBits |= code << (bit - 32);
    }
  }
  out[o] = (hi | (lo << 8) | lowBits) >>> 0;
  out[o + 1] = highBits >>> 0;
}

/** kind: 'color' and 'data' give BC7, 'normal' gives BC5 from red and green, 'mask' gives BC4 from red. */
export function encodeLevel(rgba, w, h, kind) {
  const bw = blocks(w);
  const bh = blocks(h);
  const step = kind === 'mask' ? 2 : 4;
  const out = new Uint32Array(bw * bh * step);
  for (let by = 0, o = 0; by < bh; by++) {
    for (let bx = 0; bx < bw; bx++, o += step) {
      const opaque = load(rgba, w, h, bx, by);
      if (kind === 'mask') blockBC4(out, o, 0);
      else if (kind === 'normal') {
        blockBC4(out, o, 0);
        blockBC4(out, o + 2, 1);
      } else blockBC7(out, o, opaque);
    }
  }
  return new Uint8Array(out.buffer);
}

const TO_LINEAR = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const v = i / 255;
  TO_LINEAR[i] = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}
const FROM_LINEAR = new Uint8Array(4096);
for (let i = 0; i < 4096; i++) {
  const v = i / 4095;
  FROM_LINEAR[i] = Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255);
}

/**
 * Half-size level. Colour averages in linear light (weighted by alpha for
 * cutouts), normals average as vectors and stay unit length, data is a plain mean.
 */
export function halve(rgba, w, h, kind, cutout = false) {
  const W = Math.max(1, w >> 1);
  const H = Math.max(1, h >> 1);
  const out = new Uint8Array(W * H * 4);
  for (let y = 0, d = 0; y < H; y++) {
    const r0 = y * 2 * w * 4;
    const r1 = Math.min(h - 1, y * 2 + 1) * w * 4;
    for (let x = 0; x < W; x++, d += 4) {
      const c0 = x * 8;
      const c1 = Math.min(w - 1, x * 2 + 1) * 4;
      const p = r0 + c0;
      const q = r0 + c1;
      const r = r1 + c0;
      const s = r1 + c1;
      if (kind === 'color') {
        const a = cutout ? rgba[p + 3] + 1 : 1;
        const b = cutout ? rgba[q + 3] + 1 : 1;
        const c = cutout ? rgba[r + 3] + 1 : 1;
        const e = cutout ? rgba[s + 3] + 1 : 1;
        const k = 4095 / (a + b + c + e);
        for (let i = 0; i < 3; i++) out[d + i] = FROM_LINEAR[((TO_LINEAR[rgba[p + i]] * a + TO_LINEAR[rgba[q + i]] * b + TO_LINEAR[rgba[r + i]] * c + TO_LINEAR[rgba[s + i]] * e) * k + 0.5) | 0];
        out[d + 3] = (rgba[p + 3] + rgba[q + 3] + rgba[r + 3] + rgba[s + 3] + 2) >> 2;
      } else if (kind === 'normal') {
        const xp = rgba[p] / 127.5 - 1;
        const xq = rgba[q] / 127.5 - 1;
        const xr = rgba[r] / 127.5 - 1;
        const xs = rgba[s] / 127.5 - 1;
        const yp = rgba[p + 1] / 127.5 - 1;
        const yq = rgba[q + 1] / 127.5 - 1;
        const yr = rgba[r + 1] / 127.5 - 1;
        const ys = rgba[s + 1] / 127.5 - 1;
        const nx = xp + xq + xr + xs;
        const ny = yp + yq + yr + ys;
        const nz = Math.sqrt(Math.max(0, 1 - xp * xp - yp * yp)) + Math.sqrt(Math.max(0, 1 - xq * xq - yq * yq)) + Math.sqrt(Math.max(0, 1 - xr * xr - yr * yr)) + Math.sqrt(Math.max(0, 1 - xs * xs - ys * ys));
        const l = 127.5 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
        out[d] = nx * l + 128;
        out[d + 1] = ny * l + 128;
        out[d + 2] = 255;
        out[d + 3] = 255;
      } else for (let i = 0; i < 4; i++) out[d + i] = (rgba[p + i] + rgba[q + i] + rgba[r + i] + rgba[s + i] + 2) >> 2;
    }
  }
  return out;
}

/** Keep the covered share of an alpha-tested image the same at every level. */
function keepCoverage(rgba, share) {
  const hist = new Uint32Array(256);
  for (let i = 3; i < rgba.length; i += 4) hist[rgba[i]]++;
  let cut = 255;
  for (let sum = 0; cut > 1; cut--) {
    sum += hist[cut];
    if (sum >= share * (rgba.length / 4)) break;
  }
  const k = 128 / cut;
  if (k > 1) for (let i = 3; i < rgba.length; i += 4) rgba[i] = Math.min(255, rgba[i] * k);
}

/** The whole chain, largest first: [{ w, h, data }]. `raw` keeps plain RGBA8 levels. */
export function encodeChain(rgba, w, h, kind, { cutout = false, raw = false } = {}) {
  const out = [];
  let share = 0;
  if (cutout) {
    for (let i = 3; i < rgba.length; i += 4) share += rgba[i] >= 128 ? 1 : 0;
    share /= rgba.length / 4;
  }
  for (let img = rgba; ;) {
    out.push({ w, h, data: raw ? Uint8Array.from(img) : encodeLevel(img, w, h, kind) });
    if (w === 1 && h === 1) break;
    img = halve(img, w, h, kind, cutout);
    w = Math.max(1, w >> 1);
    h = Math.max(1, h >> 1);
    if (cutout) keepCoverage(img, share);
  }
  return out;
}
