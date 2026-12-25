import { BackSide, BoxGeometry, CubeCamera, CubeUVReflectionMapping, HalfFloatType, Matrix4, Mesh, PMREMGenerator, PerspectiveCamera, ShaderMaterial, Texture, Vector3, WebGLCubeRenderTarget } from 'three';
import { CINEMA_GLSL, CINEMA_UNIFORMS } from '../../cinema-frame.js';
import { SKY_RADIANCE_GLSL, SKY_UNIFORMS } from '../sky/uniforms.js';
import { drawAside } from './hall-draw.js';

/**
 * The light at the aircraft: the hall as it stands round it, with the sky in its doors and panes, as an environment map.
 * One face a frame, then the blur; drawn again when doors, lamps or the hour have changed.
 */
const SIZE = 256;
/** Stands for the map that is still to be drawn: a program asks only for its size. Never drawn itself. */
export const BLANK = Object.assign(new Texture({ width: 3 * SIZE, height: 4 * SIZE }), { mapping: CubeUVReflectionMapping });
const eye = new Vector3(), face = new Matrix4(), back = new Matrix4(), stretch = new Matrix4(), move = new Matrix4();

export class HallProbe {
  constructor(gl) {
    this.cube = new WebGLCubeRenderTarget(SIZE, { type: HalfFloatType });
    this.six = new CubeCamera(0.3, 400, this.cube);
    this.six.coordinateSystem = gl.coordinateSystem;
    this.six.updateCoordinateSystem();
    this.six.updateMatrixWorld(true);
    this.cam = new PerspectiveCamera(-90, 1, 0.3, 400);
    this.cam.matrixAutoUpdate = this.cam.matrixWorldAutoUpdate = false;
    this.pmrem = new PMREMGenerator(gl);
    this.pmrem.compileCubemapShader();
    this.out = null;
    this.at = 6; // the next face; 6: blur, 7: rest
    this.seen = null;
    // What stands in the openings. Only the probe sees it.
    this.sky = new Mesh(new BoxGeometry(300, 300, 300), new ShaderMaterial({
      name: 'hall-probe-sky', side: BackSide, uniforms: { ...CINEMA_UNIFORMS, ...SKY_UNIFORMS },
      vertexShader: 'varying vec3 vD;void main(){vec4 w=modelMatrix*vec4(position,0.);vD=w.xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 vD;\n${CINEMA_GLSL}\n${SKY_RADIANCE_GLSL}\nvoid main(){gl_FragColor=vec4(min(skyRadiance(normalize(vD),.4),vec3(30.))*uCinemaAir.z,1.);}`,
    }));
    this.sky.frustumCulled = false;
    this.sky.visible = false;
    this.sky.userData.warmForLaunch = true; // its program before its first picture
  }

  /** level: how bright the room is now. The map keeps its own until it is drawn again; the difference is a factor. */
  update(gl, room, u, k, height, key, level) {
    if (key !== this.seen && this.at >= 6) { this.seen = key; this.at = this.at === 6 && this.out ? 6 : 0; this.next = level; }
    if (this.at > 6) return;
    if (this.at < 6) {
      eye.set(0, height, 0).applyMatrix4(room.matrixWorld);
      const c = this.six.children[this.at];
      const { cam } = this;
      cam._reversedDepth = gl.state.buffers.depth.getReversed();
      cam.updateProjectionMatrix();
      // Directions of the map are true ones; the scene is stretched east and north by k.
      cam.matrixWorldInverse.copy(face.copy(c.matrixWorld).setPosition(0, 0, 0).invert()).multiply(stretch.makeScale(1, k, 1)).multiply(move.makeTranslation(-eye.x, -eye.y, -eye.z));
      cam.matrixWorld.copy(back.copy(cam.matrixWorldInverse).invert());
      const keep = [u.uEye.value.clone(), u.uMirrorOn.value, u.uUnderR.value, u.uGain.value.clone()];
      u.uEye.value.set(0, height, 0);
      u.uMirrorOn.value = u.uUnderR.value = 0;
      u.uGain.value.setScalar(1);
      this.sky.visible = true;
      drawAside(gl, room, cam, this.cube, this.at);
      this.sky.visible = false;
      u.uEye.value.copy(keep[0]);
      u.uGain.value.copy(keep[3]);
      [, u.uMirrorOn.value, u.uUnderR.value] = keep;
      this.at++;
      return;
    }
    const before = gl.getRenderTarget();
    this.out = this.pmrem.fromCubemap(this.cube.texture, this.out);
    gl.setRenderTarget(before);
    this.level = this.next;
    this.at = 7;
  }

  /** All six faces and the blur at once, behind shut doors or before the first picture. */
  whole(...args) { this.at = 0; for (let i = 0; i < 7; i++) this.update(...args); }

  dispose() { this.cube.dispose(); this.pmrem.dispose(); this.out?.dispose(); this.sky.geometry.dispose(); this.sky.material.dispose(); }
}
