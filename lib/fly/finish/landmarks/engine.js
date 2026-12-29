import { Box3, BufferAttribute, BufferGeometry, Group, InterleavedBufferAttribute, Sphere, Vector3 } from 'three';
import { registerBuildingLayer } from '../../building-contact.js';
import { mercatorScale } from '../../coords.js';
import { trueHorizontalK } from '../../true-scale.js';
import { openTexturePack } from '../texture-pack.js';
import { bridgeLine } from './bridge-line.js';
import { CardBuffer, PieceMesh } from './card.js';
import { createContacts } from './contact.js';
import { openPlace, readFloats, readTriangles, readVertices } from './file.js';
import { levelGround } from './level.js';
import { createLights } from './lights.js';
import { SURFACE_UNIFORMS, createLandmarkDepth, createLandmarkMaterial, placeUniforms } from './material.js';
import { lampMoment, lampsOf } from './night.js';
import { US_LANDMARKS_ON } from '../../finish-line.js';
import { PLACES, SITES, US_PLACES } from './sites.js';
import { BLOCK, FACADES, PLAIN } from './surfaces.js';
import { createWires } from './wires.js';

/**
 * Draws the landmarks near the player (art/finish/landmarks makes them). A place is one mesh for everything solid,
 * one for cables, one for lamps. All levels of detail lie on the card from the start; what changes in flight is which
 * pieces of the index are drawn: the level each landmark is at, and both while one takes over from the other. The old
 * model or the mapped tower stays until its successor is on the card.
 */
const LOAD_M = 45000, FREE_M = 70000, TOWN_M = 10500, TOWN_FADE_M = 2500, NEAR_M = 1300, FAR_M = 5200, SLACK = 1.12, FADE_SEC = 0.6, SHADOW_M = 6000, OWN_SHADOW_M = 250, FAR_SHADOW_M = 2500;
const R = 6378137, RAD = Math.PI / 180, SHOWN = Object.entries(PLACES).filter(([id, p]) => !p.off && (US_LANDMARKS_ON || !US_PLACES.has(id)));
const merc = (lat, lon) => [R * lon * RAD, -R * Math.asinh(Math.tan(lat * RAD))];

const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
/** Does a thing that may fail on a busy PC or a bad line, again and again with longer pauses while `wanted`. */
async function persist(what, job, wanted) {
  for (let n = 1; wanted(); n++) {
    try { return await job(); } catch (error) { console.warn(`[landmarks] ${what}, try ${n}`, error); await pause(Math.min(60000, 1000 * 2 ** n)); }
  }
}

let index;
/**
 * Eases a landmark onto the drawn terrain `g`, once a fine tile lies there; until then it stands at the height measured for
 * its file. While the world loads a coarse tile answers with the mean height of half a state: towers stood 300 m up in the air.
 */
export function settle(it, g, dt) {
  if (g && Number.isFinite(g.elev) && g.tileZ >= 12) it.ground = g.elev + (it.site.lift ?? 0);
  if (it.ground === undefined) return;
  const off = it.ground - it.y, most = Math.max(2, Math.abs(off)) * dt;
  it.y += Math.max(-most, Math.min(most, off));
}

/** The sheets: usable at once in their average colours, sharp when `sharp` is called. */
async function openSurfaces(gl, wanted, usable, sharp) {
  const pack = await persist('surfaces', () => openTexturePack('/finish/landmarks/sheets/pack.json', gl), wanted), u = SURFACE_UNIFORMS;
  if (!pack) return;
  u.uKitA.value = pack.maps.A;
  u.uKitD.value = pack.maps.D;
  FACADES.forEach((f, i) => {
    u.uFam.value[i * 4].set(f.bay, f.storey, pack.layer(`${f.like ?? f.name}-shaft`), pack.layer(`${f.like ?? f.name}-trim`));
    u.uFam.value[i * 4 + 1].fromArray(f.glass);
    u.uFam.value[i * 4 + 2].fromArray(f.belt);
    u.uFam.value[i * 4 + 3].set(...f.window, f.use);
  });
  PLAIN.forEach((p, i) => u.uPlain.value[i].set(pack.layer(p.name), p.bump, p.holes ? 1 : 0, p.size));
  usable();
  if (await persist('sheets', () => pack.request(), wanted)) sharp();
}

