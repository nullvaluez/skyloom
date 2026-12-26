/**
 * WILD EARTH B (FOREST): impostors baked in the page from the models in
 * forest-models.js, so a tree a kilometre away is the tree next to you.
 *
 * One RGBA8 texture array: FRAMES x FRAMES views over the upper hemisphere
 * (hemi-octahedral, so straight down is a view like any other) for each form.
 *   R, G  octahedral normal in the tree's own frame
 *   B     shade: leaf value x occlusion / 2
 *   A     coverage, filtered
 * Each view is drawn four times oversampled and averaged into its layer, a few
 * views a frame; the mip chain is built once at the end.
 */
import { BufferAttribute, BufferGeometry, Color, DoubleSide, LinearFilter, LinearMipmapLinearFilter, Mesh, NearestFilter, NoBlending, OrthographicCamera, RGBAFormat, Scene, ShaderMaterial, UnsignedByteType, Vector2, Vector3, WebGLArrayRenderTarget, WebGLRenderTarget } from 'three';
import { linked } from '../finish/pace/when-linked.js';
import { FORMS } from './forest-species.js';
import { buildTreeModel, MODEL_REACH } from './forest-models.js';

export const FRAMES = 6, VIEW_W = 96, VIEW_H = 128, LAYERS = FRAMES * FRAMES * FORMS.length;
/** Half width of a view, in crown radii. */
export const VIEW_REACH = MODEL_REACH * 1.02;

export const OCT_GLSL = /* glsl */ `
vec2 wfOctEncode(vec3 n){ n/=abs(n.x)+abs(n.y)+abs(n.z); vec2 p=n.xz; if(n.y<0.) p=(1.-abs(p.yx))*vec2(p.x<0.?-1.:1.,p.y<0.?-1.:1.); return p*.5+.5; }
vec3 wfOctDecode(vec2 e){ e=e*2.-1.; vec3 n=vec3(e.x,1.-abs(e.x)-abs(e.y),e.y); float t=max(-n.y,0.); n.x+=n.x>=0.?-t:t; n.z+=n.z>=0.?-t:t; return normalize(n); }
`;
/** Picks the three baked views round a direction and projects the quad onto each. */
export const VIEW_GLSL = /* glsl */ `
const float WF_FRAMES=${FRAMES.toFixed(1)};
vec3 wfViewDir(vec2 g){ vec2 e=g/(WF_FRAMES-1.)*2.-1.; vec3 v=vec3((e.x+e.y)*.5,0.,(e.x-e.y)*.5); v.y=1.-abs(v.x)-abs(v.z); return normalize(v); }
vec2 wfViewGrid(vec3 d){ d/=abs(d.x)+abs(d.y)+abs(d.z); return (vec2(d.x+d.z,d.x-d.z)*.5+.5)*(WF_FRAMES-1.); }
void wfBasis(vec3 n,out vec3 r,out vec3 u){ r=abs(n.y)>.999?vec3(1.,0.,0.):normalize(cross(vec3(0.,1.,0.),n)); u=cross(n,r); }
// Where the ray through quad point p meets the crown: the plane through its centre conjugate to v
// for an ellipsoid of the tree's proportions. A tall tree stays upright between two views.
vec3 wfSurface(vec3 p,vec3 v,float r,float h){ vec3 m=v/vec3(r*r,h*h*.25,r*r); return p-v*(dot(p,m)/dot(v,m)); }
// Half extents of a view: the crown's reach, and the tree's height seen from that elevation.
vec2 wfViewHalf(vec3 n,float r,float h){ float s=clamp(n.y,0.,1.); return vec2(r*${VIEW_REACH.toFixed(4)},h*.52*sqrt(1.-s*s)+r*${VIEW_REACH.toFixed(4)}*s); }
`;

/** Matches wfViewDir. */
export function viewDirection(i, j, out = new Vector3()) {
  const ex = i / (FRAMES - 1) * 2 - 1, ey = j / (FRAMES - 1) * 2 - 1, x = (ex + ey) / 2, z = (ex - ey) / 2;
  return out.set(x, 1 - Math.abs(x) - Math.abs(z), z).normalize();
}

