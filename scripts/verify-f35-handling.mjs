import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { BoxGeometry, InstancedMesh, Matrix4, Vector3 } from 'three';

register('./_node-resolve.mjs', import.meta.url);
const { FlightModel } = await import('../lib/fly/flight-model.js');
const { resolveAircraft } = await import('../lib/fly/player-aircraft.js');
const { CrashSystem, respawnPose } = await import('../lib/fly/crash-system.js');
const { buildingHit, placedBuilding, ParcelBuildingIndex } = await import('../lib/fly/building-contact.js');
const { CRASH } = await import('../lib/fly/fly-constants.js');
const { mercatorScale, wrapAngle } = await import('../lib/fly/coords.js');
const { projectAirportPoint } = await import('../lib/fly/operations-airports.js');
const { sampleElevation } = await import('../lib/fly/showcase-elevation-core.js');
const { ChaseCamera } = await import('../lib/fly/chase-camera.js');
const level = { turn: 0, pitch: 0, roll: 0, speedPreset: 'cruise' };
const size = { length: 15.7, height: 4.4, width: 10.7 };
const jet = () => new FlightModel(resolveAircraft('f35').cfg);

function armed() {
  const system = new CrashSystem();
  system.update(CRASH.armDelaySec, { enabled: false });
  return system;
}
function move(system, f, dt, cmd, sampleGround, satBuildings) {
  const k = mercatorScale(f.latDeg);
  f.groundElev = sampleGround(f.pos.x, f.pos.z) ?? f.groundElev;
  system.beginStep(f, k, size);
  f.step(dt, cmd, false);
  return system.update(dt, { enabled: true, flight: f, sampleGround, mercK: k, size,
    satellite: true, satBuildings });
}

for (const hz of [30, 60, 144]) {
  for (const sign of [-1, 1]) {
    const f = jet();
    f.pos.y = 4500;
    let previous = 0, travel = 0, maxHeading = 0, inverted = false;
    for (let i = 0; i < hz * 3.1; i++) {
      f.step(1 / hz, { ...level, roll: sign, pitch: 0.6 }, false);
      travel += wrapAngle(f.bank - previous);
      previous = f.bank;
      maxHeading = Math.max(maxHeading, Math.abs(f.heading));
      if (Math.abs(f.bank) > 3) inverted = true;
    }
    assert.ok(inverted && sign * travel > 2 * Math.PI && maxHeading > 0.12);
    for (let i = 0; i < hz * 5; i++) f.step(1 / hz, level, false);
    assert.ok(Math.abs(f.bank) < 0.01 && Math.abs(f.rollRate) < 0.01);
  }
}
for (const id of ['prop','glider','airliner','c17']) {
  const f = new FlightModel(resolveAircraft(id).cfg);
  f.step(0.1, { ...level, roll: 1 });
  assert.equal(f.bank, 0);
}
console.log('PASS Left/right rolling turns, recovery and aircraft eligibility at 30/60/144 Hz');

