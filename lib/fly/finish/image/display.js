import { Vector2, Vector3, Vector4 } from 'three';
import { arrivalDisplay } from '../../cloud-arrival.js';
import { binocularDisplay } from '../../lounge-fidelity.js';
import { SIGHT_GLSL, pilotSight } from '../flight/pilot-sight.js';
import { createEye } from './eye.js';
import { createLens } from './lens.js';
import { Quad } from './quad.js';
import { picture } from './skylight.js';
import { flyView } from './view.js';
import { SUN_GLARE_GLSL, createSunGlare } from './sun-glare.js';

/**
 * Scene light to screen in one pass (audit/image.md 4.11): glare, exposure,
 * one curve, colour, dither. The numbers were set hour by hour on dumps of the
 * game's own scene light.
 */
/** By degrees of sun; between two columns the numbers follow it. */
const DEG = [-12, -3, 1, 7, 25, 45];
const HOURS = {
  n: [1.6, 1.7, 1.75, 1.9, 2, 2], // contrast
  v0: [0.48, 0.465, 0.475, 0.46, 0.465, 0.43], // what middle grey becomes on the screen
  toeS: [0.56, 0.54, 0.5, 0.5, 0.5, 0.5], // toe: how steep
  toeAt: [-1.8, -1.7, -1.5, -1.4, -1.3, -1.25], // where it begins, stops under middle grey
  rods: [0.88, 0.25, 0, 0, 0, 0], // by night the eye sees no colour in what is dark
  fireAt: [7, 5.5, 5, 5, 5, 5], // stops over middle grey at which a light begins to turn white
  form: [0, 0.1, 0.25, 0.3, 0.3, 0.3], // in the lights, how much more a thing stands out from what is round it
  room: [0, 0.2, 0.45, 0.36, 0.2, 0.2], // how far a large bright area, a snowfield or a cloud, steps down as a whole, so that its own shades fit in
  lift: [0.5, 0.5, 0.6, 0.85, 0.7, 0.7], // and a large dark area, a wood under a bright sky, a field beside a town, steps up
  fall: [0.5, 0.2, 0, 0, 0, 0], // beside lamps the eye sees less in the dark: a city's walls stay black
  liftAt: [-1.4, -1.2, -0.75, -0.35, -0.1, -0.1], // from here on, stops under middle grey
  top: [0, 0, 0.17, 0.15, 0.1, 0.1], // the long shoulder: how much slower the lights go to white, so that a white wall, a cloud in the sun and the sun are three whites
  topAt: [1.3, 1.3, 0.9, 0.8, 0.7, 0.6], // from here on, stops over middle grey
  hueLow: [0.6, 0.6, 0.6, 0.65, 0.75, 0.8], // how much of its own hue the dark keeps
  hueHigh: [0.25, 0.3, 0.6, 0.9, 0.85, 0.75], // the light: a wall in the last sun goes pale by each channel's own bend, and brick, stone and glass end in one cream
  hueFire: [0.5, 0.5, 0.3, 0, 0, 0], // fiery light, on top of that
  keep: [0.455, 0.46, 0.5, 0.76, 0.62, 0.56], // how far the lights' colours lie apart: .455 is as in the scene; the middle tones, on the steep of the curve, have .6
  color: [1.2, 1.2, 1.2, 1.2, 1.17, 1.18], // colour
  blue: [0.15, 0.2, 0.25, 0.12, 0.12, 0.15], // more of it for blue
  green: [0.2, 0.2, 0.1, 0, -0.05, -0.05], // and for green
  shadeR: [0.93, 0.9, 0.87, 0.9, 0.97, 1], // the shade's cast, red
  shadeB: [1.1, 1.12, 1.2, 1.14, 1.03, 0.98], // and blue
  whiteR: [1, 0.95, 0.95, 0.93, 1, 1.02], // white balance, red: between the golden sun and the blue shade
  whiteB: [1.03, 1.07, 1.06, 1.11, 1, 0.965], // and blue
  white: [0, 0, 0.15, 0.4, 0.55, 0.5], // how far the eye takes what lies in the sun for white: a white wall and a cloud lose so much of the sun's own gold, and brick, sage and stone stand apart beside them. What is dimmer keeps it, and so does the sky
  glare: [0.21, 0.16, 0.08, 0.05, 0.035, 0.035], // the part of all light the lens spreads
  spread: [0.6, 0.62, 0.7, 0.72, 0.72, 0.72], // how wide: windows get a rim of light, the walls between them stay black
  level: [-1.45, -0.9, 0.9, 1.33, 0.85, 0.93], // what a light meter reads on an ordinary view, stops over middle grey
};
const look = {};