const SS = 4;
export class ForestBake {
  constructor(textures) {
    this.clear = new Color(); this.at = 0; this.done = false; this.ms = 0; this.models = null;
    this.target = new WebGLArrayRenderTarget(VIEW_W, VIEW_H, LAYERS, { format: RGBAFormat, type: UnsignedByteType, depthBuffer: false, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: false });
    this.target.texture.name = 'wild-forest-impostors'; this.target.texture.anisotropy = 1;
    this.big = new WebGLRenderTarget(VIEW_W * SS, VIEW_H * SS, { format: RGBAFormat, type: UnsignedByteType, minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false });
    this.material = new ShaderMaterial({
      name: 'wild-forest-bake', side: DoubleSide, blending: NoBlending, toneMapped: false,
      uniforms: { uColor: { value: textures.color }, uMask: { value: textures.mask }, uSize: { value: new Vector2(1, 1) } },
      vertexShader: `attribute vec3 aCard; uniform vec2 uSize; varying vec2 vU; varying vec3 vN; varying vec2 vA;
void main(){ vU=uv; vN=normal; vA=aCard.xy; gl_Position=projectionMatrix*viewMatrix*vec4(position*uSize.xyx,1.); }`,
      fragmentShader: `uniform sampler2D uColor,uMask; varying vec2 vU; varying vec3 vN; varying vec2 vA; ${OCT_GLSL}
void main(){ vec3 m=texture2D(uMask,vU).rgb; if(vA.x>.5&&m.r<(vU.y<.5&&vU.x>.5&&vU.x<.75?.22:.42)) discard;
 vec3 c=texture2D(uColor,vU).rgb; float v=dot(c,vec3(.2126,.7152,.0722))*2.*(vA.x>.5?1.:.42);
 gl_FragColor=vec4(wfOctEncode(normalize(vN+vec3(0.,.12,0.))),clamp(v*vA.y*.5,.004,1.),1.); }`,
    });
    this.reduce = new ShaderMaterial({
      name: 'wild-forest-bake-reduce', depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false,
      uniforms: { uSrc: { value: this.big.texture } },
      vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
      // Uncovered texels keep a neutral normal and shade, so mips never fringe dark.
      fragmentShader: `uniform sampler2D uSrc; void main(){ ivec2 b=ivec2(gl_FragCoord.xy)*${SS}; vec4 s=vec4(0.),w=vec4(0.); ivec2 hi=textureSize(uSrc,0)-1;
 for(int y=-4;y<${SS + 4};y++) for(int x=-4;x<${SS + 4};x++){ vec4 t=texelFetch(uSrc,clamp(b+ivec2(x,y),ivec2(0),hi),0); bool in0=x>=0&&y>=0&&x<${SS}&&y<${SS}; if(in0) s+=vec4(t.rgb*t.a,t.a); w+=vec4(t.rgb*t.a,t.a); }
 vec3 rgb=s.a>0.?s.rgb/s.a:w.a>0.?w.rgb/w.a:vec3(.5,.5,.30); gl_FragColor=vec4(rgb,s.a/${(SS * SS).toFixed(1)}); }`,
    });
    this.scene = new Scene(); this.mesh = new Mesh(new BufferGeometry(), this.material); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
    const tri = new BufferGeometry(); tri.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.flat = new Scene(); this.quad = new Mesh(tri, this.reduce); this.quad.frustumCulled = false; this.flat.add(this.quad);
    this.camera = new OrthographicCamera(-1, 1, 1, -1, 0, 400); this.dir = new Vector3(); this.right = new Vector3(); this.up = new Vector3();
  }
  /** Bake for about `budgetMs`; true once every view and the mip chain are drawn. */
  step(renderer, budgetMs = 2) {
    if (this.done) return true;
    if (this.at === 0) { this.mesh.geometry.dispose(); this.mesh.geometry = buildTreeModel(0, 0); }
    const ready = [linked(renderer, this.scene, this.camera, this.big), linked(renderer, this.flat, this.camera, this.target)]; if (ready.includes(false)) return false;
    const t0 = performance.now(), prev = renderer.getRenderTarget(), auto = renderer.autoClear, alpha = renderer.getClearAlpha(), color = renderer.getClearColor(this.clear);
    const views = FRAMES * FRAMES;
    renderer.autoClear = true; renderer.setClearColor(0x000000, 0);
    try {
      do {
        const form = Math.floor(this.at / views), v = this.at % views, F = FORMS[form], c = this.camera;
        if (v === 0) { this.mesh.geometry.dispose(); this.mesh.geometry = buildTreeModel(form, 0); this.material.uniforms.uSize.value.set(F.r, F.h); }
        const n = viewDirection(v % FRAMES, Math.floor(v / FRAMES), this.dir), s = Math.min(1, Math.max(0, n.y));
        if (Math.abs(n.y) > .999) this.right.set(1, 0, 0); else this.right.set(n.z, 0, -n.x).normalize();
        this.up.crossVectors(n, this.right);
        const hw = F.r * VIEW_REACH, hv = F.h * .52 * Math.sqrt(1 - s * s) + F.r * VIEW_REACH * s;
        c.left = -hw; c.right = hw; c.top = hv; c.bottom = -hv; c.near = 1; c.far = 399; c.updateProjectionMatrix();
        c.matrixAutoUpdate = false; c.matrix.makeBasis(this.right, this.up, n).setPosition(n.x * 200, F.h * .5 + n.y * 200, n.z * 200); c.matrixWorldNeedsUpdate = true; c.updateMatrixWorld(true);
        renderer.setRenderTarget(this.big); renderer.render(this.scene, c);
        this.at++;
        const last = this.at === LAYERS;
        this.target.texture.generateMipmaps = last;
        renderer.setRenderTarget(this.target, this.at - 1); renderer.render(this.flat, c);
        if (last) this.done = true;
      } while (!this.done && performance.now() - t0 < budgetMs);
    } finally {
      renderer.setRenderTarget(prev); renderer.autoClear = auto; renderer.setClearColor(color, alpha);
    }
    this.ms += performance.now() - t0;
    if (this.done) { this.big.dispose(); this.mesh.geometry.dispose(); this.material.dispose(); this.reduce.dispose(); this.quad.geometry.dispose(); }
    return this.done;
  }
  dispose() { this.target.dispose(); if (!this.done) { this.big.dispose(); this.material.dispose(); this.reduce.dispose(); } }
}
