import { CanvasTexture, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector3, Vector4 } from 'three';

/** The count, small, over the tower: it stands on the picture without a box and is written anew once a second. */
export class CountLabel {
  constructor() {
    const c = (this.canvas = document.createElement('canvas')); c.width = 256; c.height = 64; this.ink = c.getContext('2d'); this.text = ''; this.at = new Vector3();
    this.texture = new CanvasTexture(c); Object.assign(this.texture, { minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false });
    this.u = { uT: { value: this.texture }, uAt: { value: new Vector4() }, uLight: { value: 1 } };
    const m = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ name: 'rocket-count', uniforms: this.u, vertexShader: 'uniform vec4 uAt;varying vec2 v;void main(){v=uv;gl_Position=vec4(uAt.xy+position.xy*uAt.zw,0.,1.);}', fragmentShader: 'uniform sampler2D uT;uniform float uLight;varying vec2 v;void main(){vec4 c=texture2D(uT,v);gl_FragColor=vec4(vec3(uLight)*c.r,c.a);}', transparent: true, depthTest: false, depthWrite: false })); m.frustumCulled = false;
    this.scene = new Scene().add(m); this.flat = new OrthographicCamera(); this.shown = false;
  }
  write(text) {
    if (text === this.text) return; this.text = text; const { ink, canvas: { width: w, height: h } } = this; ink.clearRect(0, 0, w, h); ink.font = `600 46px ${getComputedStyle(document.body).fontFamily}`; ink.textAlign = 'center'; ink.textBaseline = 'middle';
    ink.shadowColor = 'rgba(0,0,0,.85)'; ink.shadowBlur = 7; ink.fillStyle = '#fff'; ink.fillText(text, w / 2, h / 2 + 2); this.texture.needsUpdate = true;
  }
  /** Where in the scene as it is drawn it stands. width, height: of the picture. */
  place(p, camera, width, height, light) { const { at } = this; at.copy(p).project(camera); this.shown = at.z > -1 && at.z < 1 && Math.abs(at.x) < 1.1 && Math.abs(at.y) < 1.1 && p.clone().applyMatrix4(camera.matrixWorldInverse).z < 0; const s = Math.max(24, height / 48); this.u.uAt.value.set(at.x, at.y + (1.6 * s) / height, (2 * s) / width, (0.5 * s) / height); this.u.uLight.value = light; }
  dispose() { this.texture.dispose(); this.scene.children[0].geometry.dispose(); this.scene.children[0].material.dispose(); }
}
