/**
 * Opens a file of the open laser scans of the United States without a package: LAS 1.2 as LASzip packs it (compressor 2: point by point, every 50,000 points
 * anew; items POINT10, GPSTIME11, RGB12 and BYTE, each in its version 2). A range coder whose models learn from what they have read. Pure: bytes in, columns out.
 *
 *   readLaz(bytes)  ->  { n, scale, offset, x, y, z, light, back, kind, angle, user, line, time, rgb, more, wide }
 *
 * x, y, z are whole numbers: a place is x[i] * scale[0] + offset[0]. back: which return this is (bits 0 to 2) of how many (3 to 5), then two flags; kind: the class
 * (1 anything, 2 ground, 7 and 18 noise, 9 water; + 128: taken back by those who measured); line: the flight that brought it; time: seconds; rgb: three a point;
 * more: the `wide` bytes a point the store has added.
 *
 * What is cut off or damaged throws: every chunk has to end on the very byte the table names, and the points have to fill the box the head names. No loop
 * depends on what was read.
 */
const FULL = 0xffffffff, LEAST = 1 << 24, SIGNED = -2147483648, WIDEST = 32; // the range of the coder: it takes the next byte when less than LEAST is left
const wrong = (what) => { throw new Error(`laz: ${what}`); };
/** Which of 16 memories a point uses, by how many returns its pulse had (row) and which of them it is: laid down by the format. */
const MEMORY = Uint8Array.from('fedcba98 e0136aa9 d1247bba c3458ccb b6789ddc aabcdeed 9abcdefe 89abcdef'.replaceAll(' ', ''), (c) => parseInt(c, 16));

/** The head: what a point is made of, and where the chunks lie. */
function readHead(v) {
  const size = v.byteLength, three = (o, step = 8) => [0, 1, 2].map((i) => v.getFloat64(o + i * step, true)), word = (o) => v.getUint16(o, true); if (size < 281) wrong('cut off');
  const at = v.getUint32(96, true), form = v.getUint8(104), long = word(105), n = v.getUint32(107, true); let chunk = 0, items = '';
  if (v.getUint32(0) !== 0x4c415346 || (form & 192) !== 128 || (form & 63) > 3) wrong('no packed points of form 0 to 3');
  if (at + 8 > size) wrong('cut off');
  for (let o = word(94), left = v.getUint32(100, true); left && o + 54 <= at; left--, o += 54 + word(o + 20)) if (word(o + 18) === 22204 && o + 88 <= at) {
    if (word(o + 54) !== 2 || word(o + 56) !== 0) wrong(`packed in way ${word(o + 54)}`);
    chunk = v.getUint32(o + 66, true); for (let k = o + 88, end = Math.min(at, k + 6 * word(o + 86)); k + 6 <= end; k += 6) items += `${word(k)}:${word(k + 2)}v${word(k + 4)} `;
  }
  const clock = (form & 1) === 1, colour = (form & 2) === 2, wide = long - 20 - (clock ? 8 : 0) - (colour ? 6 : 0);
  if (items !== `6:20v2 ${clock ? '7:8v2 ' : ''}${colour ? '8:6v2 ' : ''}${wide ? `0:${wide}v2 ` : ''}` || wide > WIDEST || !chunk || chunk === FULL) wrong(`items ${items}`);
  const table = Number(v.getBigInt64(at, true)); if (table < at + 8 || table + 8 > size) wrong('cut off');
  const chunks = v.getUint32(table + 4, true); if (chunks !== Math.ceil(n / chunk) || chunks * (long + 4) > table) wrong('damaged head');
  return { n, from: at + 8, table, chunk, chunks, long, clock, colour, wide, scale: three(131), offset: three(155), most: three(179, 16), least: three(187, 16) };
}

// ---- the coder. All models lie in one array M, each at its own place, laid down anew for every chunk; C: the value read, and what is left of the range.
// All of this stands once for all files (it reads a third faster so than made for each): one file at a time.
const M = new Int32Array(540000 + 600 * WIDEST), C = new Uint32Array(2); let bytes = null, at = 0, top = 0;
function begin(o) { if (o + 4 > bytes.length) wrong('cut off'); C[0] = (bytes[o] << 24) | (bytes[o + 1] << 16) | (bytes[o + 2] << 8) | bytes[o + 3]; C[1] = FULL; at = o + 4; }
function refill() { let a = C[0], b = C[1]; do { a = (a << 8) | bytes[at++]; b <<= 8; } while (b >>> 0 < LEAST); C[0] = a; C[1] = b; }