export class Place {
  constructor(id, file, parent, gl) {
    this.id = id;
    const { lat, lon } = PLACES[id];
    [this.x, this.z] = merc(lat, lon);
    this.k = trueHorizontalK(mercatorScale(lat));
    this.uniforms = placeUniforms(this.k);
    this.group = new Group();
    this.group.name = `landmarks-${id}`;
    this.group.position.set(this.x, 0, this.z);
    parent.add(this.group);
    this.file = file;
    this.dirty = false;
    this.items = SITES.filter((s) => s.place === id && s.enabled !== false && file.landmarks.some((l) => l.id === s.id)).map((site, n) => {
      const mark = file.landmarks.find((l) => l.id === site.id), [x, z] = merc(site.lat, site.lon);
      return { site, mark, n, start: [], x: x - this.x, z: z - this.z, y: site.foot === 'ground' ? mark.ground + (site.lift ?? 0) : site.foot, level: -1, from: -1, t: 1 };
    });
    // Neighbours lie next to each other in the index: at the same level they are one piece.
    const reach = (c) => Math.max(...this.items.map((i) => i[c])) - Math.min(...this.items.map((i) => i[c])), long = reach('x') > reach('z') ? 'x' : 'z';
    this.row = [...this.items].sort((a, b) => a[long] - b[long]);
    this.work = this.build(gl);
  }

  /** Unpacks for a few milliseconds a frame, more of them behind a curtain. */
  unpack(ms) { for (const t0 = performance.now(); !this.mesh && performance.now() - t0 < ms;) this.work.next(); }

  /** Everything onto the card, a step at a time, the far level of all first. */
  * build(gl) {
    const count = (key) => this.items.reduce((s, it) => s + it.mark.levels.reduce((q, l) => q + l[key], 0), 0), vertices = count('vertices'), indices = count('indices');
    const position = new CardBuffer(gl, vertices * 12), rest = new CardBuffer(gl, vertices * 24), index = new CardBuffer(gl, indices * 4, true);
    this.buffers = [position, rest, index];
    let v = 0, i = 0;
    for (const level of [2, 1, 0]) for (const it of this.row) {
      const l = it.mark.levels[level];
      for (let b = 0; b < l.v.length; b++) {
        const [p, r] = readVertices(this.file, it.mark, level, b, it.n * 3 + level);
        position.write((v + b * BLOCK) * 12, p); rest.write((v + b * BLOCK) * 24, r);
        if (it.site.hand) (it.hands ??= []).push([v + b * BLOCK, p, r]);
        yield;
      }
      index.write(i * 4, readTriangles(this.file, it.mark, level, v));
      it.start[level] = i; i += l.indices; v += l.vertices;
      yield;
    }
    this.contacts = createContacts(this);
    yield;
    this.wires = createWires(this, readFloats);
    yield;
    this.lights = createLights(this, readFloats);
    yield;
    const geometry = new BufferGeometry(), bytes = rest.as(gl.BYTE, 1, 24, vertices), plain = rest.as(gl.UNSIGNED_BYTE, 1, 24, vertices);
    geometry.setAttribute('position', position.as(gl.FLOAT, 4, 3, vertices));
    geometry.setAttribute('aLmUv', new InterleavedBufferAttribute(rest.as(gl.SHORT, 2, 12, vertices), 2, 2, true));
    for (const [name, data, size, offset] of [['normal', bytes, 4, 0], ['color', plain, 3, 8], ['aLmSky', plain, 1, 11], ['aLmA', plain, 4, 12], ['aLmB', plain, 4, 16], ['aLmN', plain, 4, 20]]) geometry.setAttribute(name, new InterleavedBufferAttribute(data, size, offset, true));
    geometry.setIndex(Object.assign(index.as(gl.UNSIGNED_INT, 4, 1, indices), { array: new Uint32Array(0) })); // pace/submit.js reads its kind there and threw without it
    geometry.boundingSphere = new Sphere(new Vector3(), Infinity);
    geometry.boundingBox = new Box3();
    this.mesh = new PieceMesh(geometry, createLandmarkMaterial(this.uniforms), this.items.length * 2);
    this.mesh.name = `landmarks-${this.id}-solid`;
    this.mesh.userData.placeUniforms = this.uniforms; // LAND's cars look up the road's height (land/decks.js)
    this.mesh.customDepthMaterial = createLandmarkDepth(this.uniforms);
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.group.add(this.mesh);
    this.file = null;
  }

