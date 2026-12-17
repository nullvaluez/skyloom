import { BufferAttribute, BufferGeometry, DoubleSide, InstancedBufferAttribute,
  MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking } from 'three';
import { applyDaylightSurface } from './daylight-depth';
import { applyNightGroundReceiver } from './night-ground';
import { applyScenicMaterial } from './scenic-light.js';
import { WOODLAND_ON } from './world-clarity.js';

// One scanned tree per instance. Near trees have intersecting views. A distant
// tree takes just two triangles and faces the camera around its fixed trunk.
export function rootedTreeGeometry(capacity, distant) {
  const positions = [], normals = [], uv = [], indices = [], facing = [];
  const views = distant ? 1 : 4;
  for (let i = 0; i < views; i++) {
    const angle = i * Math.PI / 4, dx = Math.cos(angle), dz = -Math.sin(angle);
    const start = positions.length / 3;
    const heights = distant ? [0, 1] : [0, .52, 1];
    for (const y of heights) {
      // A shallow bend in the middle of each near view gives the crown
      // volume in a steep flyover. The trunk stays on its measured root.
      const bow = y === .52 ? .55 : 0;
      for (const side of [-1, 1]) {
        positions.push(dx * side - dz * bow, y, dz * side + dx * bow);
        normals.push(dx * side * .32, .86, dz * side * .32);
        uv.push((i + (side > 0 ? .996 : .004)) / 4, (.996 - y * .992) / 2);
        facing.push(distant ? 1 : 0);
      }
    }
    for (let row = 0; row < heights.length - 1; row++) {
      const a = start + row * 2;
      indices.push(a,a+1,a+3,a,a+3,a+2);
    }
  }
  const geo = new BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geo.setAttribute('aFaceCamera', new BufferAttribute(new Float32Array(facing), 1));
  geo.setAttribute('aCanopyPhase', new InstancedBufferAttribute(new Float32Array(capacity), 1));
  return geo;
}

export function rootedTreeMaterials(bend) {
  const material = new MeshStandardMaterial({ color: 0xffffff, roughness: .96, metalness: 0, envMapIntensity: .45, side: DoubleSide });
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide });
  for (const m of [material, depth]) {
    bend(m);
    if (m === material) {
      applyDaylightSurface(m, 'canopy');
      applyNightGroundReceiver(m, 'canopy', { heightM: 10, coolFill: .018 });
    }
    const previous = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = (shader, renderer) => {
      previous(shader, renderer);
      if (WOODLAND_ON && m === material) {
        // The shaded lower crown is tied to the trunk, even on the single
        // far card. Use vertex colours so this adds no fragment samples.
        shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>',
          '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb *= .54 + .57*position.y;\n#endif');
      }
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aWpDens;\nattribute float aCanopyPhase, aFaceCamera;\nvarying float vLeafDensity;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          #ifdef USE_MAP
          vMapUv = vec2(fract(vMapUv.x + aCanopyPhase * .25), vMapUv.y + .5 * aWpDens.y);
          #endif
          vLeafDensity = aWpDens.x;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
          if (aWpDens.z < .5) transformed = vec3(0.);
          else if (aFaceCamera > .5) {
            vec3 eye = normalize(-(modelViewMatrix * instanceMatrix[3]).xyz);
            vec3 xAxis = normalize(mat3(modelViewMatrix) * instanceMatrix[0].xyz);
            vec3 zAxis = normalize(mat3(modelViewMatrix) * instanceMatrix[2].xyz);
            vec2 face = vec2(dot(eye, xAxis), dot(eye, zAxis));
            float side = length(face);
            face = side > .001 ? face / side : vec2(0., 1.);
            // From overhead keep a crown-sized footprint around the root.
            transformed.xz = vec2(face.y, -face.x) * position.x - face * position.y * 1.35 * (1. - side);
          }
          #endif`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vLeafDensity;')
        .replace('#include <alphatest_fragment>', 'diffuseColor.a *= mix(.48, 1., vLeafDensity);\n#include <alphatest_fragment>')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (!gl_FrontFacing) normal = -normal;');
    };
    m.customProgramCacheKey = () => key + '-rooted-tree-v1' + (WOODLAND_ON && m === material ? '-shade' : '');
  }
  applyScenicMaterial(material, 'tree');
  return { material, depth };
}