const root = new URL('../public/regions/yosemite-v1/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', root)));
const variant = manifest.variants['2048'];
const bytes = readFileSync(new URL(variant.file, root));
const field = { ...variant, bounds: manifest.bounds, data: new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2) };
const yosemite = (x, z) => sampleElevation(field, x, -z);
const start = projectAirportPoint(-119.636, 37.722);
for (const hz of [20, 60, 144]) {
  const f = jet(), system = armed();
  f.latDeg = 37.722;
  f.pos.set(start.x, 1530, start.z);
  let hit, t = 0;
  while (!hit && t < 10) {
    hit = move(system, f, 1 / hz, level, yosemite);
    t += 1 / hz;
  }
  assert.equal(hit?.kind, 'terrain', 'Level flight into the El Capitan face');
  assert.ok(t > 2 && t < 7 && Math.abs(f.pos.y - 1530) < 0.01);
  const pose = respawnPose({ x: f.pos.x, z: f.pos.z, heading: f.heading, topY: hit.topY,
    cruise: f.cfg.speeds.cruise }, f.groundElev, mercatorScale(f.latDeg), yosemite);
  assert.ok(pose.y >= pose.elev + CRASH.respawn.aglM);
  const recovered = jet();
  recovered.pos.set(pose.x, pose.y, pose.z);
  recovered.latDeg = f.latDeg;
  for (let i = 0; i < 8 * hz; i++) assert.equal(move(system, recovered, 1 / hz, level, yosemite), null);
  console.log('PASS Yosemite level impact and clear restart corridor', hz, 'Hz', t.toFixed(2), 's');
}
{
  const f = jet(), system = armed();
  f.pos.y = 24;
  for (let i = 0; i < 60; i++) assert.equal(move(system, f, 1/60, level, () => 0), null);
  assert.equal(f.pos.y, 24, 'A low pass must not climb onto the old 50 m floor');
  let hit;
  for (let i = 0; i < 120 && !hit; i++) hit = move(system, f, 1/60, { ...level, pitch: -0.18 }, () => 0);
  assert.equal(hit?.kind, 'terrain');
  assert.ok(f.pos.y < 5);
  f.pos.y = 50;
  assert.equal(move(system, f, 1/60, level, () => null), null);
  assert.equal(move(system, f, 1/60, level, () => 150), null, 'Mid-frame DEM refinement');
  assert.ok(f.pos.y > 150);
  f.step(0.02, level, true);
  assert.ok(f.pos.y >= 200, 'Forgiving mode keeps its clearance');
  console.log('PASS Low pass, shallow ground contact, missing terrain, DEM refinement and Forgiving mode');
}
function tower(width, depth) {
  const geometry = new BoxGeometry(width, 80, depth).translate(0, 40, 0);
  return { x:0, z:0, topY:80, r:Math.hypot(width,depth)/2, run:{start:0,end:24},
    chunk:{cx:0,cz:0,mesh:{geometry,position:new Vector3()}} };
}
for (const [name, column, x, speed, expected] of [
  ['thin wall at boost',tower(30,0.3),0,545,'building'],
  ['slow building contact',tower(15,2),0,30,'building'],
  ['wingtip catches a narrow tower',tower(2,3),5,200,'building'],
  ['street inside the broad-phase cylinder',tower(3,65),14,150,null],
  ['clear above a roof',tower(30,2),0,200,null],
]) {
  const f = jet(), system = armed();
  f.speed = speed;
  f.pos.set(x,name.includes('roof') ? 90 : 45,45);
  let hit = null;
  for (let i = 0; i < 100 && !hit && f.pos.z > -50; i++)
    hit = move(system,f,0.05,{...level,speedOverride:speed},()=>0,{queryColumns:()=>[column]});
  assert.equal(hit?.kind ?? null, expected, name);
  column.chunk.mesh.geometry.dispose();
  console.log('PASS',name);
}
{
  const geometry = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const mesh = new InstancedMesh(geometry, undefined, 1);
  mesh.position.set(123000, 0, -456000);
  const transform = new Matrix4().makeScale(15, 12, 8).setPosition(-10, 480, 80);
  mesh.setMatrixAt(0, transform);
  const houses = new ParcelBuildingIndex();
  houses.reset(mesh, 30);
  const x = mesh.position.x - 10, z = mesh.position.z + 80;
  const columns = [];
  houses.collect(columns, x, z, 20, 485);
  assert.equal(columns.length, 1);
  const from = new Vector3(x, 486, z + 16), to = new Vector3(x, 486, z - 16);
  assert.equal(buildingHit(from, to, columns[0]), 0.375);
  mesh.setMatrixAt(0, transform.setPosition(-10, 500, 80));
  columns.length = 0;
  houses.collect(columns, x, z, 20, 485);
  assert.equal(buildingHit(from, to, columns[0]), Infinity, 'The visible instance moved with the terrain');
  mesh.visible = false;
  columns.length = 0;
  houses.collect(columns, x, z, 20, 480);
  assert.equal(columns.length, 0);
  const landmark = placedBuilding(geometry, transform, mesh.position.x, mesh.position.z);
  from.y = to.y = 506;
  assert.equal(buildingHit(from, to, landmark), 0.375);
  geometry.dispose();
  mesh.dispose();
  console.log('PASS Procedural house and landmark surfaces across rebases and ground refinement');
}
{
  const rig = new ChaseCamera();
  assert.equal(rig.scroll(180,false,true),null);
  assert.ok(rig.zoom > 1);
  assert.equal(rig.scroll(-2100,false,true),true);
  assert.equal(rig.scroll(-70,true,true),null);
  assert.equal(rig.scroll(100,true,true),false);
  assert.ok(rig.zoom > rig.minZoom);
  assert.equal(rig.scroll(-2100,false,false),null);
  assert.equal(rig.zoom,rig.minZoom);
  console.log('PASS Wheel distance, seat entry, exit and no-seat limit');
}
