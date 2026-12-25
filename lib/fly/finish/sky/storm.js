import { CustomBlending, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Mesh, OneFactor, BufferGeometry, ShaderMaterial, Vector3, Vector4, ZeroFactor } from 'three';
import { random } from './cloud-map.js';

export const CELLS = 3;
const TOP_M = 11200, FAR_M = 105000, POINTS = 220;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/**
 * Thunderstorms. A cell is a body of its own, not a cloud of the map: a tower to eleven kilometres with an anvil
 * streaming off it, a black base, rain under it, and lightning in it. Three of them stand in a circle of a hundred
 * kilometres round the player and move with the air; one that falls behind dies down and grows up again ahead.
 * Positions are air positions (field.js), true metres.
 */
export class Storms {
  constructor() {
    this.cells = Array.from({ length: CELLS }, (_, i) => ({ x: 0, z: 0, radius: 0, top: 0, grown: 0, wait: 2 + 2 * i }));
    this.random = random(77);
    this.placed = false;
    this.bolt = { at: [0, 0, 0], power: 0, age: 9, pulses: [], ground: false }; // the last stroke: air position, height above the bases
    this.strokes = 0;
  }

  /** eye: air position; heading: where the player looks on arrival. */
  place(cell, eye, heading, i) {
    const r = this.random, far = [19000, 34000, 60000][i] * (0.9 + 0.3 * r()), way = heading + [0.42, -0.62, 0.18][i] + 0.25 * (r() - 0.5);
    Object.assign(cell, { x: eye[0] + Math.sin(way) * far, z: eye[1] - Math.cos(way) * far, radius: 3000 + 1700 * r(), high: TOP_M * (0.88 + 0.2 * r()), wait: 1 + 5 * r() });
  }

  /** amount 0..1; jump: the player has arrived somewhere else. Calls strike(stroke) at each stroke. */
  update({ eye, heading, amount, jump, dt }, strike) {
    const { cells, bolt, random: r } = this;
    if (amount <= 0.02 && cells.every((c) => c.grown <= 0)) this.placed = false;
    else cells.forEach((c, i) => {
      const lost = Math.hypot(c.x - eye[0], c.z - eye[1]) > FAR_M;
      if (!this.placed || jump || (lost && c.grown <= 0)) {
        this.place(c, eye, heading, i);
        c.grown = !this.placed || jump ? amount : 0;
      }
      // It takes a minute and a half to boil up, and as long to die.
      c.grown = clamp(c.grown + clamp((lost ? 0 : amount) - c.grown, -dt / 90, dt / 90));
      c.top = c.high * Math.sqrt(c.grown);
      c.wait -= dt * c.grown;
      if (c.wait > 0 || c.grown < 0.4 || dt <= 0) return;
      c.wait = 1.6 + 7 * r() * r();
      const a = 6.283 * r(), q = c.radius * 0.75 * Math.sqrt(r()), ground = r() < 0.38;
      Object.assign(bolt, { at: [c.x + q * Math.cos(a), ground ? 250 : c.top * (0.16 + 0.5 * r()), c.z + q * Math.sin(a)], age: 0, ground, pulses: Array.from({ length: 2 + Math.floor(3 * r()) }, (_, k) => [k * (0.07 + 0.09 * r()), k ? 0.35 + 0.65 * r() : 1]) });
      this.strokes++;
      strike(bolt);
    });
    if (amount > 0.02) this.placed = true;
    bolt.age += dt;
    // Each pulse is there at once and gone in a twentieth of a second.
    bolt.power = bolt.pulses.reduce((sum, [t, p]) => sum + (bolt.age >= t ? p * Math.exp(-(bolt.age - t) / 0.055) : 0), 0);
    if (bolt.power < 0.004) bolt.power = 0;
  }
}

