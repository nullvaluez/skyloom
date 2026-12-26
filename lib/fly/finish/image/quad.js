import { BufferAttribute, BufferGeometry, GLSL3, Mesh, NoBlending, OrthographicCamera, RawShaderMaterial, Scene } from 'three';
import { linked } from '../pace/when-linked.js';

const triangle = new BufferGeometry();
triangle.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
export const HEAD = 'precision highp float;precision highp int;precision highp sampler2D;in vec2 vUv;layout(location=0) out vec4 oColor;\n';

/** One full-screen draw. scene, camera and fullscreenMaterial are what the preflight looks for to compile it early. */
export class Quad {
  constructor(name, fragmentShader, uniforms, extra = {}) {
    this.fullscreenMaterial = new RawShaderMaterial({
      name, uniforms, glslVersion: GLSL3, blending: NoBlending, depthTest: false, depthWrite: false,
      vertexShader: 'in vec3 position;out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position,1.);}',
      fragmentShader: HEAD + fragmentShader, ...extra,
    });
    this.uniforms = uniforms;
    this.scene = new Scene();
    this.scene.matrixWorldAutoUpdate = false;
    this.camera = camera;
    this.enabled = true;
    this.linkedAt = -1; // the version of the material that is known to have linked
    const mesh = new Mesh(triangle, this.fullscreenMaterial);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  /** False: its program is still linking and nothing has been drawn. Whoever draws only once has to come back. */
  render(gl, target) {
    gl.setRenderTarget(target);
    const { version } = this.fullscreenMaterial;
    if (this.linkedAt !== version) { if (!linked(gl, this.scene, camera, target)) return false; this.linkedAt = version; }
    gl.render(this.scene, camera);
    return true;
  }

  dispose() { this.fullscreenMaterial.dispose(); }
}
