/** The page of world-stand.cjs, on top of _ground-stand.mjs: things as one stands beside them (a car, a post, a box, a trunk, a wall) and the light of lib/fly/finish/foot/world/ in place of the flight's occlusion. Runs in the browser. */
import { BoxGeometry, CylinderGeometry, DataTexture, FloatType, Group, InstancedBufferGeometry, Mesh, MeshStandardMaterial, NearestFilter, RGBAFormat, RedFormat, SphereGeometry, Vector2, Vector3, Vector4 } from 'three';
import '/scripts/finish/_ground-stand.mjs';
import { carShadow, carStuff, unpackCars } from '/lib/fly/finish/foot/world/cars.js';
import { createNearLight } from '/lib/fly/finish/foot/world/near-light.js';
import { WHO, fetchPeople, peopleMesh } from '/lib/fly/finish/foot/world/people.js';
import { FOOT_CARS } from '/lib/fly/finish/foot/world/sway.js';
import { shadeMaterial } from '/lib/fly/finish/land/traffic.js';
import { BESIDE, LINE, LIST_W, ROWS } from '/lib/fly/finish/land/traffic-shaders.js';

const { stand, ground } = globalThis, near = createNearLight(stand.gl), things = new Group(), plain = { ...near.tune };
const put = (g, color, x, y, z, { ry = 0, roughness = 0.85, metalness = 0 } = {}) => { const m = new Mesh(g, new MeshStandardMaterial({ color, roughness, metalness })); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; things.add(m); return m; };
const box = (w, h, d) => new BoxGeometry(w, h, d);
// A car of the game's kind, a letter box, an air conditioner, a trunk, a white wall with a return, a ball.
{ const x = -7, z = 17.4; put(box(4.4, 0.62, 1.8), 0xe8e8e6, x, 0.62, z, { roughness: 0.35 }); put(box(2.3, 0.55, 1.6), 0x10151c, x + 0.2, 1.2, z, { roughness: 0.1 }); for (const [a, b] of [[-1.35, 0.8], [1.35, 0.8], [-1.35, -0.8], [1.35, -0.8]]) put(new CylinderGeometry(0.33, 0.33, 0.22, 24).rotateX(Math.PI / 2), 0x0a0a0b, x + a, 0.33, z + b); }
put(box(0.1, 1.1, 0.1), 0xf2f0ea, 3.4, 0.55, 14.8); put(box(0.2, 0.24, 0.5), 0x33302c, 3.4, 1.2, 14.8); put(box(0.9, 0.95, 0.9), 0xb9bcbd, -9.6, 0.475, 5.2); put(new CylinderGeometry(0.22, 0.3, 7, 20), 0x6b5a48, -2.6, 3.5, 13.6);
put(box(5, 2.6, 0.2), 0xe9e6de, -13.5, 1.3, 9, { ry: 0.5 }); put(new SphereGeometry(0.35, 32, 20), 0xb4452f, 1.2, 0.35, 15.4);
stand.scene.add(things);
// Real cars (cars.js) as the street's lists hand them over: [kind, x, z, course in degrees, dice, lamp].
const CARS = [[0, 11.6, 7.4, 0, 0.12, 7], [1, 4.6, 24.2, 90, 0.63, 7], [5, -3.4, 24.2, 90, 0.44, 7], [2, -13.5, 19.6, 270, 0.05, 7], [0, 14.5, 18.6, 270, 0.81, 2]], state = new Float32Array(LINE * 2 * 4), list = new Float32Array(LIST_W * ROWS).fill(-1);
const data = (d, w, h, format) => Object.assign(new DataTexture(d, w, h, format, FloatType), { minFilter: NearestFilter, magFilter: NearestFilter, needsUpdate: true });
const uniforms = { uCar: { value: data(state, LINE * 2, 1, RGBAFormat) }, uList: { value: data(list, LIST_W, ROWS, RedFormat) }, uTime: { value: new Vector4(0, 0, 1, 1) }, uEye: { value: new Vector4() }, uBend: { value: new Vector3() }, uTaxi: { value: new Vector4(0.5, 0.35, 0.02, 0) }, uBus: { value: new Vector3(0.03, 0.095, 0.31) }, uBand: { value: new Vector3(0.62, 0.45, 0.03) }, uFootCars: FOOT_CARS, uCrowd: { value: new Vector2() }, uSun: { sun: new Vector3(), get value() { return this.sun.fromArray(stand.env.keyDir); } } };
const table = unpackCars(await (await fetch('/finish/foot/world/cars.bin')).arrayBuffer()), body = new InstancedBufferGeometry(); body.setDrawRange(0, table.most); body.instanceCount = BESIDE.seats;
const cars = new Mesh(body, carStuff(uniforms, table)); cars.frustumCulled = false; cars.receiveShadow = true; cars.name = 'foot-cars'; cars.customDepthMaterial = carShadow(uniforms, table); stand.scene.add(cars);
const flat = new InstancedBufferGeometry(); flat.setDrawRange(0, 6); flat.instanceCount = 24; const shade = new Mesh(flat, shadeMaterial(uniforms)); shade.frustumCulled = false; shade.receiveShadow = true; shade.renderOrder = -0.4; stand.scene.add(shade); // the road under them, as land/traffic.js darkens it
/** Who stands or drives there now: the list above, or one like it that a shot brings with it. */
function park(cars) { state.fill(0); list.fill(-1); cars.forEach(([kind, x, z, course, dice, lamp], i) => { const a = (course * Math.PI) / 180; state.set([x, 0.02, z, 9.98, Math.sin(a), -Math.cos(a), 0, kind + 32 * lamp + dice * 0.98], i * 8); list[BESIDE.first + i] = list[i] = i; }); uniforms.uCar.value.needsUpdate = uniforms.uList.value.needsUpdate = true; }
// People: [name, clip, x, z, course in degrees, step 0..1, dice, height of the ground].
const told = await fetchPeople(), crowd = peopleMesh(told); stand.scene.add(crowd.mesh);
function folk(list = []) { crowd.mesh.visible = list.length > 0; crowd.who.forEach((v) => v.set(0, 0, 0, 0)); list.forEach(([name, clip, x, z, course, step, dice, y = 0], i) => { const n = told.figures.findIndex((f) => f.name === name), c = told.figures[n].clips[clip], r = told.figures[n].clips.stand; crowd.who[i * WHO].set(x, y, z, (course * Math.PI) / 180); crowd.who[i * WHO + 1].set(c.row, c.frames, step, 0); crowd.who[i * WHO + 2].set(r.row, r.frames, 0, 1); crowd.who[i * WHO + 3].set(0, 0, n, dice); }); }
/** s.near: false, the flight's pass; true or numbers of tune. */
globalThis.world = { near, things, async take(s) { things.visible = s.things !== false; cars.visible = shade.visible = !!s.cars; park(Array.isArray(s.cars) ? s.cars : CARS); uniforms.uBus.value.fromArray(s.bus ?? [0.03, 0.095, 0.31]); uniforms.uBand.value.fromArray(s.band ?? [0.62, 0.45, 0.03]); FOOT_CARS.value = s.cars ? 42 : 0; uniforms.uEye.value.set(...s.eye, s.night ?? 0); folk(s.people); { const meshes = [cars, crowd.mesh].filter((m) => m.visible); stand.round = meshes.length ? { center: new Vector3(s.eye[0], 0.8, s.eye[2]), radius: 18, meshes, flat: 2.4 } : null; } stand.light = s.near === false ? null : Object.assign(near, { tune: { ...plain, down: 1, ...(typeof s.near === 'object' ? s.near : {}) } }); return ground.take(s); } };