/** The operator's numbers for a sun this high. */
export function displayAt(deg, out = {}) {
  let i = 1;
  while (i < DEG.length - 1 && DEG[i] < deg) i++;
  const t = Math.min(1, Math.max(0, (deg - DEG[i - 1]) / (DEG[i] - DEG[i - 1])));
  for (const k in HOURS) out[k] = HOURS[k][i - 1] + (HOURS[k][i] - HOURS[k][i - 1]) * t;
  return out;
}

const DISPLAY = /* glsl */ `
uniform vec4 uCurve,uForm,uDim,uLift;uniform vec3 uGain,uShade;uniform vec4 uHue,uSat,uWhite; // uWhite: what makes the sun's light white, 1 / how golden it is (stops between red and blue)
const vec3 LW=vec3(.2126,.7152,.0722);
float rodsSee=1.; // where the cabin stands COCKPIT writes the night, 0..1, as an alpha below 0: lamps light it, and by lamplight the eye sees colour
vec3 soft(vec3 x){return mix(log(1.+exp(min(x,vec3(30.)))),x,step(vec3(30.),x));}
vec3 flyDisplay(vec3 x,vec3 around){ // around: the same light, spread wide
  x=max(x,0.);float own=log2(max(x.r,1e-6)/max(x.b,1e-6))*uWhite.w; // 1 = as golden as the sun: a white wall, a cloud. Brick and a burning horizon are more so and stay themselves
  x*=uGain*mix(vec3(1.),uWhite.rgb,smoothstep(-.6,1.4,log2(max(dot(x*uGain,LW),1e-6)/.18))*smoothstep(.35,.75,own)*(1.-smoothstep(1.15,1.65,own)));
  float a=log2(max(dot(around*uGain,LW),1e-5)/.18),b=log2(max(dot(x,LW),1e-6)/.18);
  x*=exp2(uForm.x*clamp(b-a,-1.2,1.2)*smoothstep(-.5,1.,b)-uForm.y*min(.4*soft(vec3((a-1.7)/.4)).x,1.6)*smoothstep(.5,2.,b)-uLift.z*clamp(a-b-.6,0.,2.2)*(1.-smoothstep(-1.5,.5,b)));
  // By moonlight there is no green field and no red roof: what is dark goes to a cool grey, what the moon lights brightly to silver.
  // Lamps and what they light are warm or bright and keep their colour, and the sky keeps its deep blue: it is deeper than that of mist, snow or cloud in its light.
  float lamplit=smoothstep(.98,1.2,x.r/max(x.g,1e-6)),moonlit=(1.-lamplit)*(1.-smoothstep(1.2,2.8,b));
  x=mix(x,dot(x,vec3(.12,.58,.3))*mix(uDim.rgb,vec3(.92,1.,1.13),smoothstep(-1.5,.5,b)),rodsSee*uForm.z*max((1.-smoothstep(-3.,.5,b))*(1.-.5*lamplit),moonlit)*(1.-uDim.a*smoothstep(.56,.72,1.-max(x.r,x.g)/max(x.b,1e-6))));
  x*=mix(uShade,vec3(1.),smoothstep(-2.5,1.,log2(max(dot(x,LW),1e-6)/.18))); // cool shade beside warm light: that is what glows
  float m=max(max(x.r,max(x.g,x.b)),1e-6);vec3 t=log2(max(x,vec3(1e-6))/.18);
  t+=(1.-uCurve.z)*.45*soft((uCurve.w-t)/.45)-uLift.w*.5*soft((t-uSat.w)/.5);
  // A curve for each channel lets strong light bend to white, but its contrast turns blue shade to navy, and it bends fire to
  // yellow. So the hue the light had is put back: much in the dark, nearly all of it in the lights, and there as far apart as in the middle tones; none in what blinds.
  // Less of it in blue: made lighter with its channels in one proportion, a blue sky turns violet to the eye; by each channel's own bend it stays a blue sky.
  vec3 c=1./(1.+uCurve.y*exp2(-uCurve.x*t));float top=max(c.r,max(c.g,c.b)),fire=smoothstep(.5,.8,1.-x.b/max(x.r,1e-6));
  float up=smoothstep(.15,.75,top);
  c=mix(c,top*pow(x/m,vec3(mix(1./2.2,uHue.w,up))),mix(uHue.x,uHue.y+uHue.z*fire,up)*(1.-.65*smoothstep(.1,.6,1.-max(x.r,x.g)/max(x.b,1e-6)))*(1.-smoothstep(uForm.w,uForm.w+3.,log2(m/.18))));
  float y=dot(c,LW),mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b));
  float wB=smoothstep(0.,.12,c.b-max(c.r,c.g)),wG=smoothstep(0.,.06,c.g-c.b)*smoothstep(-.04,.04,c.g-c.r);
  float s=(uSat.x+uSat.y*wB+uSat.z*wG)*(1.-.35*(mx-mn)/max(mx,1e-4)),room=max(min(.98*y/max(y-mn,1e-4),(1.-y)/max(mx-y,1e-4)),0.);
  return clamp(y+(c-y)*min(s,room),0.,1.);
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uColor,uGlare,uAround,uEye;uniform float uGlareMix,uSeed,uDensity;uniform vec4 uVeil;
${DISPLAY}${SUN_GLARE_GLSL}${SIGHT_GLSL}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
// A small picture seen large without its texels: a cubic B-spline in four taps.
vec3 smoothly(sampler2D s,vec2 uv){
  vec2 n=vec2(textureSize(s,0)),p=uv*n-.5,f=fract(p),a=(1.-f)*(1.-f)*(1.-f)/6.,b=(4.+f*f*(3.*f-6.))/6.,d=f*f*f/6.,g=a+b;p+=.5-f;
  vec4 q=vec4(p-1.+b/g,p+1.+d/(1.-g))/n.xyxy;
  return mix(mix(texture(s,q.zw).rgb,texture(s,q.xw).rgb,g.x),mix(texture(s,q.zy).rgb,texture(s,q.xy).rgb,g.x),g.y);
}
void main(){
  float eye=exp2(texelFetch(uEye,ivec2(0),0).r),dark=log2(max(eye*dot(smoothly(uAround,vUv)*uGain,LW),1e-6)/.18);
  eye*=exp2(min(uLift.x*.5*soft(vec3((uLift.y-dark)/.5)).x,2.2));vec3 wide=texture(uGlare,vUv).rgb;
  vec4 here=texelFetch(uColor,ivec2(gl_FragCoord.xy),0);rodsSee=1.+clamp(here.a,-1.,0.);
  vec3 c=flyDisplay(eye*(mix(here.rgb,wide,uGlareMix)+sunGlare(vUv)),eye*wide);
  c=pow(c,vec3(1.+uDensity));                                    // binoculars at a bright sky
  c=mix(c,uVeil.rgb,clamp(.70+.18*vUv.y+.035*(1.+sin(vUv.x*12.+sin(vUv.y*17.))),0.,1.)*uVeil.a); // the cloud an arrival comes out of
  if(uSight.x>0.)c=sight(c,vUv);                                 // a hard turn drains the pilot
  float n=hash(gl_FragCoord.xy+uSeed)+hash(gl_FragCoord.xy+uSeed+71.7)-1.;   // triangular, a code at most
  oColor=vec4(c+n/255.,1.);
}`;

