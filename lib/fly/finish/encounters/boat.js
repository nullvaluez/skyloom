import { BufferAttribute, BufferGeometry, Euler, Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3, Vector4 } from 'three';
import '../image/api.js';
import { applyBend } from '../../toy-world/world-bend.js';
import { KINDS, unpackBoat } from './boat-file.js';
import { SPEED, sails } from './salute.js';
import { Spray, ragsInTurns } from './spray.js';

/**
 * Station 09, a fire boat that belongs to its water: it lies there on its days, steams up and down its track, and gives a salute from five monitors
 * (salute.js, spray.js); on December evenings it is hung with lights and leads two others (rigging.js). One draw for a hull, whatever level of it is
 * seen; it rides the waves the game's own water has.
 */
const LONG = 29.7, BEAM = 8.7, NEAR = 260, MID = 900, SLACK = 1.12, FADE = 0.7; // m; m from the eye up to which the finest hull is drawn, and the middle one; s in which one takes over from the other
/** Who follows in the parade: metres astern, to starboard, the colour of the hull. */
const ESCORTS = [{ astern: 54, beside: 8, coat: [0.02, 0.07, 0.2] }, { astern: 101, beside: -7, coat: [0.3, 0.32, 0.33] }];
const once = (text, from, to) => { if (text.split(from).length !== 2) throw new Error(`fire boat: ${from} changed`); return text.replace(from, () => to); };
const IS = (name) => `kind == ${KINDS.indexOf(name)}`;

/** uShow: how much of each level one sees (1 all, 0 to 1 coming, -1 to 0 going); uLamps: night 0..1, the blue lamps 0..1, how bright a lamp has to be for the eye of the picture; uCoat: colour instead of the red, below 0: red. */
function hullMaterial(uniforms) {
  const m = new MeshStandardMaterial({ roughness: 0.4, metalness: 0, side: 2 }); m.name = 'encounter-boat'; applyBend(m); const bend = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    bend(s, r); Object.assign(s.uniforms, uniforms);
    s.vertexShader = once(once(s.vertexShader, '#include <common>', '#include <common>\nattribute vec4 aWay, aInk; varying vec4 vInk; varying float vLevel;'), '#include <begin_vertex>', '#include <begin_vertex>\nvInk = aInk; vLevel = aWay.w * 127.;');
    s.vertexShader = once(s.vertexShader, '#include <beginnormal_vertex>', 'vec3 objectNormal = aWay.xyz;\n#ifdef USE_TANGENT\nvec3 objectTangent = tangent.xyz;\n#endif');
    let g = once(s.fragmentShader, '#include <common>', '#include <common>\n#include <fly_image>\nuniform vec3 uShow, uCoat; uniform vec4 uLamps; varying vec4 vInk; varying float vLevel; float boatRough = .4, boatMetal = 0.; vec3 boatGlow = vec3(0.);');
    g = once(g, '#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n{ float show = vLevel < .5 ? uShow.x : vLevel < 1.5 ? uShow.y : uShow.z; if (show < 0.) flyFadeOut(-show); else if (show < .999) flyFadeIn(show); }');
    g = once(g, '#include <map_fragment>', `int kind = int(vInk.a * 255. + .5); vec3 tone = vInk.rgb * vInk.rgb; if (uCoat.r >= 0. && tone.r > 2.4 * tone.g + .02) tone = uCoat * tone.r * 1.7;
if (${IS('Satin metal')}) { boatRough = .32; boatMetal = .7; } else if (${IS('Bridge glass')}) { boatRough = .07; tone *= .6; boatGlow = vec3(1., .70, .36) * .55 * uLamps.x * uLamps.z; }
else if (${IS('Work lights')}) boatGlow = vec3(1., .87, .56) * mix(.5, 5., uLamps.x) * uLamps.z; else if (${IS('Starboard')}) boatGlow = vec3(.02, 1., .36) * mix(2., 7., uLamps.x) * uLamps.z; else if (${IS('Port')}) boatGlow = vec3(1., .02, .01) * mix(2., 7., uLamps.x) * uLamps.z;
else if (${IS('Blue flash')}) boatGlow = vec3(.05, .26, 1.) * (.3 + 26. * uLamps.y) * uLamps.z;
diffuseColor.rgb = tone;`);
    g = once(g, '#include <roughnessmap_fragment>', 'float roughnessFactor = boatRough;'); g = once(g, '#include <metalnessmap_fragment>', 'float metalnessFactor = boatMetal;'); s.fragmentShader = once(g, '#include <emissivemap_fragment>', 'totalEmissiveRadiance += boatGlow;');
  };
  m.customProgramCacheKey = () => `encounter-boat-1|${key}`; return m;
}
/** The blue lamps: two quick flashes, a pause. */
const flash = (t) => { const x = (t / 1.15) % 1; return x < 0.09 || (x > 0.17 && x < 0.26) ? 1 : 0; };
const turn = new Quaternion(), rocks = new Quaternion(), lean = new Euler(), size = new Vector3(), up = new Vector3(0, 1, 0), swell = { height: 0, dx: 0, dz: 0 };