  /** Which pieces the eye sees and which throw the shadows. */
  choose() {
    const { eye, sun } = this.mesh;
    eye.clear(); sun.clear();
    for (const level of [2, 1, 0]) for (const it of this.row) {
      const { indices } = it.mark.levels[level];
      if (it.seen > 0 && (it.level === level || (it.t < 1 && it.from === level))) eye.add(it.start[level], indices);
      if (it.shade === level) sun.add(it.start[level], indices);
    }
    this.mesh.show(eye);
    this.mesh.visible = eye.n > 0;
    this.mesh.castShadow = sun.n > 0;
    this.dirty = false;
  }

  update(dt, { eye, terrain, night, clock, runtime }) {
    if (!this.mesh) { this.unpack(runtime.worldLoading ? 12 : 1); return; }
    const moment = lampMoment(night, clock), relit = moment !== this.moment;
    let asked = false;
    this.moment = moment;
    const town = runtime.city?.towersM ?? TOWN_M; // how far the city draws its own towers: none of ours stands alone on the horizon
    const site = this.uniforms.uLmSite.value, lamp = this.uniforms.uLmLamp.value, k = this.k;
    for (const it of this.items) {
      const [x0, y0, z0, x1, y1, z1] = it.mark.box, px = (eye.x - this.x - it.x) / k, py = eye.y - it.y, pz = (eye.z - this.z - it.z) / k;
      const d = it.distance = Math.hypot(Math.max(x0 - px, 0, px - x1), Math.max(y0 - py, 0, py - y1), Math.max(z0 - pz, 0, pz - z1));
      if (it.site.foot === 'ground') { // each once a second, one a frame
        const ask = (it.wait = (it.wait ?? 0) - dt) <= 0 && !asked;
        if (ask) { asked = true; it.wait = 1; }
        settle(it, ask ? terrain?.getGroundAt?.(it.site.lon, it.site.lat) : null, dt);
      }
      if (it.site.ride) this.ride(it, clock.seconds);
      if (it.hands) this.point(it, clock);
      if (it.site.turn) this.uniforms.uLmTurn.value.set(it.n * 3, -Math.sin(it.site.yaw * RAD), Math.cos(it.site.yaw * RAD), ((clock.seconds / it.site.turn) % 1) * 2 * Math.PI);
      if (it.t < 1) {
        it.t = Math.min(1, it.t + dt / FADE_SEC);
        if (it.t === 1) this.dirty = true;
      } else {
        const near = NEAR_M * (it.level === 0 ? SLACK : 1), far = FAR_M * (it.level === 2 ? 1 / SLACK : 1), want = d < near ? 0 : d < far ? 1 : 2;
        if (want !== it.level) { it.from = it.level; it.level = want; it.t = 0; this.dirty = true; }
      }
      const shade = d > SHADOW_M * (it.shade === 2 ? SLACK : 1) ? -1 : d > FAR_SHADOW_M * (it.shade === 1 ? SLACK : 1) ? 2 : d < OWN_SHADOW_M && it.site.bend !== 'line' ? it.level : 1;
      if (shade !== it.shade) { it.shade = shade; this.dirty = true; }
      const seen = it.site.town ? Math.min(1, Math.max(0, 1 - (d - town) / TOWN_FADE_M)) : 1;
      if (seen > 0 !== it.seen > 0) this.dirty = true;
      it.seen = seen;
      for (let level = 0; level < 3; level++) {
        const fade = level === it.level ? Math.max(it.t, 0.001) * seen : level === it.from && it.t < 1 ? -Math.max(it.t, 0.001) : 0;
        site[it.n * 3 + level].set(it.x, it.y, it.z, fade);
      }
      if (relit) it.lamps = lampsOf(it.site, night, clock);
      it.lamps.forEach((c, g) => lamp[it.n * 3 + g].set(c[0], c[1], c[2], g === 0 ? (it.site.bend === 'line' ? 1 : 0) : seen));
    }
    if (this.dirty) this.choose();
    this.wires.update(eye, night, runtime);
    this.lights.update(eye, night, clock, runtime);
  }

