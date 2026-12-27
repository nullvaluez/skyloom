// The smoke and the fire of the launch by themselves: ?t=45&sun=8&az=240&eye=x,y,z&to=x,y,z&fov=40&w=1600&h=900. Metres from the pad: east, up, south.
import * as THREE from 'three';
import { makeNoise } from '/lib/fly/finish/effects/noise.js';
import { makeBillows } from '/lib/fly/finish/rocket/billow.js';
import { ColumnView } from '/lib/fly/finish/rocket/view.js';
import { ascent } from '/lib/fly/finish/rocket/ascent.js';
const Q = new URLSearchParams(location.search), num = (k, d) => (Q.has(k) ? +Q.get(k) : d), W = num('w', 1600), H = num('h', 900);
const gl = new THREE.WebGLRenderer({ antialias: false, reversedDepthBuffer: true }); gl.setSize(W, H, false); document.body.append(gl.domElement); gl.autoClear = false; gl.outputColorSpace = THREE.LinearSRGBColorSpace;
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Roughly the game's light at a height of the sun: its colour, the zenith, the rim of the sky, the ground. */
function hour(deg) {
  const day = step(-7, 12, deg), low = step(16, -1, deg);
  return { zenith: mix([0.012, 0.02, 0.05], [0.16, 0.34, 0.78], day ** 1.3), rim: mix(mix([0.03, 0.035, 0.07], [0.62, 0.78, 0.98], day), mix([0.03, 0.03, 0.06], [1.5, 0.72, 0.34], step(-9, 0, deg)), low * 0.75), ground: mix([0.004, 0.006, 0.009], [0.09, 0.12, 0.1], step(-5, 14, deg)), up: mix(mix([0.03, 0.045, 0.1], [0.26, 0.4, 0.7], day), [0.3, 0.24, 0.42], low * step(-6, 1, deg) * 0.6), down: mix([0.012, 0.014, 0.02], [0.17, 0.17, 0.16], day) };
}
const view = new ColumnView({ noise: makeNoise(gl), billows: makeBillows(gl) }), cam = new THREE.PerspectiveCamera(num('fov', 40), W / H, 1, 400000), target = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), screen = new THREE.OrthographicCamera();
const pass = (frag, uniforms) => { const m = new THREE.Mesh(tri, new THREE.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 v;void main(){v=position.xy;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: frag, depthTest: false, depthWrite: false })); m.frustumCulled = false; return Object.assign(new THREE.Scene().add(m), { u: uniforms }); };
const back = pass('varying vec2 v;uniform mat4 uInv;uniform vec3 uZen,uRim,uGnd,uSunD,uSunC,uEye;void main(){vec4 a=uInv*vec4(v,1.,1.),b=uInv*vec4(v,.2,1.);vec3 d=normalize(b.xyz/b.w-a.xyz/a.w);float mu=max(dot(d,uSunD),0.);vec3 c=mix(uRim,uZen,pow(clamp(d.y,0.,1.),.42));c+=uSunC*(.012*pow(mu,8.)+.05*pow(mu,90.));if(d.y<0.){float t=uEye.y/-d.y;vec3 g=uGnd*(1.+uSunC*.6);vec2 p=(uEye+d*t).xz;g*=.8+.4*step(.5,fract(sin(dot(floor(p/90.),vec2(12.9,78.2)))*437.5));float sea=smoothstep(-300.,300.,p.x-900.);g=mix(g,uRim*.12+uZen*.1,sea);c=mix(g,c,1.-exp(-t/60000.));}gl_FragColor=vec4(c,1.);}', { uInv: { value: new THREE.Matrix4() }, uZen: { value: new THREE.Vector3() }, uRim: { value: new THREE.Vector3() }, uGnd: { value: new THREE.Vector3() }, uSunD: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Vector3() }, uEye: { value: cam.position } });
const show = pass('varying vec2 v;uniform sampler2D uT;uniform float uE;void main(){vec3 c=texture2D(uT,v*.5+.5).rgb*uE;c=max(c-.004,0.);c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);}', { uT: { value: target.texture }, uE: { value: 1 } });
function draw(o) {
  const g = (k, d) => (o[k] !== undefined ? o[k] : d), t = +g('t', 45), deg = +g('sun', 30), az = (+g('az', 240) * Math.PI) / 180, el = (deg * Math.PI) / 180, h = hour(deg), at = ascent(t);
  const vec = (s, d) => (s ? String(s).split(',').map(Number) : d), rel = g('near') ? vec(g('near')) : null; // near: beside the rocket
  if (rel) { cam.position.set(at.x + rel[0], at.y + rel[1], at.z + rel[2]); } else cam.position.fromArray(vec(o.eye, [-3200, 300, 4200]));
  const to = vec(o.to, [at.x * 0.5, at.y * 0.5, at.z * 0.5]); cam.up.set(0, 1, 0); cam.fov = +g('fov', 40); cam.lookAt(...(rel && !o.to ? [at.x, at.y - 60, at.z] : to)); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const sun = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)], u = back.u; u.uInv.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); u.uZen.value.fromArray(h.zenith); u.uRim.value.fromArray(h.rim); u.uGnd.value.fromArray(h.ground); u.uSunD.value.fromArray(sun);
  view.light({ sun, deg, up: h.up, down: h.down, gain: 1 }); u.uSunC.value.fromArray(view.sunAt(200));
  view.update({ t, wx: +g('wx', 3), wz: +g('wz', -2), eye: cam.position, px: 2 / cam.projectionMatrix.elements[5] / H, end: 105 });
  const t0 = performance.now(); gl.setRenderTarget(target); gl.clear(); gl.render(back, screen); view.render(gl, cam, target, { width: W, height: H }); gl.setRenderTarget(null); show.u.uE.value = +g('exp', deg > 4 ? 0.8 : deg > -4 ? 1.4 : 4); gl.render(show, screen);
  return performance.now() - t0;
}
window.lab = { draw, view, gl, ms(n = 20) { const c = gl.getContext(), b = new Uint8Array(4), t = performance.now(); for (let i = 0; i < n; i++) { view.render(gl, cam, target, { width: W, height: H }); } gl.setRenderTarget(target); gl.setRenderTarget(null); c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, b); return (performance.now() - t) / n; } };
setTimeout(() => { draw(Object.fromEntries(Q)); window.ready = true; }, 1500);