export { ragsInTurns };
export class FireBoat {
  /** rags: what ragsInTurns() gave, or nothing: then they are made in this picture; buffer: public/finish/encounters/boat.bin; parent: a group that stands still; wakeOf: sailingWake of physics/ship/wake.js, or null: then it leaves none; waves: (x, z, out) -> { height, dx, dz } of the drawn water, or null. */
  constructor({ parent, buffer, rags, wakeOf = null, waves = null }) {
    const { position, normal, ink, index, levels } = unpackBoat(buffer), g = new BufferGeometry(); Object.assign(this, { waves, levels, level: 2, from: -1, change: 1, at: { x: 0, z: 0 }, caster: { center: new Vector3(), radius: 0, meshes: [] } });
    g.setAttribute('position', new BufferAttribute(position, 3)); g.setAttribute('aWay', new BufferAttribute(normal, 4, true)); g.setAttribute('aInk', new BufferAttribute(ink, 4, true)); g.setIndex(new BufferAttribute(index, 1));
    this.uniforms = { uShow: { value: new Vector3(0, 0, 1) }, uLamps: { value: new Vector4(0, 0, 1, 0) }, uCoat: { value: new Vector3(-1, 0, 0) } };
    this.afloat = (geometry, uniforms) => { const m = Object.assign(new Mesh(geometry, hullMaterial(uniforms)), { name: 'encounter-boat', castShadow: true, receiveShadow: true, frustumCulled: false, matrixAutoUpdate: false, visible: false }); m.userData.flySunLimit = 0; return m; }; this.hull = this.afloat(g, this.uniforms); // it moves: never in the shadow maps that are kept
    this.group = new Group(); this.group.name = 'encounter-station'; this.group.add(this.hull); parent.add(this.group); this.spray = new Spray(this.group, rags); this.wake = wakeOf?.({ name: 'encounter-wake', long: LONG, beam: BEAM, behind: 420 }) ?? null; if (this.wake) this.group.add(this.wake.mesh); this.caster.meshes = [this.hull];
    this._range();
  }
  _range() { const both = this.change < 1 ? [this.level, this.from] : [this.level], first = Math.min(...both.map((l) => this.levels[l][0])), last = Math.max(...both.map((l) => this.levels[l][0] + this.levels[l][1])); this.hull.geometry.setDrawRange(first, last - first); }