/** A model of n signs: [n, signs until it learns, how many that are, all it has counted, shift of its table (0: none), where each begins (n), counted (n), table]. */
function model(n) {
  const m = top; let bits = 0; if (n > 16) for (bits = 3; n > 1 << (bits + 2);) bits++;
  M[m] = M[m + 2] = n; M[m + 3] = 0; M[m + 4] = bits && 15 - bits; M.fill(1, m + 5 + n, m + 5 + 2 * n); top += 5 + 2 * n + (bits ? (1 << bits) + 2 : 0);
  learn(m); M[m + 1] = M[m + 2] = (n + 6) >> 1; return m;
}
function learn(m) {
  const n = M[m], begins = m + 5, count = begins + n, near = count + n, shift = M[m + 4]; let all = M[m + 3] + M[m + 2], sum = 0, s = 0;
  if (all > 32768) { all = 0; for (let k = 0; k < n; k++) all += M[count + k] = (M[count + k] + 1) >> 1; }
  const share = Math.floor(0x80000000 / all); M[m + 3] = all;
  for (let k = 0; k < n; k++) { const b = (share * sum) >>> 16; M[begins + k] = b; sum += M[count + k]; if (shift) while (s < b >> shift) M[near + ++s] = k - 1; }
  if (shift) { M[near] = 0; for (const end = (1 << (15 - shift)) + 1; s < end;) M[near + ++s] = n - 1; }
  M[m + 1] = M[m + 2] = Math.min((5 * M[m + 2]) >> 2, (n + 6) << 3);
}
function sign(m) {
  const n = M[m], begins = m + 5, was = C[1], part = was >>> 15, place = (C[0] / part) >>> 0, shift = M[m + 4]; let a = 0, b = n;
  if (shift) { const t = begins + 2 * n + (place >>> shift); a = M[t]; b = M[t + 1] + 1; }
  while (b > a + 1) { const k = (a + b) >> 1; if (M[begins + k] > place) b = k; else a = k; }
  const low = Math.imul(M[begins + a], part) >>> 0; C[0] -= low; C[1] = (a === n - 1 ? was : Math.imul(M[begins + a + 1], part) >>> 0) - low; if (C[1] < LEAST) refill();
  M[begins + n + a]++; if (--M[m + 1] === 0) learn(m);
  return a;
}
/** A model of no and yes: [share of no in 8192, no counted, all counted, answers until it learns, how many that are]. */
function pair() { const m = top; top += 5; M[m] = 4096; M[m + 1] = 1; M[m + 2] = 2; M[m + 3] = M[m + 4] = 4; return m; }
function yes(m) {
  const no = Math.imul(M[m], C[1] >>> 13) >>> 0, is = C[0] >= no;
  if (is) { C[0] -= no; C[1] -= no; } else { C[1] = no; M[m + 1]++; } if (C[1] < LEAST) refill();
  if (--M[m + 3] === 0) {
    let all = M[m + 2] + M[m + 4], none = M[m + 1]; if (all > 8192) { all = (all + 1) >> 1; none = (none + 1) >> 1; if (none === all) all++; }
    M[m] = (none * Math.floor(0x80000000 / all)) >>> 18; M[m + 1] = none; M[m + 2] = all; M[m + 3] = M[m + 4] = Math.min((5 * M[m + 4]) >> 2, 64);
  }
  return is ? 1 : 0;
}
function plain(bits) { const part = C[1] >>> bits, got = (C[0] / part) >>> 0; if (got >= 1 << bits) wrong('damaged'); C[0] -= Math.imul(got, part) >>> 0; C[1] = part; if (part < LEAST) refill(); return got; }

/** A whole number by how far a guess was off: first how many bits that has, then which. [bits of the last one, a model for each number of bits (33), one for the bits in each context]. */
function guesser(bits, contexts) {
  const g = top; top += 34 + contexts; for (let i = 0; i < contexts; i++) M[g + 34 + i] = model(bits + 1);
  M[g + 1] = pair(); for (let i = 1; i <= bits; i++) M[g + 1 + i] = model(1 << Math.min(i, 8)); return g;
}
function number(g, guess, context) {
  const k = (M[g] = sign(M[g + 34 + context])); if (k === 0) return (guess + yes(M[g + 1])) | 0; if (k === 32) return (guess + SIGNED) | 0;
  let c = sign(M[g + 1 + k]); if (k > 8) c = (c << (k - 8)) | (k > 27 ? plain(16) | (plain(k - 24) << 16) : plain(k - 8));
  return (guess + (c >= 1 << (k - 1) ? c + 1 : c - ((1 << k) - 1))) | 0;
}

