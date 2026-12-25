import { ClampToEdgeWrapping, DataArrayTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, NearestFilter, RGBAFormat, RedFormat, RepeatWrapping, UnsignedByteType, Vector2, Vector4 } from 'three';
import { solarPosition } from '../../sun-model.js';
import { NIGHT_LIGHTS_SOURCE } from '../../tile-sources.js';
import { fetchAgain } from '../fetch-again.js';
import { fetchTile } from '../pace/lines.js';

/**
 * Pictures of the Earth for the globe. First what the game has on board (art/finish/screens/earth-base.js); then, from the sources it flies
 * over, the whole world at zoom 2 and 3 by day and by night; and round the place that is looked at a window of tiles on
 * every zoom from there down, so that a fall from space finds each height drawn. A window is a torus: tile (x, y) always
 * lies at (x mod NX, y mod NY), so a move only asks for the tiles that are new. A line that hangs is let go and asked
 * again: nothing waits for it.
 */
const PX = 256;
const BASE = 3;
const WORLD = 2 ** BASE;
export const LOW = BASE + 1; // the coarsest zoom with a window
export const TOP = 11;
const LIT = [4, 5, 6, 7, 8]; // zooms of the lights
const FADE_SEC = 0.25;
const AT_ONCE = 18;
const PATIENCE_MS = 9000;
const esri = (z, x, y) => `https://server.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
const marble = (z, x, y) => `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/${z}/${y}/${x}.jpg`;
/** From far the Earth as NASA composed it, from near the photographs the game flies over. globe.js brings both to one light. */
const imagery = (z, x, y) => (z < 8 ? marble : esri)(z, x, y);
const lights = NIGHT_LIGHTS_SOURCE.url;
/** The whole Earth as two satellites saw it, half a turn apart, on the last day that is complete. */
const EYES = ['NOAA20', 'NOAA21'];
const sight = (eye, z, x, y) => `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_${eye}_CorrectedReflectance_TrueColor/default/${new Date(Date.now() - 30 * 36e5).toISOString().slice(0, 10)}/GoogleMapsCompatible_Level9/${z}/${y}/${x}.jpg`;
const wrap = (v, n) => ((v % n) + n) % n;

/** Longitude and latitude in degrees to the map's square, 0..1, y down. */
export function toMap(lat, lon) {
  const s = Math.sin((Math.min(85.05, Math.max(-85.05, lat)) * Math.PI) / 180);
  return [lon / 360 + 0.5, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)];
}

let desk = null;
/**
 * What is cloud in a picture of the day: bright and without colour. Deserts are bright, but not blue. before: the same tile
 * from the other satellite: the glare of the sun on the sea lies elsewhere there, a cloud does not.
 */
function whiteness(image, before) {
  desk ??= new OffscreenCanvas(PX, PX).getContext('2d', { willReadFrequently: true });
  desk.drawImage(image, 0, 0);
  image.close();
  const { data } = desk.getImageData(0, 0, PX, PX), out = before ?? new Uint8Array(PX * PX).fill(255);
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    const r = data[i], g = data[i + 1], b = data[i + 2], low = Math.min(r, g, b);
    const v = low <= 70 ? 0 : 1.433 * (low - 70) * Math.min(1, Math.max(0, (0.34 - (Math.max(r, g, b) - low) / (Math.max(r, g, b) + 1)) * 5));
    if (v < out[j]) out[j] = v;
  }
  return out;
}

export class GlobeTiles {
  constructor(renderer, aspect = 16 / 9) {
    this.renderer = renderer;
    this.size = aspect > 2.4 ? new Vector2(12, 4) : new Vector2(10, 5); // tiles of a window
    const { x: nx, y: ny } = this.size;
    const room = (t, options) => {
      Object.assign(t, { type: UnsignedByteType, magFilter: LinearFilter, minFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, generateMipmaps: false, needsUpdate: true }, options);
      t.source.dataReady = false; // room only; the tiles come one by one
      return t;
    };
    const whole = (format) => room(new DataTexture(null, WORLD * PX, WORLD * PX, format), { minFilter: LinearMipmapLinearFilter, wrapT: ClampToEdgeWrapping, generateMipmaps: true, anisotropy: 8 });
    /** Windows on several zooms: their pictures in the layers of one texture, how far each tile has come in one small one. */
    const stack = (zooms, format, source) => {
      const share = new Uint8Array(nx * ny * zooms.length);
      const shares = new DataTexture(share, nx, ny * zooms.length, RedFormat, UnsignedByteType);
      Object.assign(shares, { minFilter: NearestFilter, magFilter: NearestFilter, unpackAlignment: 1, needsUpdate: true });
      return {
        source, zooms, share, shares, format, maps: room(new DataArrayTexture(null, nx * PX, ny * PX, zooms.length), { format }),
        at: zooms.map(() => new Vector4()), keys: new Array(share.length).fill(''), since: new Float32Array(share.length),
      };
    };
    this.world = whole(RGBAFormat);
    this.night = whole(RedFormat);
    this.cloud = whole(RedFormat);
    this.land = stack(Array.from({ length: TOP - LOW + 1 }, (_, i) => LOW + i), RGBAFormat, imagery);
    this.lit = stack(LIT, RedFormat, lights);
    this.awake = false;
    this.clock = 0;
    this.busy = 0;
    this.round = 0; // answers from before the last sleep are not for us
    this.queue = this.later = this.done = [];
    this.flying = new Set();
    this.first();
  }

  /** Takes the room of the windows on the card and lists what is to come for the whole world; it is asked for once the Earth is seen. */
  wake() {
    if (this.awake) return;
    this.awake = true;
    this.round++;
    this.queue = [];
    this.later = [];
    this.flying = new Set();
    this.done = []; // decoded, waiting for their turn on the card
    this.mid = [0.5, 0.5];
    this.place = '';
    for (const t of [this.land.maps, this.lit.maps]) this.renderer.initTexture(t);
    const { got, skies } = this;
    for (const z of [2, 3]) for (let y = 0; y < 2 ** z; y++) for (let x = 0; x < 2 ** z; x++) for (const into of ['world', 'night']) if (got[into][z === 3 ? y * WORLD + x : 2 * y * WORLD + 2 * x] < z - 1) this.queue.push(this.part(into, z, x, y));
    for (const eye of EYES) for (let i = 0; i < WORLD * WORLD; i++) if (!skies[i]?.seen.includes(eye)) this.queue.push({ url: sight(eye, BASE, i % WORLD, Math.floor(i / WORLD)), into: 'cloud', eye, z: BASE, x: i % WORLD, y: Math.floor(i / WORLD), near: 0 });
  }

  /** The whole world, once: from what is on board, before any picture has come. In pieces of a tile: 16 MB in one go are a stop in flight. */
  first() {
    for (const t of [this.world, this.night, this.cloud]) this.renderer.initTexture(t);
    this.got = { world: new Uint8Array(WORLD * WORLD), night: new Uint8Array(WORLD * WORLD) }; // 1: zoom 2, 2: zoom 3
    this.shown = false; // the picture from on board stands
    this.stale = { world: false, night: false, cloud: false };
    this.cloudy = 0; // how far the clouds have come up; without them the Earth is whole too
    this.skies = Array.from({ length: WORLD * WORLD }, () => ({ seen: [], map: null }));
    this.pieces = [];
    this.left = 2 * WORLD * WORLD;
    for (const [into, name] of [['world', 'day'], ['night', 'night']]) fetchAgain(`/finish/screens/earth-${name}.webp`, 'blob').then(async (file) => {
      const whole = await createImageBitmap(file, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const pieces = await Promise.all(Array.from({ length: WORLD * WORLD }, (_, i) => createImageBitmap(whole, (i % WORLD) * PX, Math.floor(i / WORLD) * PX, PX, PX)));
      whole.close();
      this.pieces.push(...pieces.map((image, i) => ({ into, i, image })));
    }).catch(() => { this.left -= WORLD * WORLD; });
  }

  /** Once a frame, shown or not, until the Earth from on board stands: a few of its pieces. */
  board() {
    if (this.shown) return;
    for (let n = 0; n < 4 && this.pieces.length; n++) {
      const { into, i, image } = this.pieces.pop();
      if (this.got[into][i]) image.close(); // a tile was quicker
      else this.put(this[into], into === 'night' ? RedFormat : RGBAFormat, image, i % WORLD, Math.floor(i / WORLD));
      this.left--;
    }
    if (this.left > 0) return;
    for (const into of ['world', 'night']) this.small(into);
    this.shown = true;
  }

  /** The small sizes of a whole picture. */
  small(into) {
    const gl = this.bind(this[into]);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.stale[into] = false;
  }

  part(into, z, x, y) { return { url: (into === 'night' ? lights : imagery)(z, x, y), into, z, x, y, near: 0 }; }

  /** Gives the room of the windows back. */
  sleep() {
    if (!this.awake) return;
    this.awake = false;
    for (const j of this.flying) j.stop.abort();
    for (const j of this.done) j.image.close();
    this.queue = this.later = this.done = [];
    for (const s of [this.land, this.lit]) { s.maps.dispose(); s.keys.fill(''); s.share.fill(0); s.shares.needsUpdate = true; for (const at of s.at) at.set(0, 0, 0, 0); }
  }

  /** The middle of the view on the map, and the zoom at which a texel is a pixel there. */
  look(u, v, zoom) {
    const fine = Math.min(TOP, Math.max(LOW, Math.ceil(zoom)));
    const n0 = 2 ** fine, place = `${fine}/${Math.round(u * n0)}/${Math.round(v * n0)}`;
    this.mid = [u, v];
    if (place === this.place) return;
    this.place = place;
    const wanted = [];
    this.window(this.land, u, v, fine, 0, wanted);
    // Lamps close up only where it is dark: three hundred pictures of them, twenty megabytes.
    const { sinEl } = solarPosition((u - 0.5) * 360, Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) * 180 / Math.PI, globalThis.window?.__flySunOverride ?? Date.now());
    this.window(this.lit, u, v, sinEl > 0.06 ? 0 : Math.min(LIT.at(-1), Math.max(LOW, fine - 1)), 3, wanted);
    for (const j of this.flying) if (j.stack && j.stack.keys[j.slot] !== j.key) j.stop.abort();
    this.queue = this.queue.filter((q) => !q.stack || q.stack.keys[q.slot] === q.key).concat(wanted);
    for (const q of this.queue) if (q.into) q.near = q.into === 'cloud' ? 90 : q.z === 2 ? 0 : 12 + 30 * Math.hypot(Math.abs(wrap((q.x + 0.5) / WORLD - u + 0.5, 1) - 0.5), (q.y + 0.5) / WORLD - v);
    this.queue.sort((a, b) => a.near - b.near);
  }

  /** Moves the windows of a stack over (u, v), up to zoom `fine`; what is new goes on the list. */
  window(stack, u, v, fine, behind, wanted) {
    const { x: nx, y: ny } = this.size;
    stack.zooms.forEach((z, layer) => {
      const { keys, share, since } = stack, at = stack.at[layer];
      if (z > fine) { at.w = 0; return; }
      const n = 2 ** z, x0 = Math.round(u * n) - nx / 2, y0 = Math.min(n - ny, Math.max(0, Math.round(v * n - ny / 2)));
      at.set(x0, y0, 0, n);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const x = x0 + i, y = y0 + j, slot = (layer * ny + wrap(y, ny)) * nx + wrap(x, nx), key = `${z}/${x}/${y}`;
        if (keys[slot] === key) continue;
        if (share[slot]) { share[slot] = 0; stack.shares.needsUpdate = true; }
        keys[slot] = key;
        since[slot] = -1;
        // What is under the eye first, coarse before fine; then what lies round it.
        const dx = Math.abs(x + 0.5 - u * n), dy = Math.abs(y + 0.5 - v * n), inner = dx < 2.6 && dy < 1.6;
        wanted.push({ url: stack.source(z, wrap(x, n), y), stack, layer, slot, key, near: (inner ? 2 : 50) + behind + 2 * (z - LOW) + 0.3 * Math.hypot(dx, dy) });
      }
    });
  }

  async ask(job) {
    const { round } = this;
    this.busy++;
    this.flying.add(job);
    job.stop = new AbortController();
    const timer = setTimeout(() => job.stop.abort(), PATIENCE_MS);
    try {
      // Below zoom 8 they come from where the ground comes from, which has only a few lines and must be there first.
      const r = await fetchTile(job.url, { mode: 'cors', signal: job.stop.signal, priority: job.url.includes('arcgis') ? 'low' : 'high' });
      if (!r.ok) throw new Error(String(r.status));
      const whole = job.z === 2 ? { resizeWidth: 2 * PX, resizeHeight: 2 * PX, resizeQuality: 'high' } : {};
      const image = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...whole });
      if (round === this.round && this.awake) { job.image = image; this.done.push(job); } else image.close();
    } catch {
      job.tries = (job.tries ?? 0) + 1;
      if (round === this.round && this.awake && job.tries < (job.into === 'cloud' ? 3 : 9)) this.later.push({ job, at: this.clock + Math.min(8, 1.2 * job.tries) });
    }
    clearTimeout(timer);
    this.flying.delete(job);
    this.busy--;
  }

  bind(texture) {
    const { renderer } = this, gl = renderer.getContext(), target = texture.isDataArrayTexture ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
    renderer.state.activeTexture(gl.TEXTURE0);
    renderer.state.bindTexture(target, renderer.properties.get(texture).__webglTexture);
    // Through three, which remembers what it has set.
    renderer.state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    renderer.state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    renderer.state.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    return gl;
  }

  put(texture, format, image, x, y, layer) {
    const gl = this.bind(texture), f = format === RedFormat ? gl.RED : gl.RGBA;
    if (layer == null) gl.texSubImage2D(gl.TEXTURE_2D, 0, x * PX, y * PX, image.width, image.height, f, gl.UNSIGNED_BYTE, image);
    else gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, x * PX, y * PX, layer, image.width, image.height, 1, f, gl.UNSIGNED_BYTE, image);
    image.close?.();
  }

  /** One byte a pixel, a tile of them. */
  lay(texture, bytes, x, y) {
    const gl = this.bind(texture);
    this.renderer.state.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x * PX, y * PX, PX, PX, gl.RED, gl.UNSIGNED_BYTE, bytes);
  }

  /** Once a frame: a few uploads, and the new tiles come in over a quarter of a second. */
  step(dt, most = 6) {
    this.clock += dt;
    this.board();
    if (this.later.some((l) => l.at <= this.clock)) {
      this.queue.unshift(...this.later.filter((l) => l.at <= this.clock).map((l) => l.job));
      this.later = this.later.filter((l) => l.at > this.clock);
    }
    while (this.busy < AT_ONCE && this.queue.length) {
      const job = this.queue.shift();
      if (!job.stack || job.stack.keys[job.slot] === job.key) this.ask(job);
    }
    const { x: nx, y: ny } = this.size;
    for (let n = 0; n < most && this.done.length; n++) {
      const { stack, layer, slot, key, into, eye, z, x, y, image } = this.done.shift();
      if (into === 'cloud') {
        const sky = this.skies[y * WORLD + x];
        sky.map = whiteness(image, sky.map);
        sky.seen.push(eye);
        this.lay(this.cloud, sky.map, x, y);
        if (sky.seen.length === EYES.length) sky.map = null;
        this.stale.cloud = true;
        break; // read back pixel by pixel: one a frame
      }
      if (into) {
        const got = this.got[into], k = z === 2 ? 2 : 1;
        const slots = Array.from({ length: k * k }, (_, i) => (y * k + Math.floor(i / k)) * WORLD + x * k + (i % k));
        if (z === 2 && slots.some((s) => got[s] === 2)) { image.close(); continue; }
        this.put(this[into], into === 'night' ? RedFormat : RGBAFormat, image, x * k, y * k);
        for (const s of slots) got[s] = z - 1;
        this.stale[into] = true;
      } else if (stack.keys[slot] !== key) image.close();
      else {
        this.put(stack.maps, stack.format, image, slot % nx, Math.floor(slot / nx) % ny, layer);
        stack.since[slot] = this.clock;
      }
    }
    // The small sizes of the whole pictures follow twice a second.
    if (this.clock - (this.mipsAt ?? 0) > 0.5) {
      for (const into of ['world', 'night', 'cloud']) {
        if (!this.stale[into] || (into === 'cloud' && !this.overcast)) continue;
        this.small(into);
        this.mipsAt = this.clock;
      }
    }
    if (this.overcast && !this.stale.cloud) this.cloudy = Math.min(1, this.cloudy + dt / 1.2);
    for (const { share, since, keys, shares } of [this.land, this.lit]) {
      for (let i = 0; i < share.length; i++) {
        if (share[i] === 255 || since[i] < 0 || !keys[i]) continue;
        share[i] = Math.min(255, Math.round(((this.clock - since[i]) / FADE_SEC) * 255));
        shares.needsUpdate = true;
      }
    }
  }

  /** The clouds of nearly the whole Earth have come. */
  get overcast() { return this.cloudy > 0 || this.skies.filter((s) => s.seen.length).length >= 60; }

  /** The finest zoom whose tiles round the middle of the view have come; BASE or less: the whole world at zoom 3 or 2, 0: only what is on board. */
  get stands() {
    const { x: nx, y: ny } = this.size, [u, v] = this.mid, { world } = this.got, { zooms, at, keys, since } = this.land;
    for (let layer = zooms.length - 1; layer >= 0; layer--) {
      const z = zooms[layer], n = at[layer].w;
      if (!n) continue;
      const x = Math.round(u * n) - 2, y = Math.min(n - 2, Math.max(0, Math.round(v * n) - 1));
      let all = true;
      for (let i = 0; i < 8 && all; i++) {
        const tx = x + (i % 4), ty = y + (i >> 2), slot = (layer * ny + wrap(ty, ny)) * nx + wrap(tx, nx);
        all = keys[slot] === `${z}/${tx}/${ty}` && since[slot] >= 0;
      }
      if (all) return z;
    }
    return world.every((g) => g === 2) ? BASE : world.every(Boolean) ? 2 : 0;
  }

  dispose() {
    this.sleep();
    for (const { image } of this.pieces) image.close();
    this.pieces = [];
    for (const t of [this.world, this.night, this.cloud]) t.dispose();
    this.land.shares.dispose();
    this.lit.shares.dispose();
  }
}
