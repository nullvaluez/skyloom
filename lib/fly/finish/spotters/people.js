import { AdditiveBlending, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from 'three';
import { frameData } from '../image/frame-block.js';
import { picture, toNative } from '../image/api.js';
import { GLASS_AT, KINDS, figure } from './figure.js';

const MOST = 8; // of a kind, at the place at hand
const EARTH = 6378137, DEG = 180 / Math.PI;
// What people wear on a hill in the wind, linear.
const JACKETS = [[0.62, 0.035, 0.02], [0.75, 0.2, 0.01], [0.02, 0.13, 0.42], [0.04, 0.16, 0.05], [0.7, 0.42, 0.02], [0.03, 0.035, 0.045], [0.02, 0.28, 0.34], [0.2, 0.17, 0.1], [0.45, 0.02, 0.12], [0.6, 0.58, 0.52]];
const TURN_S = 0.35, CHEER_S = 4.2;
const dice = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

/**
 * Those who stand there: a handful on each brink, still, each looking after the aircraft. After a good pass their arms go
 * up. By day a front lens throws the sun back now and then, seen for miles: the sign that somebody waits.
 */
export function createPeople(runtime, spotters) {
  const root = new Group(); root.name = 'spotters-people';
  const cloth = new MeshStandardMaterial({ roughness: 0.86, name: 'spotters-people' });
  cloth.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCoat; attribute float aOpen; attribute vec3 aJacket; varying vec3 vCoat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCoat = mix(aCoat.rgb * aCoat.rgb, aJacket * aOpen, aCoat.a);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCoat;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vCoat;');
  };
  cloth.customProgramCacheKey = () => 'spotters-people-2';
  const meshes = Object.fromEntries(KINDS.map((kind) => {
    const g = figure(kind); g.setAttribute('aJacket', new InstancedBufferAttribute(new Float32Array(MOST * 3), 3));
    const mesh = new InstancedMesh(g, cloth, MOST); mesh.name = `spotters-${kind}`; mesh.setMorphAt(0, { morphTargetInfluences: [0] }); mesh.count = 0; // the texture of the poses is as long as the count of that moment
     mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    root.add(mesh);
    return [kind, mesh];
  }));
  const glints = new PlaneGeometry(2, 2), at = new InstancedBufferAttribute(new Float32Array(MOST * 2 * 4), 4).setUsage(DynamicDrawUsage);
  glints.setAttribute('aAt', at);
  const shine = new ShaderMaterial({
    name: 'spotters-glint', transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uLight: { value: new Vector3() }, uPx: { value: new Vector3(0.001, 0.001, 1) } },
    vertexShader: /* glsl */ `
attribute vec4 aAt; uniform vec3 uPx; varying vec2 vP; varying float vHow;
void main(){ vP=position.xy; vHow=aAt.w; vec4 p=projectionMatrix*modelViewMatrix*vec4(aAt.xyz,1.); p.xy+=position.xy*uPx.xy*(9.+15.*aAt.w)*p.w; p.z+=.00002*p.w; gl_Position=aAt.w>.004?p:vec4(2.,2.,2.,1.); }`,
    fragmentShader: /* glsl */ `
uniform vec3 uLight; varying vec2 vP; varying float vHow;
void main(){ vec2 a=abs(vP); float r=length(vP), core=exp(-r*r*46.), rays=exp(-a.y*34.)*exp(-a.x*3.6)+exp(-a.x*34.)*exp(-a.y*4.4), k=(core*2.4+rays*.42)*smoothstep(1.,.55,r)*vHow; gl_FragColor=vec4(uLight*k,0.); }`,
  });
  const shining = new Mesh(glints, shine); shining.frustumCulled = false; shining.name = 'spotters-glints'; root.add(shining);
  let leave = null, place = null, crowd = [], checked = 0, clock = 0;
  const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), pos = new Vector3(), size = new Vector3(), glass = new Vector3();
  const ground = (x, z) => runtime.engine?.getGroundAt(x / EARTH * DEG, (2 * Math.atan(Math.exp(-z / EARTH)) - Math.PI / 2) * DEG)?.elev;

  /** Who stands where: along the brink, some a step behind, nobody in front of the one who takes the picture. */
  function gather(p, k) {
    const all = [], many = { stand: 0, hand: 0, crouch: 0 };
    for (const [j, s] of p.stands.entries()) {
      if (!s.eye) continue;
      const L = Math.hypot(p.x - s.eye.x, p.z - s.eye.z) || 1, fx = (p.x - s.eye.x) / L, fz = (p.z - s.eye.z) / L;
      for (let i = 0; i < s.people; i++) {
        const d = dice(i + 17 * j + s.lat), kind = i === 0 ? 'hand' : d < 0.5 ? 'stand' : d < 0.78 ? 'hand' : 'crouch', side = i === 0 ? 0 : (i % 2 ? 1 : -1) * (1.3 + Math.ceil(i / 2) * (1.5 + 0.7 * dice(i * 3.1))), back = i === 0 ? 1.7 : 2 + 2.4 * dice(i * 5.7 + j); // on the grass, not on the bare edge
        if (many[kind] >= MOST) continue;
        const x = s.eye.x + (-fz * side - fx * back) * k, z = s.eye.z + (fx * side - fz * back) * k;
        all.push({ stand: s, kind, slot: many[kind]++, x, z, y: s.eye.y - 1.65, yaw: Math.atan2(-fx, -fz), jacket: JACKETS[Math.floor(dice(i * 9.3 + j * 4 + s.lon) * JACKETS.length)], tall: 0.94 + 0.12 * dice(i * 2.2 + j), late: dice(i * 6.1 + j) * 0.7, seed: dice(i * 7.9 + j) * 40, up: 0 });
      }
    }
    return all;
  }

  return {
    root,
    /** Once a frame, after the aircraft has flown. */
    frame(dt, camera, height) {
      const st = runtime.flightState, k = st?.k || 1, here = spotters.near;
      clock += dt; checked -= dt;
      if (here !== place || (here && crowd.length < here.stands.reduce((n, s) => n + (s.eye ? s.people : 0), 0) && checked <= 0)) {
        place = here; crowd = here ? gather(here, k) : [];
        // Everything is laid out from the place itself: a matrix on the card knows only half metres in the scene's own numbers.
        if (here) { root.position.set(here.x, 0, here.z); root.updateMatrixWorld(true); }
        for (const kind of KINDS) meshes[kind].count = crowd.filter((c) => c.kind === kind).length;
        for (const c of crowd) { const j = meshes[c.kind].geometry.attributes.aJacket; j.setXYZ(c.slot, ...c.jacket); j.needsUpdate = true; }
        shining.visible = crowd.length > 0; checked = 0;
      }
      if (!place) return;
      leave ??= toNative(shining);
      const anew = checked <= 0; if (anew) checked = 0.7;
      const sunny = picture.sunDeg > 1 && !(st.cloud > 0.5), { sunE } = frameData, taking = spotters.darkroom.busy ? spotters.last?.stand : null, eye = camera.position, anchor = runtime.origin?.anchor ?? { x: 0, z: 0 };
      shine.uniforms.uLight.value.set(sunE[0], sunE[1], sunE[2]).multiplyScalar(5);
      shine.uniforms.uPx.value.set(1 / (camera.aspect * height), 1 / height, 1);
      let n = 0;
      for (const c of crowd) {
        if (anew) { const y = ground(c.x, c.z); if (Number.isFinite(y)) c.y = y; }
        // They turn after him, each in his own time; whoever crouches turns with the rest.
        const dx = st.pos.x - c.x, dz = st.pos.z - c.z, near = Math.hypot(dx, dz) / k < 3500, want = near ? Math.atan2(-dx, -dz) : Math.atan2(c.x - place.x, c.z - place.z);
        let off = want - c.yaw; off -= Math.PI * 2 * Math.round(off / (Math.PI * 2));
        c.yaw += off * (1 - Math.exp(-dt / TURN_S));
        const glad = spotters.gladAt != null && c.stand === spotters.gladStand ? clock - spotters.gladAt - c.late : -1, lift = glad > 0 && glad < CHEER_S + c.late ? 1 : 0;
        c.up += (lift - c.up) * (1 - Math.exp(-dt / 0.13));
        const mesh = meshes[c.kind], shown = c.stand === taking ? 0 : c.tall;
        size.set(k * shown, shown, k * shown); q.setFromAxisAngle(up, c.yaw);
        mesh.setMatrixAt(c.slot, m.compose(pos.set(c.x - place.x, c.y, c.z - place.z), q, size));
        const wave = c.up > 0.01 ? c.up * (0.9 + 0.1 * Math.sin(clock * 9 + c.seed)) : 0;
        if (wave !== c.was) { mesh.setMorphAt(c.slot, { morphTargetInfluences: [wave] }); mesh.morphTexture.needsUpdate = true; c.was = wave; }
        // The front glass: a flash when it happens to stand right, two or three in a breath, never all at once.
        const far = Math.hypot((c.x - eye.x - anchor.x) / k, c.y - eye.y, (c.z - eye.z - anchor.z) / k), t = clock * 0.9 + c.seed, flash = Math.max(0, Math.sin(t * 2.1) * Math.sin(t * 0.73 + 1.3) * Math.sin(t * 5.3 + c.seed) - 0.18) / 0.82;
        const how = sunny && near && c.up < 0.2 && c.stand !== taking ? Math.min(1, flash * 1.7) * Math.min(1, Math.max(0, (far - 350) / 500)) * Math.min(1, Math.max(0, (6500 - far) / 2500)) : 0;
        if (n < MOST * 2) { glass.set(...GLASS_AT[c.kind]).applyQuaternion(q); at.setXYZW(n++, c.x - place.x + glass.x * k, c.y + glass.y, c.z - place.z + glass.z * k, how); }
      }
      for (const kind of KINDS) if (meshes[kind].count) meshes[kind].instanceMatrix.needsUpdate = true;
      for (; n < MOST * 2; n++) at.setW(n, 0);
      at.needsUpdate = true;
    },
    clock: () => clock,
    dispose() { leave?.(); for (const kind of KINDS) { meshes[kind].geometry.dispose(); meshes[kind].dispose(); } cloth.dispose(); shine.dispose(); glints.dispose(); },
  };
}