const VERTEX = /* glsl */ `
attribute vec3 from,to; // both ends of a piece, metres from the foot; its strength is in uv.y
uniform vec3 uFoot;uniform vec4 uLook;       // the foot from the eye (true metres); radian of a pixel, scene units a metre, light, -
varying vec2 vAt;varying float vLight;
void main(){
  vec3 a=uFoot+from,b=uFoot+to,p=mix(a,b,position.x),axis=normalize(b-a),side=normalize(cross(axis,p));
  float far=length(p),core=2.2*uv.y,wide=max(core,far*uLook.x*1.3);
  p+=side*position.y*wide*6.;
  vAt=vec2(position.y*6.,0.);vLight=uLook.z*uv.y*min(1.,core/wide*1.6);
  gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+p*vec3(uLook.y,1.,uLook.y),1.);
}`;
const FRAGMENT = /* glsl */ `
varying vec2 vAt;varying float vLight;
void main(){
  float d=abs(vAt.x);
  gl_FragColor=vec4((vec3(1.,.98,1.)*exp(-d*d*2.2)*9.+vec3(.45,.5,1.)*exp(-d*1.15)*.5)*vLight,1.);
}`;

/** The channel of a stroke to the ground, with its branches: drawn while it burns. One draw on the finished picture. */
export class Bolt {
  constructor() {
    const g = new BufferGeometry(), n = POINTS, index = [], corner = [], from = new Float32Array(n * 12), to = new Float32Array(n * 12), uv = new Float32Array(n * 8);
    for (let i = 0; i < n; i++) {
      corner.push(0, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0, 0, 0.5, 0);
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    }
    g.setAttribute('position', new Float32BufferAttribute(corner, 3));
    for (const [name, a, size] of [['from', from, 3], ['to', to, 3], ['uv', uv, 2]]) g.setAttribute(name, new Float32BufferAttribute(a, size).setUsage(DynamicDrawUsage));
    g.setIndex(index);
    this.uniforms = { uFoot: { value: new Vector3() }, uLook: { value: new Vector4() } };
    this.mesh = new Mesh(g, new ShaderMaterial({
      name: 'sky-bolt', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: this.uniforms, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
      blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor, // alpha is IMAGE's
    }));
    this.mesh.name = 'sky-bolt';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.random = random(5);
  }

  /** A new channel from `high` metres down to the ground. */
  strike(high) {
    const { from, to, uv } = this.mesh.geometry.attributes, r = this.random, pieces = [];
    const walk = (a, b, depth, power) => {
      if (depth === 0) return pieces.push([a, b, power]);
      const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), mid = a.map((v, i) => (v + b[i]) / 2 + (r() - 0.5) * length * (i === 1 ? 0.10 : 0.26));
      walk(a, mid, depth - 1, power);
      walk(mid, b, depth - 1, power);
    };
    const top = [(r() - 0.5) * 700, high, (r() - 0.5) * 700];
    walk(top, [0, 0, 0], 6, 1);
    // Branches leave it downward and end in the air.
    for (let i = 0; i < 6; i++) {
      const at = pieces[Math.floor((0.1 + 0.6 * r()) * 62)][0], reach = high * (0.14 + 0.26 * r()), a = 6.283 * r();
      walk(at, [at[0] + Math.cos(a) * reach, Math.max(60, at[1] - reach * (0.6 + 0.6 * r())), at[2] + Math.sin(a) * reach], 4, 0.22 + 0.2 * r());
    }
    const n = Math.min(POINTS, pieces.length);
    for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) {
      from.setXYZ(i * 4 + c, ...pieces[i][0]);
      to.setXYZ(i * 4 + c, ...pieces[i][1]);
      uv.setXY(i * 4 + c, c, pieces[i][2]);
    }
    this.mesh.geometry.setDrawRange(0, n * 6);
    for (const a of [from, to, uv]) a.needsUpdate = true;
  }

  /** foot: from the eye, true metres. */
  update(foot, power, camera, k, lines) {
    this.mesh.visible = power > 0.01;
    if (!this.mesh.visible) return;
    this.uniforms.uFoot.value.fromArray(foot);
    this.uniforms.uLook.value.set((2 * Math.tan((camera.fov * Math.PI) / 360)) / lines, k, power, 0);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
