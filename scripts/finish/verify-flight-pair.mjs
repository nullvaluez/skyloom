/** FINISH_FLIGHT: the film of two aircraft, through a real camera at 40 degrees north: both whole in every picture, and large. */
import { D, check, imp } from './_physics-world.mjs';

const { PerspectiveCamera, Vector3 } = await import('three');
const { CinemaCamera } = await imp('cinema-camera.js');
const { escortShotState } = await imp('escort-shot.js');
const { mercatorScale } = await imp('coords.js');
const K = mercatorScale(40), yaw = 1.1, LONG = 44, MINE = 20, v = new Vector3();
const bad = [], widths = {};
for (const aspect of [16 / 9, 32 / 9]) for (const sun of [0.3, 2, 4.4]) for (const [right, upM, back] of [[80, 20, 60], [130, 60, 180], [60, -40, 20]]) {
  escortShotState.sun = { x: Math.sin(sun) * 0.96, y: 0.28, z: -Math.cos(sun) * 0.96 };
  const camera = new PerspectiveCamera(62, aspect, 1, 1e6), rig = new CinemaCamera(), target = { rx: 8e6, ry: 9000, ryd: 9000, rz: -5e6, yaw, fleetType: { spec: { length: LONG } } };
  const sin = Math.sin(yaw), cos = Math.cos(yaw), flight = { pos: new Vector3(), heading: yaw, cfg: { lengthM: MINE } };
  for (let t = 0, i = 0; t < 40; t += 1 / 30, i++) {
    target.rx += (sin * 230 * K) / 30; target.rz -= (cos * 230 * K) / 30;
    flight.pos.set(target.rx + (cos * right - sin * back) * K, target.ryd + upM, target.rz + (sin * right + cos * back) * K);
    rig.update(1 / 30, flight, target, camera, K, 0);
    if (i % 15) continue;
    camera.updateMatrixWorld(); const tan = Math.tan((camera.fov / 2) / D); let x0 = 9, x1 = -9;
    for (const [p, y, half] of [[target, target.ryd, LONG / 2], [{ rx: flight.pos.x, rz: flight.pos.z }, flight.pos.y, MINE / 2]]) {
      v.set((p.rx - camera.position.x) / K, y - camera.position.y, (p.rz - camera.position.z) / K); const far = v.length(); v.applyQuaternion(camera.quaternion.clone().invert());
      const x = v.x / -v.z / tan / aspect, h = v.y / -v.z / tan, r = half / far / tan;
      if (v.z > 0 || Math.abs(x) + r / aspect > 0.99 || Math.abs(h) + 0.3 * r > 0.97) bad.push(`${aspect.toFixed(1)} at ${t.toFixed(0)} s: ${x.toFixed(2)}, ${h.toFixed(2)} (${r.toFixed(2)})`);
      if (far < half + 15) bad.push(`${far.toFixed(0)} m from one`);
      x0 = Math.min(x0, x - r / aspect); x1 = Math.max(x1, x + r / aspect);
    }
    const key = `${aspect.toFixed(1)}`; (widths[key] ??= []).push((x1 - x0) / 2);
  }
}
const mid = (l) => l.sort((a, b) => a - b)[l.length >> 1];
check('both aircraft stand whole in the picture in every shot, 16:9 and 32:9, whatever the sun', bad.length === 0, bad.slice(0, 6).join('; '));
check('and they take a good part of its width', Object.values(widths).every((l) => mid(l) > 0.3), Object.entries(widths).map(([k, l]) => `${k}: ${(100 * mid(l)).toFixed(0)} %`).join(', '));

// The camera stands by the airliner's place: it must be the one it is drawn at, in the same picture. One frame older, it trembled by 5 to 25 px.
const { readFileSync } = await import('node:fs');
const scene = readFileSync('components/fly/FlyScene.jsx', 'utf8'), layer = readFileSync('components/fly/TrafficLayer.jsx', 'utf8');
const steps = ['runtime.finishFlight?.frame(', 'traffic.update(traffic.frameSec', 'cinema.update('].map((s) => scene.indexOf(s));
check('the others are moved after the replay has set the hour and before the camera is set, and not again where they are drawn', steps[0] > 0 && steps[0] < steps[1] && steps[1] < steps[2] && /traffic\.frameSec\s*\?\s*traffic\.items/.test(layer), steps.join(', '));