// ---- what is remembered of the points before
const own = new Int32Array(768), bright = new Uint16Array(16), heights = new Int32Array(8), hue = new Uint16Array(3), added = new Uint8Array(WIDEST);
/** One of 256 values by the value that was there before: a model for each, made when it is first needed. */
const after = (what, was) => sign((own[what + was] ||= model(256)));
/** The last five steps in x (96: in y) for each memory, in order; the sixth place says whether the largest or the smallest makes room for the next. */
const steps = new Int32Array(192);
function keep(w, step) {
  const middle = steps[w + 2]; let i;
  if (steps[w + 5]) { for (i = 4; i > 0 && steps[w + i - 1] > step; i--) steps[w + i] = steps[w + i - 1]; steps[w + 5] = step < middle ? 1 : 0; }
  else { for (i = 0; i < 4 && steps[w + i + 1] < step; i++) steps[w + i] = steps[w + i + 1]; steps[w + 5] = step <= middle ? 1 : 0; }
  steps[w + i] = step;
}
/** The clock. Up to four flights take turns, each with its last time (64 bits in two halves), its usual step, and how often another one came. */
const high = new Int32Array(4), low = new Uint32Array(4), usual = new Int32Array(4), odd = new Uint8Array(4), STILL = [511, 1, 512, 513, 514, 515]; let mTurns = 0, mStill = 0, gTime = 0, flight = 0, newest = 0;
function tick() {
  for (let hops = 0; hops < 4; hops++) {
    const u = usual[flight], s = u ? sign(mTurns) : STILL[sign(mStill)]; let d;
    if (s === 511) return; if (s > 512) { flight = (flight + s - 512) & 3; continue; }
    if (s === 512) { newest = (newest + 1) & 3; high[newest] = number(gTime, high[flight], 8); low[newest] = plain(16) | (plain(16) << 16); flight = newest; usual[flight] = odd[flight] = 0; return; }
    if (s === 1) { d = number(gTime, u, u ? 1 : 0); if (!u) usual[flight] = d; odd[flight] = 0; }
    else {
      d = number(gTime, Math.imul(s > 500 ? 500 - s : s, u), s === 0 ? 7 : s < 10 ? 2 : s < 500 ? 3 : s === 500 ? 4 : s < 510 ? 5 : 6);
      if ((s === 0 || s === 500 || s === 510) && ++odd[flight] > 3) { usual[flight] = d; odd[flight] = 0; }
    }
    const sum = low[flight] + d; high[flight] += Math.floor(sum / 4294967296); low[flight] = sum; return;
  }
  wrong('damaged');
}
let mHue = null;
const near = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
function paint() {
  const s = sign(mHue[0]), [r0, g0, b0] = hue, half = (i, bit, was) => (s & bit ? (was + sign(mHue[i])) & 255 : was), r = half(1, 1, r0 & 255) | (half(2, 2, r0 >> 8) << 8); let g = r, b = r;
  if (s & 64) for (let h = g = b = 0; h < 16; h += 8) {
    const d = ((r >> h) & 255) - ((r0 >> h) & 255), G = (g0 >> h) & 255, B = (b0 >> h) & 255, i = h >> 3, gh = s & (4 << i) ? (near(d + G) + sign(mHue[3 + i])) & 255 : G;
    g |= gh << h; b |= (s & (16 << i) ? (near((((d + gh - G) / 2) | 0) + B) + sign(mHue[5 + i])) & 255 : B) << h;
  }
  hue[0] = r; hue[1] = g; hue[2] = b;
}

