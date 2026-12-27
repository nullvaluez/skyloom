import { LinearFilter, LinearMipmapLinearFilter, Mesh, NoBlending, OrthographicCamera, PlaneGeometry, RepeatWrapping, Scene, ShaderMaterial, UnsignedByteType, WebGL3DRenderTarget } from 'three';

/** Round heads with sharp creases between them, as smoke has that is pushed out from within: r three to a side, g six, b thirteen; a a slow field. 96 cubed, it repeats, drawn once on the card. */
const SIZE = 96, fragmentShader = /* glsl */ `
uniform float uZ;varying vec2 vUv;
vec3 h3(vec3 p,float n){p=mod(p,n);p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6)));return fract(sin(p)*43758.5453);}
float heads(vec3 p,float n,float k){p*=n;vec3 i=floor(p),f=fract(p);float s=0.,best=0.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 o=vec3(x,y,z),h=h3(i+o+k,n),q=o+.14+.72*h-f;float r=.80+.34*fract(h.x*7.3+h.y*3.1),d=1.-dot(q,q)/(r*r);best=max(best,d>0.?sqrt(d)*r:0.);}
  return clamp(best,0.,1.);}
float slow(vec3 p,float n){p*=n;vec3 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);float v=0.;for(int k=0;k<8;k++){vec3 o=vec3(k&1,(k>>1)&1,(k>>2)&1),w=mix(1.-u,u,o);v+=h3(i+o,n).x*w.x*w.y*w.z;}return v;}
void main(){vec3 p=vec3(vUv,uZ);gl_FragColor=vec4(heads(p,3.,0.),heads(p+.13,6.,17.),heads(p+.29,13.,31.),slow(p,4.)*.65+slow(p+.4,9.)*.35);}`;
let shared = null;
export function makeBillows(gl) {
  if (shared) return shared.texture;
  const t = new WebGL3DRenderTarget(SIZE, SIZE, SIZE, { depthBuffer: false, type: UnsignedByteType }); Object.assign(t.texture, { name: 'rocket-billows', minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, wrapR: RepeatWrapping });
  const material = new ShaderMaterial({ name: 'rocket-billows', vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader, uniforms: { uZ: { value: 0 } }, depthTest: false, depthWrite: false, blending: NoBlending }), quad = new Mesh(new PlaneGeometry(2, 2), material), scene = new Scene().add(quad), camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false;
  gl.initRenderTarget(t); shared = t; t.ready = false; const was = gl.getRenderTarget(); gl.setRenderTarget(t);
  gl.compileAsync(scene, camera).then(() => {
    if (shared === t) { const to = gl.getRenderTarget(), { autoClear } = gl; gl.autoClear = false; for (let i = 0; i < SIZE; i++) { material.uniforms.uZ.value = (i + 0.5) / SIZE; t.texture.generateMipmaps = i === SIZE - 1; gl.setRenderTarget(t, i); gl.render(scene, camera); } gl.setRenderTarget(to); gl.autoClear = autoClear; }
    quad.geometry.dispose(); material.dispose();
  });
  gl.setRenderTarget(was); gl.domElement?.addEventListener?.('webglcontextlost', () => { shared = null; }, { once: true }); return t.texture;
}
