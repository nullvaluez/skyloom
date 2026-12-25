/**
 * NATURE: impostors baked in the page from the tree models, so a tree a
 * kilometre away is the tree next to you.
 *
 * One RGBA8 texture array: FRAMES x FRAMES views over the upper hemisphere
 * (hemi-octahedral, so straight down is a view like any other) for each form.
 *   R, G  the way the spray one sees there faces, octahedral, in the tree's own frame (the open side of the crown is a matter of its outline)
 *   B     the share of light that comes through to it, times its own light and dark against the mean
 *   A     coverage, filtered
 * Each view is drawn four times oversampled and averaged into its layer, a few
 * views a frame; the mip chain is built once at the end.
 *
 * Winter's bare crowns have a finer book of their own. One sees through them
 * and one picture is shown at a time (bare-crowns.js), so every bough counts;
 * R and G hold the way the wood runs there, as a line in the upper half.
 */
import { BufferAttribute, BufferGeometry, Color, DoubleSide, LinearFilter, LinearMipmapLinearFilter, Mesh, NearestFilter, NoBlending, OrthographicCamera, RGBAFormat, Scene, ShaderMaterial, UnsignedByteType, Vector2, Vector3, WebGLArrayRenderTarget, WebGLRenderTarget } from 'three';
import { BIRCH_BARE, FORMS, HAZE, OWN, isBare } from './species.js';
import { REACH, UNIT } from './trees.js';
import { linked } from '../pace/when-linked.js';

/** A book: views a side of the hemisphere's square, pixels of a view, whose pictures. */
export const BOOK = { frames: 7, w: 96, h: 128, forms: OWN }; // an array holds 2048 pictures
export const BARE_BOOK = { frames: 8, w: 128, h: 176, forms: HAZE.map((i) => FORMS[i]), wood: true };
/** Half width of a view, in crown radii. */
export const VIEW_REACH = REACH * 1.02;

export const OCT_GLSL = /* glsl */ `
vec2 wfOctEncode(vec3 n){ n/=abs(n.x)+abs(n.y)+abs(n.z); vec2 p=n.xz; if(n.y<0.) p=(1.-abs(p.yx))*vec2(p.x<0.?-1.:1.,p.y<0.?-1.:1.); return p*.5+.5; }
vec3 wfOctDecode(vec2 e){ e=e*2.-1.; vec3 n=vec3(e.x,1.-abs(e.x)-abs(e.y),e.y); float t=max(-n.y,0.); n.x+=n.x>=0.?-t:t; n.z+=n.z>=0.?-t:t; return normalize(n); }
`;
/** Which baked view shows a tree from a direction, and where the quad lies in it. */
export const viewGlsl = ({ frames }) => /* glsl */ `
const float WF_FRAMES=${frames.toFixed(1)};
vec3 wfViewDir(vec2 g){ vec2 e=g/(WF_FRAMES-1.)*2.-1.; vec3 v=vec3((e.x+e.y)*.5,0.,(e.x-e.y)*.5); v.y=1.-abs(v.x)-abs(v.z); return normalize(v); }
vec2 wfViewGrid(vec3 d){ d/=abs(d.x)+abs(d.y)+abs(d.z); return (vec2(d.x+d.z,d.x-d.z)*.5+.5)*(WF_FRAMES-1.); }
void wfBasis(vec3 n,out vec3 r,out vec3 u){ r=abs(n.y)>.999?vec3(1.,0.,0.):normalize(cross(vec3(0.,1.,0.),n)); u=cross(n,r); }
// Where the ray through quad point p meets the crown: the plane through its centre conjugate to v
// for an ellipsoid of the tree's proportions. A tall tree stays upright between two views.
vec3 wfSurface(vec3 p,vec3 v,float r,float h){ vec3 m=v/vec3(r*r,h*h*.25,r*r); return p-v*(dot(p,m)/dot(v,m)); }
// Half extents of a view: the crown's reach, and the tree's height seen from that elevation.
vec2 wfViewHalf(vec3 n,float r,float h){ float s=clamp(n.y,0.,1.); return vec2(r*${VIEW_REACH.toFixed(4)},h*.52*sqrt(1.-s*s)+r*${VIEW_REACH.toFixed(4)}*s); }
// One picture at a time, the nearest, and a short dissolve into the next: three laid over each other show three crowns' boughs, and that
// is felt in winter and a smooth green puff in summer. v: toward the eye; S: the quad's point on the crown; returns the two pictures and
// how much of the second shows, a and b: the place in them.
vec3 wfPick(vec3 v,vec3 S,float r,float h,out vec2 a,out vec2 b){
  vec2 g=wfViewGrid(normalize(vec3(v.x,max(v.y,0.),v.z))),c0=floor(min(g,vec2(WF_FRAMES-1.001))),t=g-c0; bool low=t.x>t.y;
  vec3 A=vec3(c0,1.-max(t.x,t.y)),B=vec3(c0+(low?vec2(1.,0.):vec2(0.,1.)),abs(t.x-t.y)),C=vec3(c0+1.,min(t.x,t.y)),D;
  if(B.z>A.z){D=A;A=B;B=D;} if(C.z>A.z){D=A;A=C;C=D;} if(C.z>B.z) B=C;
  vec3 x,y,n=wfViewDir(A.xy); wfBasis(n,x,y); a=vec2(dot(S,x),dot(S,y))/wfViewHalf(n,r,h)*.5+.5;
  n=wfViewDir(B.xy); wfBasis(n,x,y); b=vec2(dot(S,x),dot(S,y))/wfViewHalf(n,r,h)*.5+.5;
  return vec3(A.x+A.y*WF_FRAMES,B.x+B.y*WF_FRAMES,.5*smoothstep(.74,1.,B.z/A.z));
}
`;

