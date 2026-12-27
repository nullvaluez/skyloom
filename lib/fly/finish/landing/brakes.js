import { AdditiveBlending, Color, DoubleSide, DynamicDrawUsage, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, RingGeometry, Vector3 } from 'three';
import { applyBend } from '../../toy-world/world-bend.js';
import { aeroOf } from '../effects/airframe.js';
import { clamp, lag, smooth } from '../flight/core.js';

const MOST = 24; // discs: two faces of every braked wheel
const SPENT = 1900; // m^2/s^2: v^2 / 2 a landing gives its brakes until they glow with all they can
const SOAK = 2.2; // s until the heat has come through to where one sees it
const COOL = 26; // s
const side = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
const tip = new Quaternion(), at = new Vector3(), put = new Vector3(), scale = new Vector3(), M = new Matrix4();

/** Discs that glow after hard braking and go out at the stand: seen at dusk and at night, through the rims of the main wheels. One draw, nothing by day. */
export function createBrakes({ parent, runtime }) {
  const m = new MeshBasicMaterial({ transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, forceSinglePass: true, color: 0 });
  m.name = 'brake-glow';
  applyBend(m);
  const mesh = new InstancedMesh(new RingGeometry(0.3, 0.56, 24, 1), m, MOST);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 4; mesh.name = 'brake-glow';
  parent.add(mesh);
  const red = new Color(1, 0.13, 0.018), pale = new Color(1, 0.42, 0.12);
  let given = 0, glow = 0, last = -1;
  return {
    mesh,
    get glow() { return glow; },
    update() {
      const s = runtime.flightState, id = runtime.flight?.cfg.aircraftId;
      if (!s || !id) return;
      if (Math.abs(s.t - last) > 0.6) { // somebody leapt to another moment: what the wheels have taken since they came down
        const down = runtime.replay?.marks.findLast((e) => e.type === 'touchdown' && e.t <= s.t);
        given = glow = s.grounded && down?.speed ? clamp((down.speed ** 2 - s.tas ** 2) / 2 / SPENT, 0, 1.2) * Math.exp(-(s.t - down.t) / 60) : 0;
      }
      last = s.t;
      if (s.grounded && s.ax < -0.12 && s.thrust < 1e4) given = Math.min(1.2, given + (-s.ax * 9.81 * s.tas * s.dt) / SPENT);
      given *= Math.exp(-s.dt / COOL);
      glow = lag(glow, given, 1 / SOAK, s.dt);
      const dark = 1 - smooth(-0.1, 0.06, runtime.sun?.sinEl ?? 1), shine = smooth(0.3, 1, glow) ** 2 * dark;
      mesh.visible = shine > 0.004 && !s.view.inside && s.surf.gear > 0.9 && s.agl < 200;
      if (!mesh.visible) return;
      m.color.copy(red).lerp(pale, smooth(0.6, 1.1, glow)).multiplyScalar(1.6 * shine);
      const { tyre, feet: { main } } = aeroOf(id), r = tyre[1], { k } = s;
      let n = 0;
      tip.copy(s.q).multiply(side);
      for (const l of [0, 1]) {
        const w = s.wheels[l], out = l ? 1 : -1;
        for (const [x, z] of main) for (const face of [-0.72, 0.72]) {
          if (n === MOST) break;
          put.set(w.body.x + x * out + face * tyre[0], w.body.y + w.travel + r, w.body.z + z).applyQuaternion(s.q);
          M.compose(at.set(put.x * k, put.y, put.z * k), tip, scale.setScalar(r));
          mesh.setMatrixAt(n++, M);
        }
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.position.copy(s.pos);
    },
    dispose() { mesh.removeFromParent(); mesh.geometry.dispose(); m.dispose(); },
  };
}
