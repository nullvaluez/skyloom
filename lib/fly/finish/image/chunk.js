import { ShaderChunk } from 'three';

/** Sky and bounced light on a surface facing n (true x east, y up), as irradiance: up, down, toward the sun, away, the sides. */
export const AMBIENT_GLSL = /* glsl */ `
float flySkyShare=1.; // below 1 before the lights chunk: how much of the sky this point sees
float flyAbove=0.; // and here, before it too, how high over the ground it is (m): a tree behind a house does not shade its front (light/tree-shade.js)
vec3 flyAmbient(vec3 n){
  vec2 s=normalize(flyF.sunDir.xz+vec2(1e-5,0.));float a=dot(n.xz,s),y=n.y*n.y,x=a*a;
  return (y*(n.y>0.?flyF.amb[0]:flyF.amb[1])+x*(a>0.?flyF.amb[2]:flyF.amb[3])+max(0.,1.-y-x)*flyF.amb[4]).rgb;
}
// 1 where LIGHT knows how much sky, wall and lamp a place sees (light/light-pass.js) and puts it in afterwards: a guess of one's own stays out there. p in view space.
float flyPlacedAt(vec3 p,mat4 v){vec3 q=p-v[3].xyz;vec2 e=abs(vec2(dot(v[0].xyz,q),dot(v[2].xyz,q))-flyF.placeAt.xy)*flyF.placeAt.z;return flyF.placeAt.w*(1.-smoothstep(.7,.9,max(e.x,e.y)));}
#define flyPlaced(p) flyPlacedAt(p,viewMatrix)
`;

/**
 * Something that moves by itself, a car, a boat, a bird, says how far each of
 * its points went: `defines: { FLY_MOVES: '' }` and, once gl_Position is set,
 * `flyMoved(vec3 perSecond)` in scene units. The scene's alpha is then
 * below zero and holds the way on the screen, two numbers of -87..87 in the
 * fifteen bits of a half float, finest near zero.
 */
const MOVES = 'float flyTagMoving(vec2 px){ivec2 q=ivec2(clamp(floor(sign(px)*sqrt(min(abs(px)/48.,1.))*87.+flyDither()),-87.,87.))+87;return -unpackHalf2x16(uint(1024+q.x*175+q.y)).x;}';
/** For the passes that read that alpha: the share of a pixel's light that is sky and bounce, and the way its thing went by itself, output px. */
export const TAG_GLSL = /* glsl */ `
float flyWetShare(float a){return a>.9963&&a<1.?(floor(a*2048.+.5)-2041.)/6.:-1.;} // paved and wet (light/wet.js): the share in sixths; below 0: it is not
float flyShareOf(float a){float s=a<0.?1.:mod(a,2.),w=flyWetShare(a);return w<0.?s<1.?s:.4:w;}
vec2 flyWayOf(float a){
  int c=a<0.?int(packHalf2x16(vec2(-a,0.))&0x7fffu)-1024:-1;if(c<0)return vec2(0.);
  vec2 q=vec2(c/175,c%175)-87.;return sign(q)*q*q*(48./7569.);
}
`;

/**
 * `#include <fly_image>`: what a material may ask the picture. It compiles with
 * FINISH_IMAGE off too and then answers neutrally. The shader gate defines
 * FLY_IMAGE and the block flyF on the main canvas; `gl_FragColor` is a macro
 * three sets in fragment shaders only (the gate sets FLY_FRAGMENT for GLSL3).
 */
