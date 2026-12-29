/** The page of encounter-stand.cjs, on top of _doorstep-stand.mjs: dark water between two banks, and over it the jet made of lights, or on it the fire boat. Runs in the browser. */
import { DataTexture, Group, LinearFilter, Mesh, MeshStandardMaterial, PlaneGeometry, RedFormat, UnsignedByteType, Vector3, Vector4 } from 'three';
import { FireBoat } from '/lib/fly/finish/encounters/boat.js';
import { LightShow } from '/lib/fly/finish/encounters/lights.js';

const { stand } = globalThis, { gl, scene } = stand, SIDE = 96, HALF = 1250, parent = new Group(); scene.add(parent); scene.getObjectByName('ground').visible = false;
const land = new Mesh(new PlaneGeometry(60000, 60000).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: 0x3c4230, roughness: 1 })), water = new Mesh(new PlaneGeometry(1, 60000).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: 0x0c1216, roughness: 0.32 })); land.position.y = -2; water.position.y = -0.4; scene.add(land, water);
const data = new Uint8Array(SIDE * SIDE), shore = { texture: Object.assign(new DataTexture(data, SIDE, SIDE, RedFormat, UnsignedByteType), { minFilter: LinearFilter, magFilter: LinearFilter, needsUpdate: true }), at: new Vector4(-HALF, -HALF, 1 / (2 * HALF), 0) };
const file = async (name) => (await fetch(`/finish/encounters/${name}.bin`)).arrayBuffer(), shows = {};
/** The show with an aircraft of the hangar at its end (own: its slug, paint: three colours), or without. */
async function showOf(own = '', paint = [[0.7, 0.85, 1], [0.35, 0.55, 1], [1, 0.42, 0.1]]) {
  const key = `${own} ${paint}`; if (shows[key]) return shows[key]; const show = (shows[key] = new LightShow({ gl, parent, shore, buffer: await file('lights'), own: own ? { buffer: await file(`lights/${own}`), paint } : null }));
  for (const m of show.meshes) m.material.vertexShader = m.material.vertexShader.replace(/lmAir\((?:normalize\(|-eye)[^;]*;/, 'through = vec3(exp(-metres * 5e-5));'); return show; // the tables of the game's air are not here
}

let station = null;
/** The tables of the game's air are not here. */
const airless = (m) => { m.material.vertexShader = m.material.vertexShader.replace(/lmAir\(-to[^;]*;/, 'vAir = vec3(0.); vThrough = vec3(exp(-d * 5e-5));').replace(/lmAir\(normalize\(-to[^;]*;/, 'air = vec3(0.); through = vec3(exp(-d * 5e-5));'); m.material.needsUpdate = true; };
async function boatOf() { if (!station) { station = new FireBoat({ parent, buffer: await file('boat') }); for (const m of [station.spray.white, ...station.spray.air]) airless(m); } return station; }

globalThis.encounter = {
  shows, station: () => station,
  async take(s) {
    const wide = s.wide ?? 360; water.scale.x = wide; for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) data[j * SIDE + i] = Math.abs(((i + 0.5) / SIDE - 0.5) * 2 * HALF) < wide / 2 ? 255 : 0; shore.texture.needsUpdate = true;
    const boat = s.boat || station ? await boatOf() : null, sail = { eye: { x: s.eye[0], y: s.eye[1], z: s.eye[2] }, t: s.t, lasts: s.lasts ?? 210, seen: s.fade ?? 1, pumps: 1, x: 0, z: 0, level: 0, y: 0, heading: 0, k: 1, rows: (s.size ?? [1600, 900])[1], dt: 1, wind: [3, 0], sunny: 1, night: s.sun?.el < -2 ? 1 : 0, ...s.boat };
    if (boat) for (let i = 0; i < 3; i++) boat.update(s.boat ? sail : null);
    if (sail.kind === 'parade') { await boat.rigging; if (!boat.lights.dry) { boat.lights.dry = true; boat.lights.meshes.forEach(airless); } boat.update(sail); }
    const show = s.boat ? null : await showOf(s.own, s.paint); for (const other of Object.values(shows)) if (other !== show) other.update(null); show?.update({ t: s.t, fade: s.fade ?? 1, x: 0, y: 0, z: 0, k: 1, yaw: s.yaw ?? Math.atan2(s.eye[0], s.eye[2]), guest: s.guest ? { at: new Vector3(...s.guest.at), way: new Vector3(...s.guest.way).normalize() } : null, rows: (s.size ?? [1600, 900])[1] });
    return stand.take({ samples: 4, shadow: 0, ...s, house: null, today: null });
  },
};