export function createDisplay() {
  const lens = createLens(), sun = createSunGlare(), eye = createEye(), v = () => ({ value: new Vector4() }), v3 = () => ({ value: new Vector3() });
  const uniforms = { uColor: { value: null }, uGlare: { value: lens.texture }, uAround: { value: null }, uLift: v(), uEye: { value: null }, uGlareMix: { value: 0 }, uSeed: { value: 0 }, uDensity: { value: 0 }, uSight: { value: new Vector2() }, uVeil: v(), uCurve: v(), uGain: v3(), uShade: v3(), uHue: v(), uSat: v(), uForm: v(), uDim: v(), uWhite: v(), ...sun.uniforms };
  const quad = new Quad('FlyDisplay', FRAGMENT, uniforms);
  return {
    quads: [lens.down, lens.up, sun.quad, eye.quad, quad], uniforms, look, sun, eye,
    /** later: all but the last draw, the one on the canvas, which show() does. */
    render(gl, picked, env, later = false) {
      const u = uniforms, o = displayAt(picture.sunDeg, look), ahead = picture.facing, toward = (v, w) => v + (w - v) * ahead, gain = picture.exposure * gl.toneMappingExposure, dark = env?.night ?? 0;
      // By day it opens little, least between towers: their dark windows are no reason to bleach the stone round them. Under a closed deck it opens further.
      picture.foot?.look(o, picked);
      const opens = dark * 0.5 + (1 - dark) * (0.4 - 0.3 * picture.town + 0.4 * (env?.overcast ?? 0));
      lens.render(gl, picked.texture, picked.width, picked.height, 11.5 / gain, o.spread);
      sun.render(gl, picked.texture, picture.sun);
      eye.render(gl, { from: lens.widest, usual: o.level + 0.5 * picture.facing, lowest: -0.9 - 0.7 * dark, highest: opens * (1 - picture.blind), exposure: gain, dark, dt: flyView.dt, cut: flyView.cut, by: picture.foot?.quad });
      u.uEye.value = eye.texture; u.uAround.value = lens.around; u.uLift.value.set(o.lift, o.liftAt, o.fall, o.top);
      u.uColor.value = picked.texture; u.uGain.value.set(o.whiteR, 1, o.whiteB).multiplyScalar(gain);
      u.uGlareMix.value = o.glare;
      // Moonlight reads blue; the murk of a cloud at night is grey.
      const grey = picture.blind, used = picture.used * (1 - dark);
      u.uForm.value.set(o.form, o.room, o.rods + (1 - o.rods) * grey, o.fireAt); u.uDim.value.set(0.82 + 0.12 * grey, 1, 1.28 - 0.2 * grey, 0.8 * (1 - grey));
      u.uCurve.value.set(o.n, 1 / o.v0 - 1, o.toeS, o.toeAt); u.uShade.value.set(o.shadeR + used * (1 - o.shadeR), 1, o.shadeB + used * (1 - o.shadeB));
      // Before a burning sky the lights may go pale; what the sun behind one lights keeps its colour.
      u.uHue.value.set(o.hueLow, toward(o.hueHigh, 0.2), toward(o.hueFire, 0.5), toward(o.keep, 0.455)); u.uSat.value.set(o.color, o.blue, o.green, o.topAt);
      const [r, g, b] = picture.sun.light, light = 0.2126 * r + 0.7152 * g + 0.0722 * b, stops = Math.log2(Math.max(r, 1e-6) / Math.max(b, 1e-6)), k = light > 0 && stops > 0.15 ? -o.white * (1 - dark) * (1 - 0.3 * ahead) : 0;
      const w = [r, g, b].map((c, i) => Math.max(c / Math.max(light, 1e-6), 1e-3) ** k * (i === 1 ? 1 - 0.04 * k : 1)), // sunlight in the screen's own colours is a touch magenta: a white roof was, too
        same = light > 0 ? light / (0.2126 * r * w[0] + 0.7152 * g * w[1] + 0.0722 * b * w[2]) : 1; // a white wall keeps its lightness
      u.uWhite.value.set(...(k ? w.map((c) => c * same) : [1, 1, 1]), 1 / Math.max(stops, 0.2));
      u.uSeed.value = (u.uSeed.value + 13.7) % 1000; u.uDensity.value = binocularDisplay.density; u.uSight.value.set(pilotSight.dark, picked.width / picked.height);
      const white = 0.22 + 0.58 * (env?.day ?? 1), h = env?.horizon ?? [0, 0, 0];
      u.uVeil.value.set(white + h[0] * 0.16, white + h[1] * 0.18, white + h[2] * 0.23, arrivalDisplay.earth ? 0 : arrivalDisplay.veil);
      if (!later) quad.render(gl, null);
    },
    show(gl) { quad.render(gl, null); },
    dispose() { lens.dispose(); sun.dispose(); eye.dispose(); quad.dispose(); },
  };
}
