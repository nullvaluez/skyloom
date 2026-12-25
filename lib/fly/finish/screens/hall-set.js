import { Matrix3, Matrix4, Mesh, Vector3 } from 'three';
import { addStage, setMover } from '../image/api.js';
import { graphicsReviewOn } from '../../satellite-visuals.js';
import { openTexturePack } from '../texture-pack.js';
import { AircraftShade } from './hall-cast.js';
import { enterHall, exhibitUniforms } from './hall-exhibit.js';
import { hallLight } from './hall-light.js';
import { loadHallMeshes } from './hall-load.js';
import { hallMaterial, hallUniforms } from './hall-material.js';
import { HallMirror } from './hall-mirror.js';
import { HallProbe } from './hall-probe.js';

const TILE_LAYERS = [0, 1, 2, 3, 4, 5];
const turn = new Matrix4(), toRoom = new Vector3();

/**
 * One hall, S or L: its meshes, its light, its mirror. Hall.jsx mounts `room` (which slides away at the launch) and
 * calls update() once a frame; the pictures it needs on the side are drawn from IMAGE's frame (or by the caller).
 */
export class HallSet {
  static async load(gl, name, mover) {
    const [{ meta, parts }, tiles, map] = await Promise.all([
      loadHallMeshes(name), openTexturePack('/finish/screens/hall-tiles/pack.json', gl), openTexturePack(`/finish/screens/${name}-light/pack.json`, gl),
    ]);
    tiles.request(TILE_LAYERS); // these sharpen as they come; without its light the hall is nothing, but its shaders can be made
    const set = new HallSet(gl, name, mover, meta, parts, tiles, map);
    map.request().then(() => { set.bright = true; });
    return set;
  }

  constructor(gl, name, mover, meta, parts, tiles, map) {
    Object.assign(this, { gl, name, mover, meta, parts, tiles, map, size: name.endsWith('l') ? 'L' : 'S' });
    const u = this.u = hallUniforms(this.size, meta.scale);
    u.uTiles.value = tiles.maps.albedo;
    u.uTilesN.value = tiles.maps.normal;
    u.uLightMap.value = map.maps.light;
    this.meshes = parts.map((p) => {
      const mesh = new Mesh(p.geometry, hallMaterial(u, p.light, { ...p, mover }));
      mesh.name = `hall-${p.name}`;
      mesh.position.set(...p.origin);
      mesh.renderOrder = p.glass ? 1 : -1000; // first, so that the world behind the walls is never shaded
      mesh.frustumCulled = false;
      return mesh;
    });
    this.hands = ['hour', 'minute'].map((h) => this.meshes.find((m) => m.name === `hall-clock-${h}`)); // the clock beside the rear door
    this.mirror = new HallMirror(gl);
    this.probe = new HallProbe(gl);
    this.shade = new AircraftShade(gl);
    u.uBulb = { value: Array.from({ length: meta.lamps.length / 3 }, (_, i) => new Vector3(meta.lamps[3 * i], meta.lamps[3 * i + 2], -meta.lamps[3 * i + 1])) };
    u.uBulbPower = { value: this.size === 'L' ? 318 : 79.6 }; // W a steradian, as in the bake
    u.uToRoom = { value: new Matrix3() };
    this.shared = exhibitUniforms(u);
    this.exhibit = null;
    this.fresh = true;
    this.bright = false; // its light has come
    if (graphicsReviewOn()) window.__flyHall = this;
    this.offStage = addStage({ name: 'hall-aside', order: 100, run: (ctx) => this.aside(ctx.scene, ctx.camera, ctx.view.projection, ctx.view.renderW, ctx.view.renderH, ctx.view.jitter) });
  }

  /** An aircraft that will stand here: its materials learn the room, with an environment map from the start. */
  prepare(root, light) {
    const lit = enterHall(root, this.shared);
    for (const m of lit) m.envMap ??= light;
    return lit;
  }

