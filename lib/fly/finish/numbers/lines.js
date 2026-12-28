import { DynamicDrawUsage, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, Vector4 } from 'three';
import { FINISH_DOORSTEP_ON } from '../../finish-line.js';
import { createHomeMaterials } from '../homes/house-material.js';
import { WHOLE } from '../homes/out.js';
import { SIGNS, buildSign, signUniforms } from './sign-shader.js';
import { createSide } from './show.js';
import { SIGN } from './signs.js';

/** What is written, on the card: two lists of one kind of row (signs.js) under one program. signs: roofs and streets, seen from above; plates: doors and letter boxes, near by; whole: both, on houses that stand whole. */
const REACH = { signs: 900, plates: 130, ...(FINISH_DOORSTEP_ON && { whole: 260 }) }, RISE = [2200, 2600]; // true metres

export function createLines(homes) {
  const own = signUniforms(), uniforms = { ...homes, ...own }, model = buildSign(), side = createSide();
  const lists = Object.entries(REACH).map(([kind, reach]) => {
    const g = model.clone(), { color, depth } = createHomeMaterials(uniforms, { value: new Vector4(0, reach + 60, ...RISE) }, SIGNS), mesh = new Mesh(g, color), level = { kind, reach, mesh, n: 0 }; depth.dispose(); let buffer = null; g.instanceCount = 0;
    Object.assign(color, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 }); Object.assign(mesh, { name: `numbers-${kind}`, frustumCulled: false, receiveShadow: true, visible: false, renderOrder: 1, raycast() {} }); mesh.userData.warmForLaunch = kind === 'signs'; // one program for both, asked for behind the curtain, after what the first picture needs
    level.room = (n) => { // the list's array, with space for n rows
      if (!buffer || buffer.count < n) { g.dispose(); buffer = new InstancedInterleavedBuffer(new Uint32Array(Math.ceil(n * 1.3 + 64) * SIGN), SIGN).setUsage(DynamicDrawUsage); for (const i of [0, 1]) g.setAttribute(`aSign${i}`, new InterleavedBufferAttribute(buffer, 4, i * 4)); }
      return buffer.array;
    };
    level.write = (n) => { level.n = g.instanceCount = n; if (buffer) { buffer.clearUpdateRanges(); buffer.addUpdateRange(0, n * SIGN); buffer.needsUpdate = true; } };
    level.dispose = () => { g.dispose(); color.dispose(); };
    return level;
  });
  return {
    meshes: lists.map((l) => l.mesh), uniforms: own, lists,
    /** Once a picture, after the homes. show: show.js; out: he is out of the aircraft; mark: the house he has chosen, lamp: where the one on his helmet points (scene), else where he looks; night: how far the lamps are on; tall: rows of the picture. */
    update({ dt, camera, engine, anchor, k, show, cfg, out, mark, lamp, night, snow, tall }) {
      camera.updateMatrixWorld(); const e = camera.matrixWorld.elements, roofs = cfg.signs ? show.roofs : 0, streets = cfg.streets ? show.streets : 0, doors = cfg.doors ? show.doors : 0, chosen = cfg.signs && mark?.number ? 1 : 0;
      const wanted = { signs: Math.max(roofs, streets, chosen) > 0.004, plates: doors > 0.004 }; wanted.whole = wanted.signs || wanted.plates; const px = camera.position.x + anchor.x, pz = camera.position.z + anchor.z;
      for (const l of lists) { if (l.kind === 'whole') { if (l.version !== WHOLE.version) { l.version = WHOLE.version; const n = WHOLE.rows.length / SIGN; l.room(n).set(WHOLE.rows); l.write(n); } } else if (wanted[l.kind]) engine.written(l.kind, px, pz, k, l.reach, l); l.mesh.visible = wanted[l.kind] && l.n > 0; }
      if (!wanted.signs && !wanted.plates) return;
      side.step(dt, Math.atan2(e[4] - 0.25 * e[8], e[6] - 0.25 * e[10]) / (2 * Math.PI)); own.uSignSide.value.set(side.was, side.now, side.t); // up in the picture, and a little of ahead: looking straight on, the one is nothing on the ground
      own.uSignAsk.value.set(show.run, show.x - anchor.x, show.z - anchor.z, (camera.projectionMatrix.elements[5] * tall) / 2); own.uSignShow.value.set(roofs, streets, doors, 0);
      if (chosen) own.uSignMark.value.set(mark.x - anchor.x, mark.z - anchor.z, 3 * k, 1); else own.uSignMark.value.w = 0;
      const lit = out && night > 0.02 ? lamp?.lit ?? 1 : 0; if (lamp) own.uSignLamp.value.set(lamp.x, lamp.y, lamp.z, lit); else own.uSignLamp.value.set(-e[8], -e[9], -e[10], lit);
      own.uSignSnow.value = snow;
    },
    dispose() { for (const l of lists) l.dispose(); model.dispose(); own.uSignWide.value.dispose(); },
  };
}