/** Matches wfViewDir. */
export function viewDirection(i, j, frames, out = new Vector3()) {
  const ex = i / (frames - 1) * 2 - 1, ey = j / (frames - 1) * 2 - 1, x = (ex + ey) / 2, z = (ex - ey) / 2;
  return out.set(x, 1 - Math.abs(x) - Math.abs(z), z).normalize();
}

const SS = 4;
/** The sprays of a bare tree were made as dense as leaves need them: so much of their wood is there. */
export const TWIGS_THIN = 0.55;
const THIN = { [BIRCH_BARE]: 0.72 }; // a birch has few and fine ones
export class TreeBake {
  constructor(trees, leaves, book = BOOK) {
    const { frames, w, h, forms, wood } = book, layers = frames * frames * forms.length;
    this.trees = trees; this.book = book; this.layers = layers; this.clear = new Color(); this.at = 0; this.done = false; this.ms = 0;
    this.target = new WebGLArrayRenderTarget(w, h, layers, { format: RGBAFormat, type: UnsignedByteType, depthBuffer: false, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: false });
    this.target.texture.name = wood ? 'nature-bare-crowns' : 'nature-impostors'; this.target.texture.anisotropy = 1;
    this.big = new WebGLRenderTarget(w * SS, h * SS, { format: RGBAFormat, type: UnsignedByteType, minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false });
    this.material = new ShaderMaterial({
      name: wood ? 'nature-bake-wood' : 'nature-bake', side: DoubleSide, blending: NoBlending, toneMapped: false,
      uniforms: { uLeaf: { value: leaves.colour }, uData: { value: leaves.data }, uSize: { value: new Vector2(1, 1) }, uBare: { value: 0 }, uThin: { value: TWIGS_THIN }, uFrom: { value: new Vector3() } },
      vertexShader: `attribute vec4 aPos, aOpen, aKind; attribute vec2 aUv; uniform vec2 uSize; varying vec2 vU; varying vec4 vO; varying vec2 vLeaf; varying vec3 vP;
void main(){ vU=aUv; vO=vec4(aOpen.xyz*2.-1.,aOpen.w); vLeaf=aKind.xz; vP=aPos.xyz*${UNIT.toFixed(2)}*uSize.xyx; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      fragmentShader: `uniform sampler2D uLeaf,uData; uniform float uBare,uThin; uniform vec3 uFrom; varying vec2 vU; varying vec4 vO; varying vec2 vLeaf; varying vec3 vP; ${OCT_GLSL}
void main(){ vec4 c=texture2D(uLeaf,vU),d=texture2D(uData,vU); float leaf=vLeaf.x;
 // Twigs are thinner than a sample: the ${SS * SS} samples of a texel hold them by their share, each card with its own order.
 ivec2 q=ivec2(gl_FragCoord.xy)&3; int x=q.x^q.y; float step16=(float(((x&1)<<3)|((q.y&1)<<2)|(x&2)|((q.y&2)>>1))+.5)/16.;
 if(leaf>.5&&${wood ? 'c.a*uThin' : "c.a"}<(uBare>.5?fract(step16+floor(vLeaf.y*16.)/16.):.42)) discard;
 float light=vO.w*mix(1.,mix(.55,1.12,d.a),leaf);
 ${wood ? `// v runs along a limb and down a spray.
 vec2 ux=dFdx(vU),uy=dFdy(vU); vec3 way=dFdx(vP)*uy.x-dFdy(vP)*ux.x; way*=way.y<0.?-1.:1.;
 gl_FragColor=vec4(wfOctEncode(normalize(way+vec3(0.,1e-4,0.))),clamp(light,.004,1.),1.);` : `vec3 n=normalize(cross(dFdx(vP),dFdy(vP))); n*=dot(n,uFrom)<0.?-1.:1.;
 float fine=mix(1.,dot(c.rgb,vec3(.2126,.7152,.0722))*5.2,leaf*(1.-uBare));
 gl_FragColor=vec4(wfOctEncode(normalize(mix(vO.xyz+vec3(0.,1e-3,0.),n,leaf*(uBare>.5?.3:.62)))),clamp(light*fine,.004,1.),1.);`} }`,
    });
    this.reduce = new ShaderMaterial({
      name: 'nature-bake-reduce', depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false,
      uniforms: { uSrc: { value: this.big.texture } },
      vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
      // Uncovered texels keep a neutral direction and light, so mips never fringe dark.
      fragmentShader: `uniform sampler2D uSrc; void main(){ ivec2 b=ivec2(gl_FragCoord.xy)*${SS}; vec4 s=vec4(0.),w=vec4(0.); ivec2 hi=textureSize(uSrc,0)-1;
 for(int y=-4;y<${SS + 4};y++) for(int x=-4;x<${SS + 4};x++){ vec4 t=texelFetch(uSrc,clamp(b+ivec2(x,y),ivec2(0),hi),0); bool in0=x>=0&&y>=0&&x<${SS}&&y<${SS}; if(in0) s+=vec4(t.rgb*t.a,t.a); w+=vec4(t.rgb*t.a,t.a); }
 vec3 rgb=s.a>0.?s.rgb/s.a:w.a>0.?w.rgb/w.a:vec3(.5,.5,.5); gl_FragColor=vec4(rgb,s.a/${(SS * SS).toFixed(1)}); }`,
    });
    this.scene = new Scene(); this.mesh = new Mesh(new BufferGeometry(), this.material); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
    const tri = new BufferGeometry(); tri.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.flat = new Scene(); this.quad = new Mesh(tri, this.reduce); this.quad.frustumCulled = false; this.flat.add(this.quad);
    this.camera = new OrthographicCamera(-1, 1, 1, -1, 0, 400); this.dir = new Vector3(); this.right = new Vector3(); this.up = new Vector3();
  }
  /** Bake for about `budgetMs`; true once every view and the mip chain are drawn. */
  step(renderer, budgetMs = 2) {
    if (this.done) return true;
    const { frames, forms } = this.book;
    if (!this.mesh.geometry.attributes.aPos) this.mesh.geometry = this.trees.geometry(FORMS.indexOf(forms[0]), 0);
    const ready = [linked(renderer, this.scene, this.camera, this.big), linked(renderer, this.flat, this.camera, this.target)];
    if (ready.includes(false)) return false;
    const t0 = performance.now(), prev = renderer.getRenderTarget(), auto = renderer.autoClear, alpha = renderer.getClearAlpha(), color = renderer.getClearColor(this.clear), views = frames * frames;
    renderer.autoClear = true; renderer.setClearColor(0x000000, 0);
    try {
      do {
        const v = this.at % views, F = forms[Math.floor(this.at / views)], form = FORMS.indexOf(F), c = this.camera;
        if (v === 0) { this.mesh.geometry = this.trees.geometry(form, 0); this.material.uniforms.uSize.value.set(F.r, F.h); this.material.uniforms.uBare.value = isBare(form) ? 1 : 0; this.material.uniforms.uThin.value = THIN[form] ?? TWIGS_THIN; }
        const n = viewDirection(v % frames, Math.floor(v / frames), frames, this.dir), s = Math.min(1, Math.max(0, n.y));
        if (Math.abs(n.y) > 0.999) this.right.set(1, 0, 0); else this.right.set(n.z, 0, -n.x).normalize();
        this.up.crossVectors(n, this.right);
        const hw = F.r * VIEW_REACH, hv = F.h * 0.52 * Math.sqrt(1 - s * s) + F.r * VIEW_REACH * s;
        c.left = -hw; c.right = hw; c.top = hv; c.bottom = -hv; c.near = 1; c.far = 399; c.updateProjectionMatrix();
        this.material.uniforms.uFrom.value.copy(n); c.matrixAutoUpdate = false; c.matrix.makeBasis(this.right, this.up, n).setPosition(n.x * 200, F.h * 0.5 + n.y * 200, n.z * 200); c.matrixWorldNeedsUpdate = true; c.updateMatrixWorld(true);
        renderer.setRenderTarget(this.big); renderer.render(this.scene, c);
        this.at++;
        const last = this.at === this.layers;
        this.target.texture.generateMipmaps = last;
        renderer.setRenderTarget(this.target, this.at - 1); renderer.render(this.flat, c);
        if (last) this.done = true;
      } while (!this.done && performance.now() - t0 < budgetMs);
    } finally {
      renderer.setRenderTarget(prev); renderer.autoClear = auto; renderer.setClearColor(color, alpha);
    }
    this.ms += performance.now() - t0;
    if (this.done) { this.big.dispose(); this.material.dispose(); this.reduce.dispose(); this.quad.geometry.dispose(); }
    return this.done;
  }
  dispose() { this.target.dispose(); if (!this.done) { this.big.dispose(); this.material.dispose(); this.reduce.dispose(); } }
}