ShaderChunk.fly_image = /* glsl */ `
#ifndef FLY_IMAGE_GLSL
#define FLY_IMAGE_GLSL
#ifndef FLY_MOVER
#define FLY_MOVER 0
#endif
#define flyMipScale() 1. // gradients from dFdx and dFdy are the right size already
#ifdef FLY_IMAGE
#ifndef FLY_FRAGMENT
${AMBIENT_GLSL}#endif
float flyMipBias(){return flyF.time.w;} // for texture(); texture2D() has it, and dFdx, dFdy and fwidth answer to the same size
vec2 flyWorldXZ(vec3 p){return p.xz+flyF.anchor.xy;}
float flyPx(float dist){return dist*flyF.flags.y;}
float flyRenderPx(){return flyF.res.y/flyF.res.w;}
#ifdef FLY_FRAGMENT
float flyTag(float share){return 2.*float(FLY_MOVER)+clamp(share,0.,.996)+(FLY_MOVER==0?flyHash:0.);}
#endif
#define FLY_SHIFT flyF.dither.xy
#define FLY_STEP flyF.dither.z
#else
float flySkyShare=1.,flyAbove=0.;
float flyMipBias(){return 0.;}
vec2 flyWorldXZ(vec3 p){return p.xz;}
float flyPx(float dist){return dist*8.3e-4;}
float flyRenderPx(){return 1.;}
float flyTag(float share){return 1.;}
vec3 flyAmbient(vec3 n){return vec3(0.);}
#define FLY_SHIFT vec2(0.)
#define FLY_STEP 0.
#endif
// Size in render pixels of a light or a car that must not fall between samples, and what is left of its brightness then.
float flyPointPx(float metres,float dist,float minPx){return max(minPx,metres/max(flyPx(dist),1e-6)*flyRenderPx());}
float flyPointGain(float metres,float dist,float minPx){float s=metres/max(flyPx(dist),1e-6)*flyRenderPx()/minPx;return min(1.,s*s);}
#ifdef FLY_MOVES
varying vec2 vFlyMove;
#if !defined( gl_FragColor ) && !defined( FLY_FRAGMENT )
#ifdef FLY_IMAGE
void flyMoved(vec3 perSecond){vec4 b=gl_Position-projectionMatrix*(viewMatrix*vec4(perSecond*flyF.time.z,0.));vFlyMove=min(b.w,gl_Position.w)>0.?(gl_Position.xy/gl_Position.w-b.xy/b.w)*.5*flyF.res.zw:vec2(0.);}
#else
void flyMoved(vec3 perSecond){vFlyMove=vec2(0.);}
#endif
#endif
#endif
#if defined( gl_FragColor ) || defined( FLY_FRAGMENT )
// 0..1. In a frame every 4x4 pixels hold 16 even steps; from frame to frame each pixel goes on by the golden section, so that
// whichever frames count for it, their steps lie evenly, and a fade by discard averages to its exact opacity.
float flyDither(){
  vec2 p=gl_FragCoord.xy+FLY_SHIFT;ivec2 q=ivec2(p)&3;int x=q.x^q.y;
  float b=float(((x&1)<<3)|((q.y&1)<<2)|(x&2)|((q.y&2)>>1));
  return fract((b+fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))))*.0625+FLY_STEP);
}
// Say so where a surface shows by its share of the pixel, before or after the discard: the rebuild then takes this pixel from its nine neighbours, and no dots stay.
#ifdef FLY_IMAGE
void flyHashed(){flyHash=16.;}
#else
void flyHashed(){}
#endif
${MOVES}
void flyFadeIn(float k){if(k<1.){flyHashed();if(flyDither()>=k)discard;}}
void flyFadeOut(float k){if(k>0.){flyHashed();if(flyDither()<k)discard;}}
#ifdef FLY_IMAGE
void flyAlphaClip(float a,float cut){if(a<cut+(flyDither()-.5)*.5)discard;}
#else
void flyAlphaClip(float a,float cut){if(a<cut)discard;}
#endif
vec4 flyTex(sampler2D s,vec2 uv){return texture(s,uv,flyMipBias());}
vec4 flyTexArray(highp sampler2DArray s,vec3 uvl){return texture(s,uvl,flyMipBias());}
#endif
#endif
`;

/**
 * The scene's alpha says which body a pixel belongs to and how much of its
 * light is indirect: 2 x mover id + share. An opaque shader that knows nothing
 * of this writes 1, which reads as "the world, share unknown".
 */
const OPAQUE = ShaderChunk.opaque_fragment, FROM = 'gl_FragColor = vec4( outgoingLight, diffuseColor.a );';
if (OPAQUE.split(FROM).length !== 2) throw new Error('fly_image: opaque_fragment changed');
ShaderChunk.opaque_fragment = OPAQUE.replace(FROM, /* glsl */ `#if defined( FLY_IMAGE ) && defined( OPAQUE )
#ifndef FLY_MOVER
#define FLY_MOVER 0
#endif
#ifdef RE_IndirectDiffuse
	diffuseColor.a = dot( reflectedLight.indirectDiffuse + .5 * reflectedLight.indirectSpecular, vec3( .2126, .7152, .0722 ) ) / max( dot( outgoingLight, vec3( .2126, .7152, .0722 ) ), 1e-5 );
#else
	diffuseColor.a = 0.;
#endif
	diffuseColor.a = 2. * float( FLY_MOVER ) + clamp( diffuseColor.a, 0., .996 ) + ( FLY_MOVER == 0 ? flyHash : 0. );
#ifdef FLY_MOVES
	diffuseColor.a = flyTagMoving( vFlyMove );
#endif
#endif
${FROM}`);