  /** Clock hands at the local minute: each turns about the axis of its dial, and a new minute sends a few hundred vertices. */
  point(it, { hour, month }) {
    const summer = month > 3 && month < 11 ? 1 : 0, step = Math.round((it.site.hand === 'hour' ? ((hour + summer) % 12) / 12 : hour % 1) * 720); // the dial's own hour from April to October
    if (step === it.step) return;
    it.step = step;
    const a = (-step / 720) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), axes = [0, 90, 180, 270].map((d) => [-Math.sin((it.site.yaw + d) * RAD), Math.cos((it.site.yaw + d) * RAD)]);
    for (const [first, position, rest] of it.hands) {
      const p = position.slice(), r = rest.slice(), normals = new Int8Array(r.buffer);
      const spin = (out, at, [x, z]) => { const px = out[at], py = out[at + 1], pz = out[at + 2], along = (px * x + pz * z) * (1 - c); out[at] = px * c - z * py * s + x * along; out[at + 1] = py * c + (z * px - x * pz) * s; out[at + 2] = pz * c + x * py * s + z * along; };
      for (let v = 0; v < p.length; v += 3) { const axis = axes.reduce((m, n) => (n[0] * p[v] + n[1] * p[v + 2] > m[0] * p[v] + m[1] * p[v + 2] ? n : m)); spin(p, v, axis); spin(normals, v * 8, axis); }
      this.buffers[0].write(first * 12, p); this.buffers[1].write(first * 24, r);
    }
  }

  /** A cabin on its rope: to the far station and back, slow at both ends. */
  ride(it, seconds) {
    const { to: [dx, dz, dy], sag, seconds: way, phase, right } = it.site.ride, t = (seconds / (2 * way) + phase) % 1, u = Math.min(1, Math.max(0, (t < 0.5 ? 2 * t : 2 - 2 * t) * 1.08 - 0.04)), s = u - (0.6 * Math.sin(2 * Math.PI * u)) / (2 * Math.PI), l = Math.hypot(dx, dz);
    it.base ??= [it.x, it.y, it.z];
    // A vertical lift has no horizontal track or lateral offset.
    const offset = l ? right / l : 0;
    it.x = it.base[0] + (dx * s - dz * offset) * this.k;
    it.y = it.base[1] + dy * s - 4 * sag * s * (1 - s);
    it.z = it.base[2] + (dz * s + dx * offset) * this.k;
  }

  dispose() {
    this.group.removeFromParent();
    this.group.clear(); // others keep the mesh on lists of their own and ask for its parent (land/decks.js): in a group that is gone it would be drawn on, without buffers
    this.wires?.dispose();
    this.lights?.dispose();
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.customDepthMaterial.dispose(); }
    for (const b of this.buffers ?? []) b.dispose();
  }
}

/**
 * The longest program of a visit (171 KB, twelve seconds of a first one) began only when the first place had come and lay on the card, seven seconds after
 * the engine stood, and the curtain waited for it. A mesh of the same kind with nothing in it asks for it as soon as a place is within reach
 * (warmForLaunch 'first', composer-preflight.js), and keeps it: the places that come share it, and so does the next jump.
 */
export function landmarkFirst() {
  const geometry = new BufferGeometry(), uniforms = placeUniforms(1);
  for (const [name, size] of [['position', 3], ['normal', 4], ['color', 3], ['aLmUv', 2], ['aLmSky', 1], ['aLmA', 4], ['aLmB', 4], ['aLmN', 4]]) geometry.setAttribute(name, new BufferAttribute(new Float32Array(size), size));
  const mesh = new PieceMesh(geometry, createLandmarkMaterial(uniforms), 1);
  mesh.customDepthMaterial = createLandmarkDepth(uniforms);
  Object.assign(mesh, { name: 'landmarks-first', receiveShadow: true, castShadow: true, frustumCulled: false, visible: false });
  mesh.userData.warmForLaunch = 'first';
  return mesh;
}