  /** The aircraft that stands in it. `key` names its shape, facts its size. */
  show(root, key, facts) {
    this.exhibit = { root, key, facts, lit: this.prepare(root, this.probe.out?.texture ?? null) };
  }

  /** `group` carries the stage frame, `room` in it everything that slides. */
  update(group, room, camera, runtime, exposure, dt) {
    const { u, hands } = this, { stage, sky } = runtime;
    hands[0].rotation.z = (stage.hours / 6) * Math.PI;
    hands[1].rotation.z = ((stage.hours * 60) / 30) * Math.PI;
    this.group = group;
    this.room = room;
    u.uStageInv.value.copy(room.matrixWorld).invert();
    u.uEye.value.copy(camera.position).applyMatrix4(u.uStageInv.value);
    u.uToTrue.value.setFromMatrix4(turn.makeRotationY(-stage.heading));
    u.uToRoom.value.copy(u.uToTrue.value); // v * m turns a true direction back into the room's
    u.uSlide.value = stage.slide;
    u.uDoor.value.w = stage.doorRear;
    u.uDoorFront.value = stage.doorFront;
    this.leaves(stage.doorRear, stage.doorFront);
    const e = runtime.cinemaEnvironment?.exposure ?? 1; // what every shader of the world multiplies by
    this.level = hallLight(u, stage, sky, this.size, exposure * e, this.fresh ? 1 : dt);
    this.fresh = false;
    this.k = stage.k ?? 1;
    this.key = [stage.doorRear, stage.doorFront, stage.lamps, ...sky.light.sunDir, stage.heading, sky.light.horizon[1], sky.air.sunEye].map((v) => Math.round(v * 40)).join();
    if (this.mover) setMover(this.mover, room.matrixWorld);
    const x = this.exhibit;
    if (!x) return;
    for (const m of x.lit) {
      if (this.probe.out) m.envMap = this.probe.out.texture;
      m.envMapIntensity = this.probe.level ? this.level / this.probe.level : 1;
      const glass = m.userData.glint;
      if (!glass?.uGlint) continue;
      glass.uExposure.value = u.uGain.value.y;
      glass.uGlint.value.copy(u.uSun.value).multiplyScalar(0.5);
      glass.uGlintDir.value.copy(toRoom.copy(u.uSunDir.value).applyMatrix3(u.uToTrue.value));
    }
  }

  /** Nobody sees it: no mirror, no light. */
  rest() { this.group = null; }

  /** Slide the leaves: 0 shut, 1 parked at the sides. */
  leaves(rear, front) {
    const half = this.meta.door / 2, leaf = half / 4, at = this.u.uLeaf.value;
    for (let i = 0; i < 8; i++) {
      const side = i < 4 ? -1 : 1, k = i < 4 ? i : 7 - i, shut = -half + leaf * (i + 0.5);
      const parked = side * (half - leaf * 0.55 - k * leaf * 0.2);
      at[i] = shut + (parked - shut) * rear;
      at[i + 8] = shut + (parked - shut) * front;
    }
  }

  /** The pictures on the side, in the frame, before the world is drawn. */
  aside(scene, camera, projection, w, h, jitter) {
    if (!this.group) return;
    const { gl, u, k, exhibit } = this;
    const mid = (exhibit?.facts.clearanceM ?? 2) + 0.3;
    if (!this.probe.out) this.probe.whole(gl, this.room, u, k, mid, this.key, this.level);
    else this.probe.update(gl, this.room, u, k, mid, this.key, this.level);
    if (exhibit) this.shade.update(gl, exhibit.key, exhibit.root, this.group, exhibit.facts, u);
    this.mirror.render(gl, scene, camera, projection, this.group, u, k, w, h, jitter);
  }

  dispose() {
    this.offStage();
    this.mirror.dispose();
    this.probe.dispose();
    this.shade.dispose();
    for (const m of this.meshes) { m.material.dispose(); m.geometry.dispose(); }
    this.map.dispose();
  }
}
