import assert from 'node:assert/strict';
import { Box3, OrthographicCamera, PerspectiveCamera, Vector3 } from 'three';
import { canCastIntoView, visibleShadowReceivers } from '../lib/fly/shadow-receivers.js';

const camera = new PerspectiveCamera(56, 16 / 9, 1, 16000);
camera.position.set(310, 750, 65);
camera.lookAt(0, 240, -1200);
camera.updateMatrixWorld();
const shadow = new OrthographicCamera(-3500, 3500, 3500, -3500, 1, 20000);
let kept = 0, rejected = 0;
for (const elevation of [2, 16, 45, 85]) for (let azimuth = 0; azimuth < 360; azimuth += 30) {
  const el = elevation * Math.PI / 180, az = azimuth * Math.PI / 180;
  const ray = new Vector3(Math.cos(el) * Math.sin(az), -Math.sin(el), Math.cos(el) * Math.cos(az));
  shadow.position.copy(ray).multiplyScalar(-8000);
  shadow.lookAt(0, 0, 0);
  shadow.updateMatrixWorld();
  const volume = visibleShadowReceivers(camera, shadow, azimuth + elevation * 360, 2048);
  for (const x of [-1, -0.4, 0, 0.9, 1]) for (const y of [-1, 0, 0.8, 1]) for (const z of [0.1, 0.99, 0.9998]) {
    const pixel = new Vector3(x, y, z).unproject(camera);
    for (const distance of [0, 30, 800, 14000]) {
      const caster = pixel.clone().addScaledVector(ray, -distance);
      assert.ok(canCastIntoView(new Box3(caster.clone().addScalar(-0.1), caster.clone().addScalar(0.1)), volume));
      kept++;
    }
  }
  const outside = new Vector3(400000, 300, 18000);
  if (!canCastIntoView(new Box3(outside, outside), volume)) rejected++;
}
assert.ok(rejected > 0);
assert.equal(visibleShadowReceivers(camera, shadow, 5, 4), null);
console.log(`PASS: all ${kept} casters that reach a visible pixel survived, including offscreen casters at low sun. Rejected remote boxes from ${rejected} lighting angles.`);