export function createLandmarks({ gl, runtime, parent, terrain }) {
  let first = null;
  const places = new Map(), loading = new Set(), failed = new Map(); // failed: place -> [how often, when to try again]
  let surfaces = false, sharp = false, alive = true, near = null, since = performance.now();
  openSurfaces(gl, () => alive, () => { surfaces = true; }, () => { sharp = true; });
  const stands = (id) => { const p = places.get(id); return !!p && (p.items.length === 0 || (surfaces && !!p.mesh && p.items.every((i) => i.level >= 0 || i.distance > 12000))); };
  const collect = (columns, x, z, r, bottom, surfaces) => { for (const p of places.values()) p.contacts?.collect(columns, x, z, r, bottom, surfaces); };
  const release = registerBuildingLayer(runtime, collect), unlevel = levelGround(terrain);
  const arrived = runtime.arrivals?.expect('landmarks', () => api.waiting !== true, { waitMs: 15000 });
  // With a lost context the buffers are gone: the places load again, from the browser's store.
  const again = () => { for (const p of places.values()) p.dispose(); places.clear(); };
  gl.domElement?.addEventListener('webglcontextrestored', again);
  const api = runtime.landmarks = {
    /** Everything within reach stands, with its sheets. */
    get ready() { return !!near && sharp && near.every(stands); },
    /** The loading curtain stays for landmarks within reach, for fifteen seconds at most. */
    get waiting() { return since > 0 && performance.now() - since < 15000; },
    /** Everything that stands: { id, site, x, y, z, topY } in scene coordinates. */
    get standing() { return [...places.values()].flatMap((p) => (p.mesh ? p.items.filter((i) => i.level >= 0).map((i) => ({ id: i.site.id, site: i.site, level: i.level, x: p.x + i.x, y: i.y, z: p.z + i.z, topY: i.y + i.mark.box[4], distanceM: i.distance })) : [])); },
    places,
    /** Room under a bridge, for courses (bridge-line.js). */
    bridgeLine,
    stats: { triangles: 0, places: 0 },
  };
  async function load(id) {
    loading.add(id);
    try {
      index ??= fetch('/finish/landmarks/places.json', { signal: AbortSignal.timeout(20000) }).then((r) => { if (!r.ok) throw new Error(`index ${r.status}`); return r.json(); });
      const name = (await index)[id];
      if (name) { const file = await openPlace(`/finish/landmarks/${name}`); if (alive && !places.has(id)) places.set(id, new Place(id, file, parent, gl.getContext())); } else places.set(id, { items: [], update() {}, dispose() {} });
    } catch (error) {
      const n = (failed.get(id)?.[0] ?? 0) + 1;
      index = undefined;
      failed.set(id, [n, performance.now() + Math.min(60000, 1000 * 2 ** n)]);
      console.warn(`[landmarks] ${id}, try ${n}`, error);
    }
    loading.delete(id);
  }
  return {
    update(dt, { eye, night, clock }) {
      const kit = SURFACE_UNIFORMS.uCityKit;
      if (sharp && kit.value < 1) SURFACE_UNIFORMS.uCityFocus.value.fill(kit.value = Math.min(1, kit.value + dt));
      const now = performance.now();
      near = [];
      for (const [id, p] of SHOWN) {
        const [x, z] = merc(p.lat, p.lon), d = Math.hypot(eye.x - x, eye.z - z) / mercatorScale(p.lat) - p.radiusM;
        if (d < LOAD_M) near.push(id);
        if (d < LOAD_M && !places.has(id) && !loading.has(id) && !(now < failed.get(id)?.[1])) load(id);
        else if (d > FREE_M && places.has(id)) { places.get(id).dispose(); places.delete(id); }
      }
      if (near.length && !first) parent.add((first = landmarkFirst()));
      if (near.every(stands)) since = 0; else if (!since) since = now;
      if (!surfaces) { for (const p of places.values()) p.unpack?.(2); return; }
      let triangles = 0;
      for (const p of places.values()) {
        p.update(dt, { eye, terrain, night, clock, runtime });
        triangles += p.mesh ? p.mesh.eye.total / 3 : 0;
      }
      api.stats.triangles = triangles; api.stats.places = places.size;
    },
    dispose() {
      alive = false;
      release();
      unlevel();
      arrived?.();
      gl.domElement?.removeEventListener('webglcontextrestored', again);
      again();
      if (first) { first.removeFromParent(); first.geometry.dispose(); first.material.dispose(); first.customDepthMaterial.dispose(); }
      delete runtime.landmarks;
    },
  };
}
