/**
 * The fall to Earth, drawn in a worker of its own on a canvas of its own, so that it runs even while the page has its hands full
 * with the world (FINISH_ARRIVAL). This function is the whole worker: worker-text.js writes it into the page as text together with
 * the shaders in `parts`, so it begins with the HTML and waits for no file. It may use nothing from outside itself.
 *
 * It is told: start { canvas, size, place, ms, ... }, card (the page's own first picture is on the glass: only now does it touch the card; what is
 * to be fetched is on its way since the start), p (true progress, 0..1), land (the first picture of the game), ready, jump.
 * It tells: alive, dive (and when the cloud will be white), white (the game may begin its own way out of the cloud), over, and ten times a second how high and how fast.
 *
 * The time plan: an entrance; a glide in space for as long as the game needs, never lower than FLOOR; a plunge that always takes the same time.
 */
export function fall(self, parts, streets, journey) {
  const { LAND, TOP, NX, NY, SKY, LIT, WAYS, PUFFS } = parts, { PI, sin, cos, tan, asin, acos, atan2, sqrt, exp, log, log2, min, max, abs, floor, round, hypot, ceil } = Math;
  const RAD = PI / 180, TAU = 2 * PI, PX = 256, EARTH_M = 6371000, FT = 3.28084, { D0, OVER, FOV, NX: NX0, NY: NY0 } = parts.START;
  const FLOOR = 350000 / FT / EARTH_M, IN = 3, DOWN = 1.75, WHITE = 0.3, TEAR = 1.15; // Earth radii; seconds: the entrance, down to the cloud, white, and until it has torn
  const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = (t) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); }, wrap = (a) => atan2(sin(a), cos(a)), mod = (v, n) => ((v % n) + n) % n;
  const keys = (list, x) => { let i = 1; while (i < list.length - 1 && list[i][0] < x) i++; const [a, b] = [list[i - 1], list[i]], t = clamp((x - a[0]) / (b[0] - a[0])); return mix(a[1], b[1], t * t * (3 - 2 * t)); };
  const post = (m) => self.postMessage(m);
  let gl = null, canvas = null, size = [2, 2], conf = null, held = false, parallel = null;

  // --- what is loaded -------------------------------------------------------------------------------------------------------------
  const esri = (z, x, y) => `https://server.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
  const nasa = (layer, tail) => (z, x, y) => `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${layer}/default/${tail(z, x, y)}`;
  const lamps = nasa('VIIRS_Black_Marble', (z, x, y) => `2016-01-01/GoogleMapsCompatible_Level8/${z}/${y}/${x}.png`);
  const seen = (eye) => nasa(`VIIRS_${eye}_CorrectedReflectance_TrueColor`, (z, x, y) => `${new Date(Date.now() - 30 * 36e5).toISOString().slice(0, 10)}/GoogleMapsCompatible_Level9/${z}/${y}/${x}.jpg`);
  const mercator = (lat) => { const s = sin(clamp(lat, -85, 85) * RAD); return 0.5 - log((1 + s) / (1 - s)) / (4 * PI); };
  const raw = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  const line = { nasa: 0, esri: 0, map: 0 }, most = { nasa: 28, esri: 11, map: 8 }, none = { land: [], sky: [], lit: [], street: [] };
  let queue = [], landed = [], round_ = 0, store = null, got = none, world = 0, atlas = null;

  async function blobOf(url, own) {
    if (own) { store ??= self.caches ? self.caches.open('fly-raster-v1').catch(() => null) : Promise.resolve(null); const kept = await (await store)?.match(url).catch(() => null); if (kept) return kept.blob(); }
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 9000);
    try {
      const r = await fetch(url, { mode: 'cors', signal: stop.signal, priority: 'high' }); if (!r.ok) throw new Error(String(r.status));
      const blob = await r.blob();
      if (own && blob.size > 4000) (await store)?.put(url, new Response(blob.slice(), { headers: { 'content-type': blob.type } })).catch(() => {}); // the ground of the game finds it there
      return blob;
    } finally { clearTimeout(timer); }
  }
  function pump() {
    for (let i = 0; i < queue.length; i++) {
      const job = queue[i], { who } = job; if (line[who] >= most[who]) continue;
      queue.splice(i--, 1); line[who]++; const mine = round_;
      (who === 'map' ? (atlas ??= fetch('https://tiles.openfreemap.org/planet').then((r) => r.json()).then((j) => j.tiles[0])).then((t) => blobOf(t.replace('{z}', job.window.z).replace('{x}', job.tx).replace('{y}', job.ty))).then((b) => b.arrayBuffer()) : blobOf(job.url, who === 'esri').then((b) => self.createImageBitmap(b, raw)))
        .then((image) => { if (mine === round_) landed.push({ job, image }); else image.close?.(); }, () => { if (mine === round_) { if ((job.tries = (job.tries ?? 0) + 1) < 3) queue.push(job); else landed.push({ job, image: null }); } })
        .finally(() => { line[who]--; pump(); });
    }
  }
  /**
   * Everything one falls through on the way to a place, nearest to the eye's need first: yesterday's Earth from space, the photographs of the
   * game under it, and by night the lamps and the streets, with hardly any land, for that lies in the dark.
   */
  function windows(place, last = TOP, skies = null) {
    round_++; queue = []; for (const l of landed) l.image?.close?.(); landed = [];
    const el = sunAt(place).el, noon = asin(sunAt({ lat: 90, lon: 0 }, Date.now()).el) / RAD, dark = el < -0.08, list = [];
    const window_ = (z, stack, layer, who, url, nx, ny, near, gx = 8, gy = 6, at = place) => {
      const n = 2 ** z, u = at.lon / 360 + 0.5, v = mercator(at.lat), x0 = round(u * n) - gx / 2, y0 = clamp(round(v * n) - gy / 2, 0, max(0, n - gy)), ax = u * n - x0, ay = v * n - y0, w = { z, stack, layer, x0, y0, hx: nx / 2 - 0.02, hy: ny / 2 - 0.02, left: 0, up: 0 };
      for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
        const dx = i + 0.5 - ax, dy = j + 0.5 - ay, tx = mod(x0 + i, n), ty = y0 + j; if (abs(i + 0.5 - gx / 2) > nx / 2 || abs(j + 0.5 - gy / 2) > ny / 2 || ty >= n) continue;
        if (hypot(dx, dy) * (360 / n) > 62) continue; // beyond the limb
        w.left++; list.push({ url: url?.(z, tx, ty), who, tx, ty, window: w, x: i, y: j, near: near + hypot(dx, dy) * 0.4 });
      }
      return w;
    }, no = (z) => ({ z, x0: 0, y0: 0, hx: 1, hy: 1, left: 1e6, up: 0 });
    const deepest = min(last, dark ? 11 : TOP), next = { land: [], sky: [], lit: [], street: [] };
    for (let z = LAND; z <= TOP; z++) next.land.push(z <= deepest ? window_(z, 'land', z - LAND, 'esri', esri, z < 10 ? 8 : 6, 4, dark ? 7 + (z - LAND) * 2 : 2.4 + (z - LAND) * 1.7, NX, NY) : no(z));
    if (skies) skies.forEach((s, i) => next.sky.push(Object.assign(window_(s.z, 'sky', i, 'nasa', seen('NOAA20'), 8, 6, s.near, 8, 6, s.at), { main: s.main }))); else SKY.forEach((z, i) => next.sky.push(conf.clouds === false || (i > 1 && dark) || (i === 1 && abs(place.lat - noon) > 62) ? no(z) : window_(z, 'sky', i, 'nasa', seen(i === 1 ? 'NOAA21' : 'NOAA20'), 8, 6, [0, 2.6, 0.7, 1.9, 3.4][i] + (dark ? 3 : 0))));
    LIT.forEach((z, i) => next.lit.push(el < 0.12 ? window_(z, 'lit', i, 'nasa', lamps, [8, 6, 4][i], 4, [0.2, 1, 2.4][i]) : no(z)));
    WAYS.forEach((z, i) => next.street.push(el < 0.04 ? window_(z, 'street', i, 'map', null, 4, 4, 3 + i * 1.5, 4, 4) : no(z)));
    dusk = max(dusk, el < 0.04 ? 2 : el < 0.12 ? 1 : 0); if (gl) lamplight();
    queue = list.sort((a, b) => a.near - b.near); return next;
  }
  let dusk = 0; // 1: there are lamps to be seen, 2: and streets
  function lamplight() { if (dusk) tex.lit ??= stack(2048, 1536, LIT.length, gl.R8); if (dusk > 1) { tex.street ??= stack(2048, 2048, WAYS.length, gl.R8, true); if (!programs.street) program('street', parts.STREET, parts.STREET_V); } }
  const top = { land: LAND - 1, lit: LIT[0] - 1, world: 0 };
  const stands = (list, z) => { for (const l of list) { if (l.left > 0) break; z = l.z; } return z; };

  function land() { // a few pictures a frame go to the card
    if (way && !way.turned) return;
    let paved = !programs.street?.u && !linked('street');
    for (let n = 0; n < 5 && landed.length; n++) {
      const k = landed.findIndex((l) => l.job.window.stack !== 'street' || !paved); if (k < 0) break; const { job, image } = landed.splice(k, 1)[0], w = job.window;
      if (!image && w.stack !== 'street') { w.left += 1000; continue; } // a hole: this zoom never counts
      if (w.stack === 'street') { paved = true; if (image) pave(w, job, streets(new Uint8Array(image))); } else {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex[w.stack]); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, job.x * PX, job.y * PX, w.layer, PX, PX, 1, w.stack === 'lit' ? gl.RED : gl.RGBA, gl.UNSIGNED_BYTE, image); image.close();
      }
      if (!--w.left && w.stack === 'street') { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex.street); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }
    }
  }
  /** The streets of a tile go into their window as light. */
  function pave(w, job, lines) {
    const g = linked('street'); if (!g || !lines.length) return; let r = tex.roller;
    if (!r) { r = tex.roller = { vao: gl.createVertexArray(), lines: gl.createBuffer(), into: gl.createFramebuffer() }; gl.bindVertexArray(r.vao); gl.bindBuffer(gl.ARRAY_BUFFER, r.lines); for (const [i, k, at] of [[0, 4, 0], [1, 1, 16]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, k, gl.FLOAT, false, 20, at); gl.vertexAttribDivisor(i, 1); } }
    gl.bindVertexArray(r.vao); gl.bindBuffer(gl.ARRAY_BUFFER, r.lines); gl.bufferData(gl.ARRAY_BUFFER, lines, gl.STREAM_DRAW); gl.bindFramebuffer(gl.FRAMEBUFFER, r.into); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex.street, 0, w.layer); gl.viewport(0, 0, 2048, 2048);
    if (!w.begun) { w.begun = true; gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.useProgram(g.p); gl.uniform4f(g.u.uTile, job.x * 512, job.y * 512, 512, w.layer === 2 ? 1 : 0); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lines.length / 5); gl.blendEquation(gl.FUNC_ADD); gl.bindVertexArray(tex.none); back();
  }

  // --- the card -------------------------------------------------------------------------------------------------------------------
  const tex = {}, programs = {};
  const bind = (t, unit = 0) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
  const FULL = '#version 300 es\nout vec2 p;void main(){p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}';
  function program(name, fs, vs = FULL) {
    const p = gl.createProgram(); for (const [kind, text] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); }
    gl.linkProgram(p); programs[name] = { p, u: null, asked: performance.now() };
  }
  function linked(name) { // never asked for before the driver says so: asking makes one wait
    const it = programs[name]; if (!it || it.bad) return null; if (it.u) return it; if (parallel && !gl.getProgramParameter(it.p, parallel.COMPLETION_STATUS_KHR)) return null;
    if (!gl.getProgramParameter(it.p, gl.LINK_STATUS)) { it.bad = true; post({ error: `${name}: ${gl.getProgramInfoLog(it.p)} ${gl.getAttachedShaders(it.p).map((s) => gl.getShaderInfoLog(s)).join(' ')}`.slice(0, 900) }); return null; }
    it.u = {}; for (let i = 0; i < gl.getProgramParameter(it.p, gl.ACTIVE_UNIFORMS); i++) { const a = gl.getActiveUniform(it.p, i).name; it.u[a.replace('[0]', '')] = gl.getUniformLocation(it.p, a); } it.ms = performance.now() - it.asked; return it;
  }
  function flat(w, h, internal, format, data, { wrapS = gl.CLAMP_TO_EDGE, wrapT = wrapS, mips = false, type = gl.UNSIGNED_BYTE } = {}) {
    const t = gl.createTexture(); bind(t); gl.texStorage2D(gl.TEXTURE_2D, mips ? floor(log2(max(w, h))) + 1 : 1, internal, w, h); if (data) { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, format, type, data); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); if (mips) gl.generateMipmap(gl.TEXTURE_2D); }
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, wrapS], [gl.TEXTURE_WRAP_T, wrapT]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t;
  }
  function stack(w, h, layers, internal, mips = false) { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, mips ? floor(log2(max(w, h))) + 1 : 1, internal, w, h, layers); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v); return t; }
  /** Four grains that repeat, each a sum of finer and finer ones. */
  function grain(n) {
    const out = new Uint8Array(n * n * 4); let r = 7919; const next = () => ((r = (r * 48271) % 2147483647) / 2147483647);
    for (let ch = 0; ch < 4; ch++) { const sum = new Float32Array(n * n); let amp = 0.5; for (let k = 8 + 4 * ch; k <= n / 2; k *= 2, amp *= 0.55) { const g = Float32Array.from({ length: k * k }, next), q = n / k; for (let y = 0; y < n; y++) { const fy = y / q, y0 = floor(fy), ty = fy - y0, b = ty * ty * (3 - 2 * ty), a0 = (y0 % k) * k, a1 = ((y0 + 1) % k) * k; for (let x = 0; x < n; x++) { const fx = x / q, x0 = floor(fx), tx = fx - x0, a = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % k, x2 = x0 % k; sum[y * n + x] += amp * (mix(mix(g[a0 + x2], g[a0 + x1], a), mix(g[a1 + x2], g[a1 + x1], a), b) - 0.5); } } } for (let i = 0; i < sum.length; i++) out[i * 4 + ch] = clamp(127.5 + sum[i] * 210, 0, 255); }
    return out;
  }

  // --- the way --------------------------------------------------------------------------------------------------------------------
  /** The sun over a place at a moment: how high, sine, and from where, radians from north. */
  function sunAt({ lat, lon }, ms = conf.ms) {
    const n = ms / 864e5 - 10957.5, g = ((357.528 + 0.9856003 * n) % 360) * RAD, l = ((280.46 + 0.9856474 * n) % 360 + 1.915 * sin(g) + 0.02 * sin(2 * g)) * RAD, e = 23.439 * RAD, decl = asin(sin(e) * sin(l)), ra = atan2(cos(e) * sin(l), cos(l)), H = (((18.697374558 + 24.06570982441908 * n) % 24) * 15 + lon) * RAD - ra, p = lat * RAD;
    const x = -cos(decl) * sin(H), y = cos(p) * sin(decl) - sin(p) * cos(decl) * cos(H), z = sin(p) * sin(decl) + cos(p) * cos(decl) * cos(H); return { v: [x, y, z], el: z, az: atan2(x, y) };
  }
  const run = { s: 0, v: 0, p: 0, t: 0, ready: null, end: null, over: false }, cam = { eye: [0, 0, 1], m: new Float32Array(9), lens: [1, 1, 0, 0] };
  const ways = { from: 0, to: 0 };
  const over = ({ lat, lon }) => [cos(lat * RAD) * cos(lon * RAD), cos(lat * RAD) * sin(lon * RAD), sin(lat * RAD)];
  let way = null, deep = 0, trip = null;
  /** Where the way ends. By night higher, for the lamps are known to half a kilometre and no finer: there one goes into the cloud at fourteen kilometres. deep: how much of a night it is. */
  const far = () => 1 + 3.7 * deep, D1 = () => (5200 * far()) / EARTH_M;
  /** Another place, while one falls: up as far as the way is long, over the curve and down again. The old windows are let go out of focus before the new ones come. */
  function go(place) {
    const a = over(conf.place), b = over(place), arc = acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)); if (run.ready != null && !run.over) run.ready = null;
    void glow(place); if (arc < 1e-3) { conf.place = place; way = null; ways.to = (place.heading ?? 0) * RAD; return; }
    way = { a, b, arc, place, t: 0, T: clamp(1.7 + arc * 1.1, 1.7, 3.6), turned: false, head: ways.to, next: windows(place), high: clamp(log(clamp(arc * 1.15, 0.004, 0.5) / D0) / log(D1() / D0)) }; pump();
  }
  function along(dt) {
    way.t += dt; const x = ease(way.t / way.T), k = sin(way.arc), p = way.a.map((v, i) => (v * sin((1 - x) * way.arc) + way.b[i] * sin(x * way.arc)) / k); conf.place = { ...way.place, lat: asin(clamp(p[2], -1, 1)) / RAD, lon: atan2(p[1], p[0]) / RAD }; ways.to = way.head + wrap((way.place.heading ?? 0) * RAD - way.head) * x;
    if (!way.turned) { top.land = max(LAND - 1, top.land - dt * 11); top.lit = max(LIT[0] - 1, top.lit - dt * 11); let gone = 0; for (const w of [...got.sky, ...got.street]) gone = max(gone, w.up = max(0, w.up - dt * 2.4)); if (x > 0.4 && top.land <= LAND - 1 && !gone) { got = way.next; way.turned = true; } }
    if (way.t >= way.T && way.turned) { conf.place = way.place; way = null; }
  }
  /** The sun as one sees it: in the first seconds it comes up over the edge, ahead and to the right, and its light runs along the curve. */
  function light() {
    const sun = sunAt(conf.place), late = conf.still || conf.kind === 'jump' ? 0 : 1 - ease((run.t - 0.1) / 2.6); if (!late) return sun; const el = asin(sun.el) - 50 * RAD * late, az = sun.az + 35 * RAD * late; return { v: [cos(el) * sin(az), cos(el) * cos(az), sin(el)], el: sin(el), az };
  }
  /** At s, with the horizon so many degrees over the place: how far from it the eye hangs, how steeply it looks down on it, how high it is. */
  function hang(s, above) { const d = exp(mix(log(D0), log(D1()), s)), up = (e) => hypot(d * cos(e), 1 + d * sin(e)) - 1; let e = 38 * RAD; for (let i = 0; i < 6; i++) e = above * RAD + acos(1 / (1 + up(e))) - atan2(d * cos(e), 1 + d * sin(e)); return { d, e, high: up(e) }; }
  const above = (s) => keys([[0, OVER], [0.3, 13], [0.6, 16]], s), dived = () => run.end?.x ?? 0;
  /** As far down as one glides. */
  function low() { const k = D1(); if (run.lowOf !== k) { run.lowOf = k; let a = 0, b = 1; for (let i = 0; i < 20; i++) { const m = (a + b) / 2; if (hang(m, above(m)).high > FLOOR) a = m; else b = m; } run.low = a; } return run.low; }
  /** Where the eye hangs at s. In the plunge it goes over the top, looks down, rolls into the bearing of the game's first picture and pulls up into the cloud. */
  function aim(s) {
    const first = sunAt(conf.place); deep = 1 - ease((first.el + 0.13) / 0.1); ways.from = first.az - mix(34, 58, clamp((first.el + 0.1) / 0.2)) * RAD; const { end } = run, x = dived(); let { d, e } = hang(s, above(s));
    let psi = ways.from + (run.side ?? 0), fov = FOV, nx = keys([[0, NX0], [0.5, 0.5]], s), ny = keys([[0, NY0], [0.4, -0.12]], s), roll = conf.still ? 0 : cam.roll ?? 0;
    if (trip && !end) ({ d, e, psi, fov, nx, ny } = trip.pose({ d, e, psi, fov, nx, ny }));
    if (end) { const k = ease(x); e = min(keys([[0, end.e], [0.46, 1.24], [1, 33 * RAD]], x), asin(clamp(((1 + end.high * (1 - 0.2 * k)) ** 2 - 1 - d * d) / (2 * d), 0.01, 1))); /* it never climbs */ psi = end.psi + end.turn * ease((x - 0.05) / 0.87); roll += end.bank * sin(PI * x) ** 2; fov = keys([[0, FOV], [0.55, 49], [1, 46]], x); nx = mix(end.nx, 0.4, k); ny = mix(end.ny, -0.05, k); }
    const f = [sin(psi), cos(psi), 0], r = [cos(psi), -sin(psi), 0], back = [-f[0] * cos(e), -f[1] * cos(e), sin(e)], up = [f[0] * sin(e), f[1] * sin(e), cos(e)], cr = cos(roll), sr = sin(roll);
    const R = r.map((x, i) => x * cr + up[i] * sr), U = up.map((x, i) => x * cr - r[i] * sr), h = tan(((fov + (conf.still ? 0 : 16 * min(run.v, 0.34))) * RAD) / 2);
    cam.eye = back.map((x) => x * d); cam.m.set([...R, ...U, ...back]); cam.lens = [(h * size[0]) / size[1], h, (-nx * size[1]) / size[0], -ny]; Object.assign(cam, { d, e, psi, nx, ny }); cam.high = hypot(d * cos(e), 1 + d * sin(e)) - 1; cam.px = (2 * h) / size[1]; if (s < 1) run.lastFt = run.ft = cam.high * EARTH_M * FT;
  }
  /** One leans into the turn on the way down, as an aircraft does. */
  function lean(dt) { const rate = cam.was == null || !dt ? 0 : wrap(cam.psi - cam.was) / dt; cam.was = cam.psi; if (dt) cam.roll = mix(cam.roll ?? 0, clamp(-0.55 * rate, -0.2, 0.2) * (1 - ease((dived() - 0.6) / 0.35)), 1 - exp(-dt / 0.45)); }
  /** How far down the pictures that have come allow: a texel over three pixels at most. */
  const allowed = () => { const fine = deep > 0.5 ? max(stands(got.lit, 3) + 2, stands(got.street, 4) + 1) : max(stands(got.land, 0), stands(got.sky.filter((w) => w.main ?? w.layer !== 1), 3.6)); return clamp(log((TAU * cos(conf.place.lat * RAD)) / 2 ** fine / PX / (3 * (cam.px ?? 5e-4)) / D0) / log(D1() / D0)); };
  function advance(dt) {
    run.t += dt; if (ways.goal != null && !way) ways.to += wrap(ways.goal - ways.to) * (1 - exp(-dt / 0.7)); run.fly = (run.fly ?? 0) + dt * (0.2 + 2.6 * run.v); const { s, v } = run; if (way) along(dt); if (conf.still || run.hop) return;
    if (trip) { trip.step(dt); if (!run.end) { if (run.ready == null || !trip.near() || !calm(dt)) return; dive(); } }
    if (run.ready != null && !way && !run.end && calm(dt)) dive();
    if (run.end) { const x = (run.end.t += dt) / DOWN, next = depth(x); run.end.x = clamp(x); run.v = (next - s) / max(dt, 1e-3); run.s = next; return; }
    // The nearer to the floor, the more it goes round the place instead of down: so it never stands still and never runs out.
    const up = way && way.t < way.T * 0.62, l = low(), goal = up ? way.high : min(l * (1 - exp(-run.t / 20 - 2.2 * run.p)), allowed()), w = up ? 2.2 : 0.95, creep = up ? -0.55 : 0.002 * max(0, 1 - s / l);
    run.v = clamp(v + (w * w * (goal - s) - 2 * w * v) * dt, creep, 0.34); run.s = min(s + run.v * dt, max(s, l)); run.side = (run.side ?? 0) + (run.aside ??= wrap(ways.to - ways.from) > 0 ? -1 : 1) * mix(0.006, 0.04, ease(s / l)) * min(1, run.t / 2.5) * dt;
  }
  /** Falling at once, then by equal factors in equal times: s at so much of the plunge. */
  const depth = (x) => { const { s, v } = run.end, q = 0.3, fall_ = x < q ? (x * x) / (2 * q - q * q) : (x - q / 2) / (1 - q / 2); return x >= 1 ? 1 : min(0.9999, s + (1 - s) * fall_ + v * DOWN * x * (1 - x) ** 3); };
  /** The entrance is over, and the last pictures came evenly: whatever keeps the card busy has done it now and not in the cloud. For a second and a half at most. */
  function calm(dt) { if (run.t < (trip ? 2 : IN) || (run.shipAt != null && run.t - run.shipAt < 2.9)) return false; run.waits = (run.waits ?? 0) + dt; const g = gaps.slice(-5).sort((a, b) => a - b); return run.waits > 1.5 || g.length < 5 || g[4] <= max(2 * g[2], 40); }
  function dive() {
    if (ways.goal != null) ways.to = ways.goal; const rest = wrap(ways.to - cam.psi), side = rest < 0 ? -1 : 1, turn = side * min(abs(rest), 110 * RAD), at = performance.timeOrigin + performance.now();
    run.end = { s: run.s, v: run.v, t: 0, x: 0, e: cam.e, high: cam.high, psi: cam.psi, nx: cam.nx, ny: cam.ny, side, turn, bank: -side * max(0, 40 * RAD - abs(rest)) }; ways.goal = null; ways.to = cam.psi + turn; post({ dive: at, cloud: at + DOWN * 1000 }); // the white hides what is left of the turn
  }

  // --- the picture ----------------------------------------------------------------------------------------------------------------
  function draw(dt) {
    fit(); aim(run.s); lean(dt); const whole = linked('earth'), g = whole ?? linked('first'); if (!g) return false; if (whole && programs.first) { gl.deleteProgram(programs.first.p); delete programs.first; }
    const near = (goal, now, rate) => (goal > now ? min(goal, now + rate * dt * (1 + 0.8 * (goal - now))) : goal);
    if (whole && (!way || way.turned)) { top.land = near(stands(got.land, LAND - 1), top.land, 2.4); top.lit = near(stands(got.lit, LIT[0] - 1), top.lit, 2.4); for (const w of [...got.sky, ...got.street]) if (w.left <= 0) w.up = min(1, w.up + dt / 0.9); } if (world) top.world = min(1, top.world + dt / 0.45);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, size[0], size[1]); gl.useProgram(g.p); gl.disable(gl.BLEND);
    [tex.world, tex.night, tex.grain].forEach((t, i) => bind(t, 1 + i)); [tex.land, tex.sky, tex.lit, tex.street].forEach((t, i) => { gl.activeTexture(gl.TEXTURE4 + i); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t ?? tex.empty); });
    ['uWorld', 'uNight', 'uGrain', 'uLand', 'uSky', 'uLit', 'uStreet'].forEach((n, i) => gl.uniform1i(g.u[n], i + 1));
    const { lat, lon } = conf.place, sun = light(), km = cam.high * 6371;
    gl.uniform3fv(g.u.uEye, cam.eye); gl.uniform3fv(g.u.uSun, sun.v); gl.uniformMatrix3fv(g.u.uCam, false, cam.m); gl.uniform4fv(g.u.uLens, cam.lens); gl.uniform4f(g.u.uAt, sin(lat * RAD), cos(lat * RAD), lon / 360 + 0.5, mercator(lat));
    const spot = (w, c, e) => { const n = 2 ** w.z; return [mod((lon / 360 + 0.5) * n - w.x0 + n / 2, n) - n / 2, mercator(lat) * n - w.y0, c, e]; }, list = (name, of) => gl.uniform4fv(g.u[name], new Float32Array(of.flat()));
    list('uWin', got.land.map((w) => spot(w, w.hx, w.hy))); list('uDark', got.lit.map((w) => spot(w, w.hx, w.hy))); list('uDay', got.sky.map((w) => spot(w, w.up, w.z))); list('uWay', got.street.map((w) => { const [x, y] = spot(w); return [x / 4, y / 4, 2 ** w.z / 4, w.up]; }));
    gl.uniform4f(g.u.uTop, top.land, top.lit, top.world, trip && !trip.air ? trip.clouds : ease(log(km / 115) / log(7)));
    gl.uniform4f(g.u.uTone, trip ? trip.bright(sun.el) : 1 + 1.0 * exp(-(((sun.el - 0.03) / 0.30) ** 2)) * ease((run.s - 0.05) / 0.45), conf.words === false ? 0 : POOL, clamp(1 - log(km / 12) / log(40)), (run.t * 61) % 97); gl.uniform1f(g.u.uPx, cam.px); if (g.u.uMag) gl.uniform4fv(g.u.uMag, trip?.pole() ?? [0, 0, 1, 0]);
    const k = 1 / max(sun.v[2], 0.24), season = sunAt({ lat: 90, lon: 0 }, Date.now()).el; list('uShade', puffs().map(([x, y, z, r]) => [x - sun.v[0] * k * z, y - sun.v[1] * k * z, r, 0])); gl.uniform4f(g.u.uSeason, season, sqrt(1 - season * season), PUFFS, trip ? 0 : 0.55 * heaped() * ease(sun.el / 0.12)); if (g.u.uDeck) { gl.uniform2f(g.u.uDeck, trip?.deck ?? 0, trip?.cover ?? 0); gl.uniform3fv(g.u.uAlong, trip?.along() ?? [0, 0, 1]); }
    gl.bindVertexArray(tex.none); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const first = !warm && run.t > IN + 1 && tex.noise && linked('cloud') && linked('veil'); if (first) warm = true;
    if (trip?.deck && tex.noise) deck(sun); if (!trip && (heaped() || first) && tex.noise) cloud(sun); ring(); trip?.words(dt); if (tex.craft) craft(sun);
    veil(max(first ? 0.002 : 0, trip && run.end ? 0.42 * sin(PI * clamp((dived() - 0.08) / 0.46)) : 0, ease((dived() - (trip ? 0.8 : 0.84)) / 0.15), run.up != null ? 1 - ease((run.up - 1.05) / 0.6) : 0), sun); height(dt, 1); return true;
  }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = hypot(...a); return a.map((x) => x / l); }, seenFrom = (v) => [0, 3, 6].map((i) => cam.m[i] * v[0] + cam.m[i + 1] * v[1] + cam.m[i + 2] * v[2]);
  /** A place on the screen, in half heights from its middle, as clip space; and boxes there. */
  const clipX = (x) => (x * size[1]) / size[0];
  function box(x, y, w, h, kind, ink, map, uv = [0, 0, 1, 1]) {
    const g = linked('box'); if (!g) return; gl.useProgram(g.p); if (map) bind(map); gl.uniform1i(g.u.uMap, 0); gl.uniform4f(g.u.uBox, clipX(x), y, clipX(w), h); gl.uniform4fv(g.u.uKind, kind); gl.uniform4fv(g.u.uInk, ink); gl.uniform4fv(g.u.uUv, uv); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  const shot = (shape, w, h, samples) => { // room to draw a part of the picture in, kept as long as its size fits
    let r = tex[shape]; if (r && r.w === w && r.h === h) return r; if (r) { for (const f of [r.into, r.out]) gl.deleteFramebuffer(f); gl.deleteTexture(r.map); for (const b of r.buffers) gl.deleteRenderbuffer(b); }
    r = tex[shape] = { w, h, into: gl.createFramebuffer(), out: gl.createFramebuffer(), map: flat(w, h, gl.RGBA8), buffers: [] }; const paint = (format, at) => { const b = gl.createRenderbuffer(); r.buffers.push(b); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, b); };
    gl.bindFramebuffer(gl.FRAMEBUFFER, r.out); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, r.map, 0); if (samples) { gl.bindFramebuffer(gl.FRAMEBUFFER, r.into); paint(gl.RGBA8, gl.COLOR_ATTACHMENT0); paint(gl.DEPTH_COMPONENT16, gl.DEPTH_ATTACHMENT); } return r;
  };
  const back = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, size[0], size[1]); };
  function mesh(bytes) {
    const [n, m] = new Uint32Array(bytes, 0, 2), [one, span, length] = new Float32Array(bytes, 8, 3), vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(bytes, 20, n * 20), gl.STATIC_DRAW);
    [[3, gl.SHORT, 0], [4, gl.BYTE, 8], [2, gl.UNSIGNED_SHORT, 12], [4, gl.UNSIGNED_BYTE, 16]].forEach(([k, type, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, k, type, true, 20, at); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(bytes, 20 + n * 20, m * 2), gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, count: m, one, span, length };
  }
  /** One's own aircraft overtakes from below, close and large, stands for a second before the blue edge, rolls over it and goes down toward the place; it leads the plunge, and at the cloud it stands as the game will show it. Seconds, then x, y and how large. */
  const PATH = [[0, 2.75, -2.5, 2.2], [0.6, 2.3, -0.95, 1.3], [1.2, 1.82, -0.1, 0.9], [1.9, 1.45, 0.3, 0.68], [2.6, 1.04, 0.36, 0.48], [3.3, 0.72, 0.06, 0.32], [4.1, 0.66, -0.24, 0.25], [5, 0.72, -0.32, 0.24]], NIMBLE = ['vector', 'f35', 'mustang', 'talon', 'dart', 'umbra', 'bane', 'shrike'];
  function flown(t) {
    let i = 0; while (i < PATH.length - 2 && PATH[i + 1][0] < t) i++; const a = PATH[i], b = PATH[i + 1], T = b[0] - a[0], x = clamp((t - a[0]) / T), x2 = x * x, x3 = x2 * x, slope = (j, k) => ((PATH[j + 1][k] - PATH[j - 1][k]) / (PATH[j + 1][0] - PATH[j - 1][0])) * T;
    return [1, 2, 3].map((k) => (2 * x3 - 3 * x2 + 1) * a[k] + (x3 - 2 * x2 + x) * (i ? slope(i, k) : b[k] - a[k]) + (3 * x2 - 2 * x3) * b[k] + (x3 - x2) * (i + 1 < PATH.length - 1 ? slope(i + 1, k) : 0));
  }
  function craft(sun) {
    const g = linked('craft'); if (!g) return; run.shipAt ??= run.end ? run.t - 99 : run.t; const it = tex.craft, dv = dived(), { t } = run, c = conf.still ? 99 : t - run.shipAt, last = ease((dv - 0.25) / 0.7), h = cam.lens[1], sway = conf.still ? 0 : 1 - 0.5 * last, l = conf.land ?? {};
    const [x0, y0, size0] = flown(c), a = flown(c - 0.12), b = flown(c + 0.12), vx = (b[0] - a[0]) / 0.24, vy = (b[1] - a[1]) / 0.24, turns = (b[0] - 2 * x0 + a[0]) / 0.0144;
    const x = mix(x0, l.nx ?? 0.685, last) + 0.012 * sway * sin(t * 0.43), y = mix(y0, l.ny ?? -0.34, last) + 0.010 * sway * sin(t * 0.71 + 1), fill = mix(size0, l.fill ?? 0.26, last), wide = max(it.span, 0.72 * it.length), dist = wide / (2 * fill * h), nx = cam.lens[2] * -size[0] / size[1], ny = -cam.lens[3], q = [(x - nx) * h, (y - ny) * h];
    // How the game shows it: from so far aside and above, level but for its bank; the same three turns in the order used here.
    const P = (l.el ?? 8) * RAD + atan2(q[1], 1), Y = -(l.az ?? 18) * RAD - atan2(q[0], 1), B = -(l.bank ?? 0) * RAD, end = [atan2(sin(Y), cos(P) * cos(Y)), asin(sin(P) * cos(Y)), atan2(cos(P) * sin(B) + sin(P) * sin(Y) * cos(B), cos(P) * cos(B) - sin(P) * sin(Y) * sin(B))];
    const quick = NIMBLE.includes(conf.craft), over_ = sin(PI * clamp(dv / 0.6)) ** 2, lead = -(run.end?.side ?? 1); // nose over first, and round in the sense of the turn
    const yaw = mix((6 + clamp(-24 * vx, -50, 50)) * RAD, end[0], last), pitch = mix((9 + clamp(18 * vy, -36, 32)) * RAD, end[1], last) - 0.75 * over_ + 0.012 * sway * sin(t * 0.9);
    const roll = mix((clamp(-11 * turns, -72, 72) + (quick && c < 3.4 ? 360 * ease((c - 1.5) / 1.8) : 0)) * RAD, end[2], last) + lead * (quick ? TAU * ease((dv - 0.04) / 0.8) : 0.9 * over_) + 0.035 * sway * sin(t * 0.57 + 2) + 1.4 * (cam.roll ?? 0) * (1 - last);
    const half = (0.62 * hypot(it.span, it.length)) / dist, px = [192, 288, 448, 704, 1024].find((n) => n >= (half / h) * size[1]) ?? 1024, r = shot('craftRoom', px, px, 4);
    const cy = cos(yaw), sy = sin(yaw), cp = cos(pitch), sp = sin(pitch), cr = cos(roll), sr = sin(roll); // Ry Rx Rz, columns
    const turn = [cy * cr + sy * sp * sr, cp * sr, -sy * cr + cy * sp * sr, -cy * sr + sy * sp * cr, cp * cr, sy * sr + cy * sp * cr, sy * cp, -sp, cy * cp];
    const up = unit([cam.eye[0], cam.eye[1], cam.eye[2] + 1]), over = asin(clamp(dot(up, sun.v), -1, 1)) + acos(1 / (1 + cam.high)), lit = ease((over + 0.015) / 0.13), day = (trip ? 1.5 : 1) * ease((sun.el + 0.12) / 0.3), air = clamp(1 - log(max(cam.high * 6371, 1) / 9) / log(12)), red = clamp(over / 0.4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, r.into); gl.viewport(0, 0, px, px); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(g.p); bind(tex.skin); gl.uniform1i(g.u.uSkin, 0);
    gl.uniformMatrix3fv(g.u.uTurn, false, turn); gl.uniform3f(g.u.uPlace, q[0] * dist, q[1] * dist, -dist); gl.uniform4f(g.u.uCrop, q[0], q[1], half, max(it.span, it.length)); gl.uniform1f(g.u.uUnit, it.one); gl.uniform3fv(g.u.uSun, seenFrom(sun.v)); gl.uniform3fv(g.u.uUp, seenFrom(up));
    // Sun, sky and ground as they fall on it: white and hard in space, the pale light of the Earth on its belly; toward the cloud the game's own.
    const town = (trip?.lit ?? 1) * deep * (0.35 + 0.65 * (conf.town ?? 0.4)), own = l.light, k = 0.62, lamp = (space, there) => space.map((v, i) => (there ? mix(v, there[i] * k, last) : v));
    gl.uniform3fv(g.u.uLight, lamp([3.6 * lit * mix(1.15, 1, red), 3.6 * lit * mix(0.45, 0.96, red), 3.6 * lit * mix(0.16, 0.9, red)], own?.sun)); gl.uniform3fv(g.u.uAbove, lamp([0.012 + 0.26 * air * day + 0.045 * deep, 0.015 + 0.34 * air * day + 0.058 * deep, 0.024 + 0.48 * air * day + 0.085 * deep], own?.sky));
    gl.uniform3fv(g.u.uBelow, lamp([0.012 + 0.19 * day + 0.17 * town, 0.016 + 0.22 * day + 0.105 * town, 0.026 + 0.28 * day + 0.05 * town], own?.ground)); gl.uniform3f(g.u.uRim, 0.14 * day * (1 - last), 0.26 * day * (1 - last) + 0.006, 0.46 * day * (1 - last) + 0.015);
    gl.bindVertexArray(it.vao); gl.drawElements(gl.TRIANGLES, it.count, gl.UNSIGNED_SHORT, 0); gl.bindVertexArray(tex.none); gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, r.into); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, r.out); gl.blitFramebuffer(0, 0, px, px, 0, 0, px, px, gl.COLOR_BUFFER_BIT, gl.NEAREST); back(); gl.enable(gl.BLEND);
    box(x, y, half / h, half / h, [0, 0, 0, 0], [1, 1, 1, 1], r.map);
  }
  /** The clouds over the place. The first lies where the eye will be when the world is ready, so the fall ends in the middle of it; the others stand round it, away from the words: forward, right and up from it in kilometres, and how large. */
  const cloudAt = () => { const k = far(), d = D1() * 6371, e = 33 * RAD, f = [sin(ways.to), cos(ways.to)]; return [f[0] * (0.5 * k - d * cos(e)), f[1] * (0.5 * k - d * cos(e)), d * sin(e) - 0.32 * k]; };
  const HEAPS = [[0, 0, 0, 1.72], [2.6, 4.6, -0.1, 1.05], [-1.2, 7.4, 0.05, 1.5], [7.5, 1.6, -0.15, 0.85], [6.2, 9.8, 0, 1.25], [12.5, 5.2, 0.1, 1.6], [10.5, -6.5, -0.1, 1.1], [17, 12.5, 0, 1.9], [19, -2.5, 0.1, 1.4]];
  let warm = false;
  const heaped = () => ease((dived() - 0.12) / 0.3); // they stand over the place only once one falls into them
  const puffs = () => { const k = far(), [x, y, z] = cloudAt(), a = sin(ways.to), b = cos(ways.to); return HEAPS.map(([f, r, u, big]) => [x + (a * f + b * r) * k, y + (b * f - a * r) * k, z + u * k, big * k]); };
  function cloud(sun) {
    const g = linked('cloud'); if (!g) return; const km = cam.eye.map((x) => x * 6371), w = ceil(size[0] / 2), h = ceil(size[1] / 2), r = shot('cloudRoom', w, h, 0), { lat, lon } = conf.place;
    const el = sun.el, day = ease((el + 0.10) / 0.30), low = 1 - ease((el - 0.02) / 0.30), heaps = puffs().map((p, i) => ({ p, seed: 0.13 + 0.37 * i, off: hypot(p[0] - km[0], p[1] - km[1], p[2] - km[2]) - p[3] })).sort((a, b) => a.off - b.off);
    gl.bindFramebuffer(gl.FRAMEBUFFER, r.out); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.useProgram(g.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, tex.noise); gl.uniform1i(g.u.uNoise, 0); bind(tex.night, 2); gl.uniform1i(g.u.uNight, 2);
    gl.uniform3fv(g.u.uFrom, km); gl.uniform4fv(g.u.uBall, heaps.flatMap((o) => o.p)); gl.uniform1fv(g.u.uSeed, heaps.map((o) => o.seed)); gl.uniform1i(g.u.uBalls, PUFFS); gl.uniform4f(g.u.uAt, sin(lat * RAD), cos(lat * RAD), lon / 360 + 0.5, mercator(lat));
    gl.uniformMatrix3fv(g.u.uCam, false, cam.m); gl.uniform4fv(g.u.uLens, cam.lens); gl.uniform3fv(g.u.uSun, sun.v); gl.uniform1f(g.u.uTime, run.t); gl.uniform1f(g.u.uFar, 95 * far()); gl.uniform3f(g.u.uHaze, 0.012 + 0.24 * day, 0.018 + 0.33 * day, 0.034 + 0.50 * day);
    gl.uniform3f(g.u.uSunlight, 1.75 * day * mix(1, 1.15, low), 1.75 * day * mix(0.97, 0.62, low), 1.75 * day * mix(0.92, 0.36, low)); gl.uniform3f(g.u.uSky, 0.30 * day + 0.034, 0.39 * day + 0.044, 0.56 * day + 0.072); gl.uniform3f(g.u.uGround, 0.18 * day + 0.012, 0.20 * day + 0.014, 0.25 * day + 0.022); gl.uniform3f(g.u.uTown, 1.7 * deep, 0.92 * deep, 0.38 * deep);
    gl.drawArrays(gl.TRIANGLES, 0, 3); back(); gl.enable(gl.BLEND); box(0, 0, size[0] / size[1], 1, [0, 0, 0, 0], [1, 1, 1, heaped()], r.map);
  }
  /** On a short way: the clouds one flies over, at half size as those over the place; they part as one goes down. */
  function deck(sun) {
    const g = linked('deck'), much = trip.deck; if (!g || much <= 0) return; const w = ceil(size[0] / 2), h = ceil(size[1] / 2), r = shot('deckRoom', w, h, 0), el = sun.el, day = ease((el + 0.1) / 0.3), low = 1 - ease((el - 0.02) / 0.3), night = 1 - ease((el + 0.14) / 0.12), moon = unit([-sun.v[0], -sun.v[1], max(0.42, -sun.v[2])]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, r.out); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.useProgram(g.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, tex.noise); gl.uniform1i(g.u.uNoise, 0); bind(tex.grain, 2); gl.uniform1i(g.u.uGrain, 2);
    gl.uniform3fv(g.u.uFrom, cam.eye.map((x) => x * 6371)); gl.uniform3fv(g.u.uAlong, trip.along()); gl.uniformMatrix3fv(g.u.uCam, false, cam.m); gl.uniform4fv(g.u.uLens, cam.lens); gl.uniform1f(g.u.uTime, run.t); gl.uniform1f(g.u.uCover, trip.cover);
    const lamp = [2.3 * day * mix(1, 1.25, low), 2.3 * day * mix(0.95, 0.62, low), 2.3 * day * mix(0.86, 0.30, low)], silver = [0.085, 0.115, 0.17]; gl.uniform3fv(g.u.uSun, night > 0.5 ? moon : unit([sun.v[0], sun.v[1], max(sun.v[2], 0.03)])); gl.uniform3fv(g.u.uSunlight, lamp.map((v, i) => mix(v, silver[i], night)));
    gl.uniform3f(g.u.uSky, 0.125 * day + 0.012, 0.19 * day + 0.017, 0.36 * day + 0.030); gl.uniform3f(g.u.uGround, 0.10 * day + 0.004, 0.12 * day + 0.005, 0.16 * day + 0.009); gl.uniform3f(g.u.uHaze, 0.014 + mix(0.30, 0.46, low) * day, 0.019 + mix(0.42, 0.36, low) * day, 0.034 + mix(0.62, 0.36, low) * day);
    gl.drawArrays(gl.TRIANGLES, 0, 3); back(); gl.enable(gl.BLEND); box(0, 0, size[0] / size[1], 1, [0, 0, 0, 0], [1, 1, 1, much], r.map);
  }
  function veil(much, sun) {
    if (!(much > 0.001)) return; const g = linked('veil'); if (!g) return; const day = ease((sun.el + 0.12) / 0.34), low = day * (1 - ease((sun.el - 0.04) / 0.26)), town = deep * (conf.town ?? 0.4), top_ = [[0.052, 0.95, 0.98, 0.13], [0.060, 0.965, 0.905, 0.115], [0.084, 0.98, 0.83, 0.125]].map(([n, d, e, w]) => mix(mix(n, d, day), e, low) + w * town);
    gl.useProgram(g.p); bind(tex.grain); gl.uniform1i(g.u.uGrain, 0); gl.uniform4f(g.u.uVeil, much, run.fly ?? 0, size[0] / size[1], parts.NIGHT ? 7 * deep : 0); gl.uniform2f(g.u.uAim, -cam.lens[2], -cam.lens[3]);
    if (parts.NIGHT && deep > 0) { const [own, warm_] = parts.NIGHT; gl.uniform3fv(g.u.uWhite, top_.map((v, i) => mix(v, own[i], deep))); gl.uniform3fv(g.u.uFloor, top_.map((v, i) => mix(v, own[i] * 0.8 + warm_[i] * (conf.town ?? 0.4), deep))); } else gl.uniform3fv(g.u.uWhite, top_), gl.uniform3f(g.u.uFloor, top_[0] * (0.95 - 0.2 * deep) + 0.33 * town, top_[1] * (0.955 - 0.2 * deep) + 0.30 * town, top_[2] * (0.97 - 0.2 * deep) + 0.26 * town); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function ring() {
    const u = 1 / 540, a = clamp((run.t - 0.4) / 0.5) * (1 - ease(dived() / 0.3)); if (conf.still || a <= 0) return; const r = mix(70, 10, 1 - (1 - clamp((run.t - 0.4) / 1.1)) ** 4) * u;
    const at = trip?.goal() ?? { x: (-cam.lens[2] * size[0]) / size[1], y: -cam.lens[3], a: 1 }; if (at.a <= 0) return;
    box(at.x, at.y, r + 10 * u, r + 10 * u, [3, (r + 10 * u) / u, r / u, 1.15], [1, 0.76, 0.122, a * at.a]);
  }
  /**
   * The height, in the figures and at the place of the flight's own instruments, no finer than the eye can read: the faster one falls the rounder
   * the number, so that a new one comes some six times a second. Then the drums turn to it, blurred while they turn, and stand.
   */
  const drums = Array.from({ length: 8 }, () => ({ at: 0, on: 0 }));
  function height(dt, much) {
    const f = tex.figures; if (!f || conf.figures === false) return; const u = 1 / 540, em = 68 * u, y = -8 * u, alpha = much * clamp((run.t - 0.15) / 0.5), ft = max(0, run.ft); let x = 742 * u;
    const speed = dt ? abs(ft - (run.wasFt ?? ft)) / dt : 0; run.wasFt = ft; run.speed = dt ? mix(run.speed ?? speed, speed, 1 - exp(-dt / 0.12)) : 0;
    let step = 10; for (let k = 1; step < run.speed * 0.15; k++) step *= k % 2 ? 5 : 2;
    if (step >= (run.step ?? 0)) { run.step = step; run.calm = 0; } else if ((run.calm = (run.calm ?? 0) + dt) > 0.4 || !dt) { run.step = step; run.calm = 0; }
    run.clock = (run.clock ?? 0) + dt; if (!dt || run.shown == null || run.clock > 0.125) { const fine = min(run.step, 10 ** max(1, floor(log(max(ft, 100)) / log(10) + 1e-9) - 1)); run.shown = round(ft / fine) * fine; run.clock = 0; } const { shown } = run; box(x + (f.feet.w / f.size) * em * 0.5 + 12 * u, y, (f.feet.w / f.size) * em * 0.5, (f.feet.h / f.size) * em * 0.5, [2, 0, 0, 0], [0.86, 0.88, 0.86, alpha * 0.92], f.feet.map);
    drums.forEach((drum, k) => {
      const goal = floor(shown / 10 ** k) % 10, there = !k || shown >= 10 ** k ? 1 : 0, way_ = mod(goal - drum.at + 5, 10) - 5, turn = dt ? 1 - exp(-dt / 0.055) : 1; drum.at = mod(drum.at + way_ * turn, 10); drum.on = dt ? mix(drum.on, there, 1 - exp(-dt / 0.08)) : there;
      if (drum.on < 0.01) return; const ink = [0.965, 0.97, 0.955, alpha * drum.on]; if (k && k % 3 === 0) { x -= f.comma.step * em; box(x + f.comma.step * em * 0.5, y, (f.comma.w / f.size) * em * 0.5, em * 0.5, [2, 0, 0, 0], ink, f.comma.map); }
      x -= f.step * em; box(x + f.step * em * 0.5, y, (f.w / f.size) * em * 0.5, em * 0.5, [1, drum.at, min(1.7, abs(way_) * (1 - turn) * 0.9), 1], ink, f.map);
    });
  }
  const sheetOf = (em) => (w, h, paint) => { const layer = (blur) => { const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.textAlign = 'center'; if (blur) c.filter = `blur(${blur}px)`; paint(c); if (blur) paint(c); return c.getImageData(0, 0, w, h).data; }, a = layer(0), b = layer(em / 11), out = new Uint8Array(w * h * 4); for (let i = 0; i < out.length; i += 4) { out[i] = a[i + 3]; out[i + 1] = b[i + 3]; } return out; };
  let fonts = false;
  /** A name as a picture, sharp and as a soft shade. */
  function word(text) {
    const em = max(20, round((27 * full[1]) / 1080)), ruler = new OffscreenCanvas(8, 8).getContext('2d'), font = `700 ${em}px Words`; ruler.font = font; const w = ceil(ruler.measureText(text).width + em * 0.6), h = ceil(em * 1.3); return { map: flat(w, h, gl.RGBA8, gl.RGBA, sheetOf(em)(w, h, (c) => { c.font = font; c.letterSpacing = `${em * 0.03}px`; c.fillText(text, w / 2, h * 0.54); }), {}), w, h };
  }
  async function figures() {
    const [own, words] = await Promise.all([['Runway', '/finish/screens/SkyloomRunway.ttf'], ['Words', '/fonts/barlow-condensed-latin-700-normal.woff2']].map(async ([name, url]) => { const f = new FontFace(name, `url(${new URL(url, conf.base).href})`); await f.load(); self.fonts.add(f); return name; }));
    await opened; fonts = true; const em = max(24, round((68 * size[1]) / 1080 * 1.02)), sheet = sheetOf(em);
    const ruler = new OffscreenCanvas(8, 8).getContext('2d'); ruler.font = `400 ${em}px ${own}`; const step = ruler.measureText('0').width / em, comma = ruler.measureText(',').width / em, w = ceil(step * em + em * 0.24), cw = ceil(comma * em + em * 0.24); ruler.font = `700 ${round(em * 0.36)}px ${words}`; const fw = ceil(ruler.measureText('feet').width + em * 0.24), fh = round(em * 0.62), smooth = { wrapS: gl.CLAMP_TO_EDGE };
    const map = flat(w, em * 10, gl.RGBA8, gl.RGBA, sheet(w, em * 10, (c) => { c.font = `400 ${em}px ${own}`; for (let i = 0; i < 10; i++) c.fillText(String(i), w / 2, em * (i + 0.52)); }), { ...smooth, wrapT: gl.REPEAT });
    const commaMap = flat(cw, em, gl.RGBA8, gl.RGBA, sheet(cw, em, (c) => { c.font = `400 ${em}px ${own}`; c.fillText(',', cw / 2, em * 0.52); }), smooth), feet = flat(fw, fh, gl.RGBA8, gl.RGBA, sheet(fw, fh, (c) => { c.font = `700 ${round(em * 0.36)}px ${words}`; c.fillText('feet', fw / 2, fh * 0.62); }), smooth);
    tex.figures = { map, w, step, size: em, comma: { map: commaMap, w: cw, step: comma }, feet: { map: feet, w: fw, h: fh } };
  }
  /** The grain of the cloud, a little of it every picture: round billows that repeat. */
  function* billows(n) {
    const out = new Uint8Array(n * n * n); let r = 48271; const next = () => ((r = (r * 48271) % 2147483647) / 2147483647), cells = [4, 9].map((k) => ({ k, at: Float32Array.from({ length: k * k * k * 3 }, next) }));
    for (let z = 0; z < n; z++) {
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let sum = 0; for (const { k, at } of cells) { const fx = (x / n) * k, fy = (y / n) * k, fz = (z / n) * k, ix = floor(fx), iy = floor(fy), iz = floor(fz); let least = 9; for (let c = iz - 1; c <= iz + 1; c++) for (let b = iy - 1; b <= iy + 1; b++) for (let a = ix - 1; a <= ix + 1; a++) { const i = (mod(c, k) * k * k + mod(b, k) * k + mod(a, k)) * 3, dx = a + at[i] - fx, dy = b + at[i + 1] - fy, dz = c + at[i + 2] - fz, l = dx * dx + dy * dy + dz * dz; if (l < least) least = l; } sum += (1 - min(1, sqrt(least))) * (k === 4 ? 0.68 : 0.44); } out[(z * n + y) * n + x] = clamp(sum * 255, 0, 255); }
      yield null;
    }
    return out;
  }
  /** A card that needs too long for a picture draws a smaller one. Its own time is asked, not the gaps between pictures: while the world loads, others keep the card busy. */
  let full = [2, 2], scale = 1, clock = null, asked = null; const costs = [];
  function fit() { size = full.map((v) => max(2, round(v * scale))); if (canvas.width !== size[0] || canvas.height !== size[1]) { canvas.width = size[0]; canvas.height = size[1]; } }
  function smaller(ms, most, aim_) { run.cost = ms; if (ms > most && scale > 0.5) scale = max(0.5, scale * sqrt(aim_ / ms)); }
  function timed(work) {
    if (!clock) { if (gaps.length % 40 === 39) smaller(gaps.slice(-40).sort((a, b) => a - b)[20], 30, 15); return work(); }
    if (asked && gl.getQueryParameter(asked, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(clock.GPU_DISJOINT_EXT)) costs.push(gl.getQueryParameter(asked, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(asked); asked = null; if (costs.length === 5) smaller(costs.splice(0).sort((a, b) => a - b)[2], 11, 8); }
    if (asked) return work(); asked = gl.createQuery(); gl.beginQuery(clock.TIME_ELAPSED_EXT, asked); const r = work(); gl.endQuery(clock.TIME_ELAPSED_EXT); return r;
  }
  let last = 0, drew = false, told = 0, making = null; const gaps = [];
  const POOL = 0.8, AIR = [['box', parts.BOX, parts.BOX_V], ['craft', parts.CRAFT, parts.CRAFT_V], ['veil', parts.VEIL], ['cloud', parts.CLOUD]];
  /** The whole Earth, and what flies before it. */
  const rest = () => { program('earth', parts.EARTH.replace('\n', '\n#define WHOLE\n')); for (const [name, fs, vs] of AIR) program(name, fs, vs); if (parts.DECK) program('deck', parts.DECK); };
  function tick(now) {
    if (held) return; if (conf.fps && now - last < 1000 / conf.fps - 2) { self.requestAnimationFrame(tick); return; } // a review beside somebody's game (window.__flyFps); the game never sets it
    const dt = last ? min((now - last) / 1000, 0.15) : 0.016; if (last && drew && gaps.length < 2e4) gaps.push(round(now - last)); last = now;
    for (let i = trip ? 3 : 1; i--; ) land(); if (drew) { if (run.up == null || run.up >= 1) for (let left = dt; left > 1e-4; left -= 0.05) advance(min(left, 0.05)); /* 3.2 s are 3.2 s, however many pictures there are */ if (run.up != null) { run.up += min(dt, 0.05) * (run.up < 1 ? 2.1 : 1); } if (making) { const stop = performance.now() + 3; let r; do r = making.next(); while (!r.done && performance.now() < stop); if (r.done) { making = null; billow(r.value); } } }
    if (run.up != null && run.up < 1 ? rise(dt) : run.hop ? through(dt) : run.s < 1 ? (drew ? timed(() => draw(dt)) : draw(dt)) : leave(dt)) if (!drew) { drew = true; making = billows(48); post({ alive: performance.timeOrigin + performance.now(), link: programs.first?.ms }); rest(); }
    if (now - told > 100) { told = now; const day = ease((sunAt(conf.place).el + 0.12) / 0.34); post({ s: run.s, v: run.v, high: cam.high * EARTH_M, out: run.out ?? 0, bright: (0.36 * day + 0.2 * deep * (conf.town ?? 0)) * (!run.hop && (run.out != null || dived() > 0.8) ? 1 : 0) }); }
    self.requestAnimationFrame(tick);
  }
  let jump = null;
  /** Up into the cloud: the game is still there between the first rags, and nose up one is gone. */
  function rise(dt) {
    const sun = sunAt(conf.place); aim(run.s); run.ft = mix(jump?.ft ?? 0, cam.high * EARTH_M * FT, ease(run.up) ** 6); run.fly += dt * 1.5; clear(); veil(ease(run.up * 1.12), sun); height(dt, ease(run.up / 0.5)); return true;
  }
  const clear = () => { back(); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(tex.none); };
  let ahead = null;
  /** The finger lies on a place: its pictures set out, and go to the card while nobody looks. */
  function prepare(m) {
    if (!held || run.up != null || (ahead?.to.lat === m.to.lat && ahead.to.lon === m.to.lon)) return; conf.ms = m.ms; room(); got = windows(m.to, TOP, journey.skies(m, journey.middle, SKY)); ahead = m; pump(); void glow(m.to);
    const feed = () => { if (!held || ahead !== m) return; land(); if (landed.length || queue.length || line.nasa + line.esri + line.map) setTimeout(feed, 50); }; feed();
  }
  /** The room its pictures took. */
  function empty() { ahead = null; round_++; queue = []; for (const l of landed) l.image?.close?.(); landed = []; for (const k of ['land', 'sky', 'lit', 'street']) { if (tex[k]) gl.deleteTexture(tex[k]); tex[k] = null; } got = { land: [], sky: [], lit: [], street: [] }; dusk = 0; }
  /** A jump: { from, to, view, names, ft, ms, hop }. hop: so near that one flies through a cloud and is there. */
  function leap(m) {
    const same = ahead?.to.lat === m.to.lat && ahead.to.lon === m.to.lon; for (const k of Object.keys(run)) delete run[k]; way = trip = null; ways.goal = null; ways.to = (m.to.heading ?? 0) * RAD; jump = m; cam.was = null; cam.roll = 0;
    Object.assign(conf, { place: m.from, ms: m.ms, words: false, land: null, still: !!m.still }); Object.assign(run, { s: 0, v: 0, p: 0, t: 0, ready: null, end: null, over: false, fly: 0, side: 0 }); if (!m.view && !m.still) run.up = 0; void glow(m.to);
    if (m.hop) { if (ahead) empty(); Object.assign(run, { hop: true, s: 0.9 }); conf.place = m.to; } else { room(); if (!same) { got = windows(m.to, TOP, journey.skies(m, journey.middle, SKY)); pump(); } if (m.still) { conf.place = m.to; run.s = 0.42; } else trip = journey.way({ run, cam, conf, clamp, mix, ease, wrap, RAD, EARTH_M, D0, D1, low, hang, above, allowed, seenFrom, box, word, size: () => size, fonts: () => fonts }); trip?.start(m); }
    ahead = null; gaps.length = 0; fit(); top.land = LAND - 1; top.lit = LIT[0] - 1; last = 0; if (held) { held = false; self.requestAnimationFrame(tick); }
  }
  /** In the cloud, for as long as the place below it needs: rags stream past, and one's own aircraft flies before one. */
  function through(dt) {
    run.end ??= { x: 1, side: 1, turn: 0, bank: 0, e: 33 * RAD, high: 0.001, psi: ways.to, nx: 0.4, ny: -0.05, s: 0.9, v: 0, t: DOWN }; run.shipAt ??= run.t - 99; const sun = sunAt(conf.place); aim(0.98); run.fly += dt * 1.5; run.in = (run.in ?? 0) + dt; clear(); veil(1, sun); if (tex.craft) craft(sun); veil(0.42 + 0.3 * sin(run.t * 1.7) * sin(run.t * 0.63 + 1), sun);
    if (run.ready != null && run.in > 0.35) { run.hop = false; run.s = 1; } return true;
  }
  /** White for a breath; then the cloud tears, and between its rags stands the game. */
  function leave(dt) {
    run.out = (run.out ?? 0) + dt; const o = run.out, sun = sunAt(conf.place), [white, tear] = conf.kind === 'jump' ? [0.12, 0.66] : [WHITE, TEAR], much = o < white ? 1 : 1 - clamp((o - white) / tear) ** 0.75; aim(1); run.ft = mix(run.lastFt ?? run.ft, conf.land?.ft ?? run.lastFt * 0.3, ease(o / 1.3)); run.fly = (run.fly ?? 0) + dt * (conf.kind === 'jump' ? mix(2.1, 0.7, ease(o / 0.8)) : mix(1.1, 0.22, ease(o / 1.4)));
    if (!run.told) { run.told = true; post({ white: performance.timeOrigin + performance.now() }); }
    clear(); veil(much, sun); height(dt, 1 - ease((o - 0.9) / 0.5));
    if (o > white + tear && !run.over) { run.over = true; held = true; clear(); if (conf.kind === 'jump') { empty(); run.up = null; } post({ over: performance.timeOrigin + performance.now(), gaps }); } return true;
  }
  function billow(bytes) { const t = gl.createTexture(), n = 48; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R8, n, n, n); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, n, n, n, gl.RED, gl.UNSIGNED_BYTE, bytes); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.REPEAT); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR); tex.noise = t; }

  const room = () => { tex.land ??= stack(NX * PX, NY * PX, TOP - LAND + 1, gl.RGBA8); tex.sky ??= stack(2048, 1536, SKY.length, gl.RGBA8); };
  /** How bright the town is one falls to, 0..1: the light in its cloud. */
  async function glow({ lat, lon }) {
    try { const image = await self.createImageBitmap(await (tex.lamps ??= blobOf(new URL('/finish/screens/earth-night.webp', conf.base).href)), clamp(floor((lon / 360 + 0.5) * 2048) - 1, 0, 2045), clamp(floor(mercator(lat) * 2048) - 1, 0, 2045), 3, 3, raw), c = new OffscreenCanvas(3, 3).getContext('2d', { willReadFrequently: true }); c.drawImage(image, 0, 0); image.close(); conf.town = clamp((c.getImageData(0, 0, 3, 3).data.reduce((sum, v, i) => sum + (i % 4 ? 0 : v), 0) / 9 / 255 - 0.05) * 1.3); } catch { conf.town = 0.4; }
  }
  /** One's own aircraft. */
  function ship(slug) { conf.craft = slug; Promise.all([blobOf(new URL(`/finish/arrival/${slug}.bin`, conf.base).href).then((b) => b.arrayBuffer()), blobOf(new URL(`/finish/arrival/${slug}.webp`, conf.base).href).then((b) => self.createImageBitmap(b, raw)), opened]).then(([bytes, image]) => { tex.skin = flat(image.width, image.height, gl.RGBA8, gl.RGBA, null, { mips: true }); bind(tex.skin); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, image.width, image.height, gl.RGBA, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D); image.close(); tex.craft = mesh(bytes); }).catch((error) => post({ warn: `craft ${error}` })); }
  let open_ = null, dust = null; const opened = new Promise((r) => { open_ = r; });
  /** Everything that is fetched sets out, and what needs no card is made. */
  function begin(m) {
    conf = m; canvas = m.canvas; full = m.size; const picture = (path) => blobOf(new URL(path, m.base).href).then((b) => self.createImageBitmap(b, raw)), late = (...all) => Promise.all([...all, opened]);
    if (m.kind !== 'jump') { ways.to = (m.place.heading ?? 0) * RAD; got = windows(m.place); pump(); void glow(m.place); }
    for (const [name, format] of [['day', 6408], ['night', 6403]] /* RGBA, RED */) late(picture(`/finish/screens/earth-${name}.webp`)).then(([image]) => { bind(name === 'day' ? tex.world : tex.night); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 2048, 2048, format, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D); image.close(); if (name === 'day') world = 1; }).catch(() => {});
    if (m.craft) ship(m.craft);
    figures().catch((error) => post({ warn: `figures ${error}` })); dust = grain(256); if (m.kind === 'jump') card();
  }
  /** The card. The smallest program first: with it the Earth stands there, the others come while it turns. */
  function card() {
    if (gl || !conf) return; fit(); gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('no webgl2');
    canvas.addEventListener?.('webglcontextlost', () => { held = true; post({ error: 'lost' }); });
    parallel = gl.getExtension('KHR_parallel_shader_compile'); clock = gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (conf.kind !== 'jump') program('first', parts.EARTH); tex.empty = stack(1, 1, 1, gl.R8);
    tex.none = gl.createVertexArray(); tex.world = flat(2048, 2048, gl.RGBA8, gl.RGBA, null, { wrapS: gl.REPEAT, wrapT: gl.CLAMP_TO_EDGE, mips: true }); tex.night = flat(2048, 2048, gl.R8, gl.RED, null, { wrapS: gl.REPEAT, wrapT: gl.CLAMP_TO_EDGE, mips: true });
    tex.grain = flat(256, 256, gl.RGBA8, gl.RGBA, dust, { wrapS: gl.REPEAT, mips: true }); dust = null; lamplight(); if (conf.kind !== 'jump') room(); open_();
    if (conf.kind === 'jump') { held = true; drew = true; let r; const grains = billows(48); do r = grains.next(); while (!r.done); billow(r.value); rest(); const asked_ = () => (AIR.every(([name]) => linked(name)) && linked('earth') && linked('deck') ? post({ linked: true }) : setTimeout(asked_, 120)); asked_(); } else self.requestAnimationFrame(tick);
  }
  self.onmessage = ({ data }) => {
    if (data.size) full = data.size;
    if (data.canvas || data.card) try { if (data.canvas) begin(data); if (data.card) card(); } catch (error) { post({ error: String(error?.message ?? error) }); }
    if (data.p != null) run.p = max(run.p, data.p); if (data.heading != null && !way) ways.to = data.heading * RAD; if (data.go) go(data.go); if (data.jump) leap(data.jump); if (data.land) { conf.land = data.land; if (data.land.heading != null && !way) ways.goal = data.land.heading * RAD; } if (data.ready) run.ready ??= run.t;
    if (data.ask) { const all = [...got.land, ...got.sky, ...got.lit, ...got.street]; post({ s: run.s, t: run.t, whole: all.every((w) => w.left <= 0 || w.left >= 1000), left: Object.fromEntries(Object.entries(got).map(([k, v]) => [k, v.map((w) => (w.left >= 1e6 ? '-' : w.left)).join()])), town: conf.town, deep, cost: run.cost, scale, gaps, links: Object.fromEntries(Object.entries(programs).map(([k, v]) => [k, v.ms])), landed: landed.length, queue: queue.length }); }
    if (data.at && !linked('earth')) { setTimeout(() => self.onmessage({ data }), 50); return; }
    if (data.at) { held = true; conf = { ...conf, ...data.at.conf }; Object.assign(run, data.at.run); if (data.at.x != null) { if (!run.end) { aim(run.s); dive(); } run.end.t = data.at.x * DOWN; run.end.x = data.at.x; run.s = depth(data.at.x); } for (let i = 0; i < 400 && landed.length; i++) land(); top.land = stands(got.land, LAND - 1); top.lit = stands(got.lit, LIT[0] - 1); for (const w of [...got.sky, ...got.street]) w.up = w.left <= 0 ? 1 : 0; if (making) { let r; do r = making.next(); while (!r.done); making = null; billow(r.value); } const show = () => (run.s < 1 ? draw(0) : leave(0)); show(); show(); gl.finish(); self.requestAnimationFrame(() => post({ drawn: true, d: cam.d * 6371, high: cam.high * 6371, e: cam.e / RAD })); }
    if (data.craft && data.kind !== 'jump' && gl) ship(data.craft); if (data.prepare) prepare(data.prepare); if (data.rest) { held = true; clear(); empty(); }
    if (data.stop) { held = true; round_++; gl?.getExtension('WEBGL_lose_context')?.loseContext(); self.close(); }
  };
}
