/** The chase camera where the aircraft stands and rolls: parked in 32 kt, off, climbing out, down again. No break, no lost eye, no jump. */
import { D } from './_physics-world.mjs';
import { createStage, imp } from './fixtures/flight-stage.mjs';

const { Vector3 } = await import('three');
const { FlightOperations } = await imp('flight-operations.js');
const { createWorld } = await imp('finish/physics/service.js');
let bad = 0;
const check = (name, ok, detail) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };

for (const id of ['fighter', 'airliner']) {
  const st = createStage({ id, aspect: 32 / 9, y: 60, ground: () => 0 });
  const { flight: f, runtime } = st;
  const ops = new FlightOperations();
  Object.assign(ops, { phase: 'parked', gear: 1, profile: null });
  Object.assign(runtime, { flight: f, operations: ops, sun: { sinEl: 0.3 } });
  Object.assign(runtime.sky, { windX: 14, windZ: 9, wetness: 0, cover: 1, cloudBaseM: 1500 });
  f.operations = ops;
  createWorld({ runtime, flight: f, operations: ops, engine: { worldToGeo: (p) => ({ x: p.x, y: p.z }), getElevationAt: () => 0 } });
  f.pos.y = f.dynamics.core.wheels.clearance;
  Object.assign(f, { heading: 0.4, pitch: 0, bank: 0, speed: 0 });
  const eye = new Vector3();
  const dir = new Vector3();
  const lastEye = new Vector3();
  const lastDir = new Vector3();
  for (const [name, sec, stick, most] of [
    ['stands in the wind', 6, () => ({}), 0.6],
    ['takes off and climbs out', 24, (t) => ({ powerPreset: t < 0.02 ? 2 : null }), 1.1],
    ['comes down and stops', 70, () => ({ speedPreset: 'slow', pitch: f.dynamics.core.down ? 0 : f.dynamics.core.gamma > -0.04 ? -0.2 : 0 }), 2.2],
  ]) {
    let step = 0;
    let turn = 0;
    let low = Infinity;
    let first = true;
    let cut = null;
    let lost = false;
    st.run(sec, (t) => {
      const c = { throttleDelta: 0, ...stick(t) };
      ops.advance(1 / 60, f, c, false);
      return c;
    }, (s) => {
      const p = st.camera.position;
      eye.set((p.x + st.anchor.x - s.pos.x) / s.k, p.y - s.pos.y, (p.z + st.anchor.z - s.pos.z) / s.k);
      st.camera.getWorldDirection(dir);
      lost ||= !Number.isFinite(p.x + p.y + dir.x + s.view.fovDeg);
      if (!first) {
        step = Math.max(step, eye.distanceTo(lastEye));
        turn = Math.max(turn, dir.angleTo(lastDir) * D);
      }
      cut ??= s.view.cut;
      first = false;
      lastEye.copy(eye);
      lastDir.copy(dir);
      low = Math.min(low, p.y);
      lost ||= s.view.cut !== cut;
    });
    const over = Math.abs(st.s.view.box.x) + Math.abs(st.s.view.box.y);
    check(`${id} ${name}: the picture is whole and calm`, !lost && step < most && turn < 1.2 && low > 1.5 && over < 1.2, `eye ${step.toFixed(2)} m, view ${turn.toFixed(2)} deg a frame at most, eye never under ${low.toFixed(1)} m`);
  }
}
process.exitCode = bad ? 1 : 0;