export function readLaz(file) {
  const v = new DataView(file.buffer, file.byteOffset, file.byteLength), { n, from, table, chunk, chunks, long, clock, colour, wide, scale, offset, most, least } = readHead(v); bytes = file; top = 0;
  const ends = new Float64Array(chunks); begin(table + 8);
  for (let i = 0, g = guesser(32, 2), last = 0, end = from; i < chunks; i++) { last = number(g, last, 1); if (last < long + 4) wrong('damaged table'); ends[i] = end += last; }
  if (n && ends[chunks - 1] !== table) wrong('damaged table');

  const x = new Int32Array(n), y = new Int32Array(n), z = new Int32Array(n), light = new Uint16Array(n), back = new Uint8Array(n), kind = new Uint8Array(n), angle = new Int8Array(n), user = new Uint8Array(n), line = new Uint16Array(n);
  const time = clock ? new Float64Array(n) : null, halves = clock && new Uint32Array(time.buffer), rgb = colour ? new Uint16Array(3 * n) : null, more = wide ? new Uint8Array(wide * n) : null;
  for (let c = 0, i = 0, start = from; c < chunks; start = ends[c++]) {
    top = 0; for (const a of [own, bright, heights, steps, usual, odd]) a.fill(0); for (let w = 5; w < 192; w += 6) steps[w] = 1; flight = newest = 0;
    const mNew = model(64), gLight = guesser(16, 4), mAngle = [model(256), model(256)], gLine = guesser(16, 1), gX = guesser(32, 2), gY = guesser(32, 22), gZ = guesser(32, 20), mMore = Array.from({ length: wide }, () => model(256));
    if (clock) { mTurns = model(516); mStill = model(6); gTime = guesser(32, 9); } if (colour) mHue = [128, 256, 256, 256, 256, 256, 256].map(model);
    // The first point of a chunk lies there plain, every other one says what is new.
    let o = start + 20, X = v.getInt32(start, true), Y = v.getInt32(start + 4, true), Z = v.getInt32(start + 8, true), shine = v.getUint16(start + 12, true), [B, K, A, U] = file.subarray(start + 14, o), L = v.getUint16(start + 18, true);
    if (clock) { low[0] = v.getUint32(o, true); high[0] = v.getInt32(o + 4, true); o += 8; } if (colour) for (let k = 0; k < 3; k++, o += 2) hue[k] = v.getUint16(o, true); added.set(file.subarray(o, start + long)); begin(start + long);
    for (const first = i, end = Math.min(n, i + chunk); i < end; i++) {
      if (i > first) {
        const s = sign(mNew); if (s & 32) B = after(0, B);
        const of = (B >> 3) & 7, nr = B & 7, m = MEMORY[of * 8 + nr], one = of === 1 ? 1 : 0;
        if (s & 16) bright[m] = number(gLight, bright[m], Math.min(m, 3)); shine = bright[m];
        if (s & 8) K = after(256, K); if (s & 4) A = (A + sign(mAngle[(B >> 6) & 1])) & 255; if (s & 2) U = after(512, U); if (s & 1) L = number(gLine, L, 0) & 65535;
        const wx = 6 * m, dx = number(gX, steps[wx + 2], one); X = (X + dx) | 0; keep(wx, dx); let k = M[gX];
        const wy = 96 + wx, dy = number(gY, steps[wy + 2], one + (k < 20 ? k & 30 : 20)); Y = (Y + dy) | 0; keep(wy, dy); k = (k + M[gY]) >> 1;
        const l = Math.abs(of - nr); Z = heights[l] = number(gZ, heights[l], one + (k < 18 ? k & 30 : 18));
        if (clock) tick(); if (colour) paint(); for (let j = 0; j < wide; j++) added[j] += sign(mMore[j]);
      }
      x[i] = X; y[i] = Y; z[i] = Z; light[i] = shine; back[i] = B; kind[i] = K; angle[i] = A; user[i] = U; line[i] = L;
      if (clock) { halves[2 * i] = low[flight]; halves[2 * i + 1] = high[flight]; } if (colour) rgb.set(hue, 3 * i); for (let j = 0; j < wide; j++) more[wide * i + j] = added[j];
    }
    if (at !== ends[c]) wrong(at > ends[c] ? 'cut off' : 'damaged');
  }
  if (n) [x, y, z].forEach((a, k) => { // the plain points could be damaged without the coder noticing
    let lo = a[0], hi = a[0]; for (let i = 1; i < n; i++) { const w = a[i]; if (w < lo) lo = w; else if (w > hi) hi = w; }
    if (!(Math.abs(lo * scale[k] + offset[k] - least[k]) <= scale[k] && Math.abs(hi * scale[k] + offset[k] - most[k]) <= scale[k])) wrong('damaged');
  });
  bytes = null; return { n, scale, offset, x, y, z, light, back, kind, angle, user, line, time, rgb, more, wide };
}