  /**
   * frame: { kind, t: seconds since its last turn began, lasts, seen: 0..1 by the distance, pumps: 0..1, x, z: the middle of the track (scene, absolute), level: of its water, y: of the drawn water in the bent world there, heading: degrees of this turn,
   * k: scene units a metre, rows, dt, wind: [x, z] m/s towards, sunny, night: 0..1, light: what a lamp has to shine for the eye of the picture, eye: { x, y, z } of the camera as x and z are }, or null.
   */
  update(frame) {
    const { hull, spray, wake } = this, on = !!frame && frame.seen > 0.002; hull.visible = on; this.near = Infinity; if (!on || frame.kind !== 'parade') { this.lights?.update(null); for (const e of this.escorts ?? []) e.visible = false; } if (!on) { spray.update(null); if (wake) wake.mesh.visible = false; return; }
    const { kind, t, lasts, seen, x, z, level, y, k, dt, wind, night, light = 1 } = frame, speed = SPEED[kind], a = (frame.heading * Math.PI) / 180, course = [Math.sin(a), -Math.cos(a)], { along, v, round } = sails(t, lasts, speed), { at } = this; at.x = x + course[0] * along * k; at.z = z + course[1] * along * k;
    const { eye } = frame, far = Math.hypot((eye.x - at.x) / k, eye.y - level, (eye.z - at.z) / k), bow = a + round * Math.PI; this.near = far;
    // How it lies in the water: the waves under its bow and its sides, slowly, for it is heavy; and the push of the pumps.
    const w = this.waves?.(at.x, at.z, swell), s = Math.sin(bow), c = Math.cos(bow), calm = Math.min(1, dt * 1.6), pitch = w ? 0.45 * (w.dx * s - w.dz * c) : 0.006 * Math.sin(t * 0.9), roll = w ? 0.55 * (w.dx * c + w.dz * s) : 0.012 * Math.sin(t * 0.7 + 1), lift = w ? 0.6 * w.height : 0.05 * Math.sin(t * 0.8);
    this.rides ??= { pitch, roll, lift }; for (const [key, want] of [['pitch', pitch], ['roll', roll], ['lift', lift]]) this.rides[key] += ((Number.isFinite(want) ? want : 0) - this.rides[key]) * calm;
    turn.setFromAxisAngle(up, Math.PI / 2 - bow).multiply(rocks.setFromEuler(lean.set(this.rides.roll, 0, this.rides.pitch + 0.004 * v, 'YXZ'))); hull.matrix.makeTranslation(at.x, level + this.rides.lift, at.z).multiply(new Matrix4().makeScale(k, 1, k)).multiply(new Matrix4().makeRotationFromQuaternion(turn)); hull.matrixWorldNeedsUpdate = true;
    // Which hull: never exchanged at once.
    if (this.change < 1) { this.change = Math.min(1, this.change + dt / FADE); if (this.change === 1) this._range(); } else { const want = far < NEAR * (this.level === 0 ? SLACK : 1) ? 0 : far < MID * (this.level === 2 ? 1 / SLACK : 1) ? 1 : 2; if (want !== this.level) { this.from = this.level; this.level = want; this.change = this.fresh ? 0 : 1; this._range(); } } this.fresh = true;
    const show = [0, 0, 0]; show[this.level] = this.change < 1 ? Math.max(0.001, this.change) : seen; if (this.change < 1) show[this.from] = -Math.max(0.001, this.change); this.uniforms.uShow.value.fromArray(show); this.uniforms.uLamps.value.set(night, t > 6 && t < lasts ? flash(t) : 0, light, 0);
    if (wake) { wake.update({ pos: at, level, ahead: { x: course[0], z: course[1] }, speed: v }, k, seen * Math.min(1, v / 2.5), night); }
    spray.update(kind === 'salute' ? { t, x, y, z, k, course, speed, half: lasts / 2, wind, seen: seen * frame.pumps, sunny: frame.sunny, rows: frame.rows } : null);
    this.caster.center.set(at.x, level + 5, at.z); this.caster.radius = 17 * k; if (kind === 'parade') this._parade(frame, course, bow, along);
  }
  /** The two behind it, and the strings of light on all three. Asked for on the first evening it is needed. */
  _parade({ t, seen, x, z, level, y, k, rows, night, light = 1 }, course, bow, along) {
    this.rigging ??= import('./rigging.js').then(({ Rigging }) => { if (this.gone) return; this.lights = new Rigging(this.group); this.escorts = ESCORTS.map(({ coat }) => { const [first, count] = this.levels[1], g = new BufferGeometry(); for (const n of ['position', 'aWay', 'aInk']) g.setAttribute(n, this.hull.geometry.getAttribute(n)); g.setIndex(this.hull.geometry.index); g.setDrawRange(first, count); const own = { uShow: { value: new Vector3(0, 1, 0) }, uLamps: this.uniforms.uLamps, uCoat: { value: new Vector3(...coat) } }, m = this.afloat(g, own); m.userData.show = own.uShow.value; this.group.add(m); return m; }); }).catch(() => {});
    if (!this.lights) return;
    this.escorts.forEach((m, i) => {
      const { astern, beside } = ESCORTS[i], a = along - astern, px = x + (course[0] * a - course[1] * beside) * k, pz = z + (course[1] * a + course[0] * beside) * k, own = t * 0.9 + i * 2.1; m.visible = seen > 0.002; m.userData.show.y = seen;
      turn.setFromAxisAngle(up, Math.PI / 2 - bow).multiply(rocks.setFromEuler(lean.set(this.rides.roll + 0.012 * Math.sin(own), 0, this.rides.pitch + 0.007 * Math.sin(own * 0.8), 'YXZ'))); m.matrix.makeTranslation(px, level + this.rides.lift, pz).multiply(new Matrix4().makeScale(k, 1, k)).multiply(new Matrix4().makeRotationFromQuaternion(turn)); m.matrixWorldNeedsUpdate = true;
    });
    this.lights.update([this.hull, ...this.escorts].map((m) => m.matrix), { rows, k, level: y, drop: level - y, shines: seen * Math.min(1, night * 1.5) * 1.5 * light, seconds: t });
  }
  dispose() { this.gone = true; this.lights?.dispose(); for (const e of this.escorts ?? []) { e.geometry.dispose(); e.material.dispose(); } this.spray.dispose(); this.wake?.mesh.removeFromParent(); this.wake?.dispose(); this.hull.geometry.dispose(); this.hull.material.dispose(); this.group.removeFromParent(); }
}
