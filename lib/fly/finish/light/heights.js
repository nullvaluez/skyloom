import { OrthographicCamera, Vector3, WebGLRenderTarget } from 'three';
import { frameData } from '../image/frame-block.js';
import { HEIGHT_UNIT } from './sun-glsl.js';
import { KEEPS, WORK_MS, depthLayers, plainSampler } from './sun.js';

/**
 * What stands round the eye, seen from straight above (audit/light.md, section
 * 2): three nested maps of the highest solid thing over each point, land and
 * buildings together. Mirrored rays (town-glass.js) and those of the light pass
 * go through them. Drawn with the sun maps' machine, a part of one a frame and
 * none beside a sun map, when the eye has moved on or the world may have grown.
 */
export const HEIGHT_CELLS = [2, 8, 24]; // metres a texel
const SIZE = 2048, AGE_S = [3, 6, 12], REACH = 0.86;

export const heightGlsl = (reversed) => /* glsl */ `
uniform highp sampler2DArray flyHeights;
// Height of what stands over a scene place, from map i or the next coarser one that holds it. -1e5: nothing is known.
float flyHeight(vec2 p,int i){
  for(;i<3;i++){
    vec4 m=flyF.fieldAt[i];vec2 q=vec2(p.x-m.x,m.y-p.y)*m.z;
    if(m.w<0.||max(abs(q.x),abs(q.y))>.499)continue;
    float h=textureLod(flyHeights,vec3(q+.5,m.w),0.).r;
    return flyF.fieldUp[i].x+${reversed ? 'h' : '(1.-h)'}*flyF.fieldUp[i].y;
  }
  return -1e5;
}
`;

const EAST = new Vector3(1, 0, 0), NORTH = new Vector3(0, 0, -1), ABOVE = new Vector3(0, 1, 0);

export function createHeights(renderer, { size = SIZE } = {}) {
  const gl = renderer.getContext(), { state } = renderer, reversed = state.buffers.depth.getReversed();
  const targets = [...HEIGHT_CELLS, 0].map(() => new WebGLRenderTarget(size, size, { depthBuffer: false })); // the last is the one nobody reads: a map is drawn into it a part a frame
  const map = (cell, i) => ({ i, cell, layer: i, live: false, want: 0, when: 0, x: 0, z: 0, lo: 0, range: 1, half: 1, lens: Object.assign(new OrthographicCamera(), { matrixAutoUpdate: false, matrixWorldAutoUpdate: false, userData: KEEPS }) });
  const maps = HEIGHT_CELLS.map(map), next = map(0, HEIGHT_CELLS.length);
  let depth = null, sampler = null, work = null;
  const stats = { drawn: 0, worstMs: 0 }, restored = () => { depth = work = null; };
  renderer.domElement.addEventListener('webglcontextrestored', restored);

  function begin(m, j, now, x, z) {
    const { lens } = next, texel = m.cell * j.k, s = Math.hypot(j.vx, j.vz) || 1, lead = Math.min(s * 2, m.half * (1 - REACH) * 0.7), [lo, hi] = j.heights(x, z, m.half);
    Object.assign(next, { x: Math.round((x + (j.vx / s) * lead) / texel) * texel, z: Math.round((z + (j.vz / s) * lead) / texel) * texel, lo, range: hi - lo, when: now });
    lens.left = lens.bottom = -m.half; lens.right = lens.top = m.half; lens.near = 0; lens.far = next.range; lens._reversedDepth = reversed; lens.updateProjectionMatrix();
    lens.matrixWorld.makeBasis(EAST, NORTH, ABOVE).setPosition(next.x - j.anchor.x, hi, next.z - j.anchor.z);
    const meshes = j.casters.take(lens, m.cell, j.anchor, true, j.cut);
    work = { m, target: targets[next.layer], lens, axis: ABOVE, meshes: [...meshes], at: 0, lost: meshes.short, above: true, ax: j.anchor.x, az: j.anchor.z };
  }
  function finish() {
    const { m, lost } = work, { layer, lens } = m;
    Object.assign(m, { x: next.x, z: next.z, lo: next.lo, range: next.range, when: lost ? next.when - AGE_S[m.i] + 0.2 : next.when, live: true, layer: next.layer, lens: next.lens });
    Object.assign(next, { layer, lens }); work = null; stats.drawn++;
  }

  return {
    maps, stats,
    /** Do they show the land round the eye? */
    get whole() { return maps.every((m) => m.live); },
    /** Inside the render of the world, after the sun maps: `also` of sun.js. */
    draw(j, camera, go, busy) {
      if (!depth) { depth = depthLayers(renderer, targets, HEIGHT_UNIT); sampler = plainSampler(gl, gl.NEAREST); for (const m of maps) m.live = false; }
      const t0 = performance.now(), now = t0 / 1000, x = camera.position.x + j.anchor.x, z = camera.position.z + j.anchor.z;
      for (const m of maps) {
        m.half = (m.cell * j.k * size) / 2;
        const moved = Math.max(Math.abs(x - m.x), Math.abs(z - m.z)) / (m.half * (1 - REACH));
        m.want = m.live ? Math.max(moved > 0.95 ? 1 + moved : 0, (now - m.when) / AGE_S[m.i]) : 100 + m.i;
      }
      if (work && (j.cut || work.ax !== j.anchor.x || work.az !== j.anchor.z)) work = null;
      const due = maps.filter((m) => m.want >= 1).sort((a, b) => b.want - a.want);
      if (j.cut) { if (due.length) j.casters.refresh(j.scene, j.anchor, true); for (const m of due) { begin(m, j, now, x, z); go(work, j, camera, Infinity); finish(); } }
      else if (!busy && (work || (due.length && !j.casters.refresh(j.scene, j.anchor)))) {
        if (!work) begin(due[0], j, now, x, z);
        if (go(work, j, camera, t0 + WORK_MS)) finish();
        stats.worstMs = Math.max(stats.worstMs * 0.999, performance.now() - t0);
      }
      const { fieldAt, fieldUp } = frameData;
      for (const m of maps) { fieldAt.set([m.x - j.anchor.x, m.z - j.anchor.z, 0.5 / m.half, m.live ? m.layer : -1], m.i * 4); fieldUp[m.i * 4] = m.lo; fieldUp[m.i * 4 + 1] = m.range; }
      state.activeTexture(gl.TEXTURE0 + HEIGHT_UNIT); gl.bindTexture(gl.TEXTURE_2D_ARRAY, depth.texture); gl.bindSampler(HEIGHT_UNIT, sampler);
    },
    dispose() { renderer.domElement.removeEventListener('webglcontextrestored', restored); if (depth) { depth.dispose(); gl.deleteSampler(sampler); } },
  };
}
