import { MeshStandardMaterial, Vector3, Vector4 } from 'three';
import { GLOBE } from '../../../fly-constants.js';
import { ZONE } from '../../../live-aircraft-geometry.js';
import { applyBendAirAnchor } from '../../../toy-world/world-bend.js';
import { STAR_DECL, STAR_DEFINES, STAR_VERT } from '../../image/star.js';
import { SHADE_FRAG, SHADE_VERT_DECL, SHADE_VERT_POS } from '../traffic-surface.js';
import SHEET from './sheet.json' with { type: 'json' };

/**
 * The one aircraft beside us. Its vertices move as the fleet's do (fleet-material.js), its paint comes from the sheet
 * near/coat.js has made for it: colour and panes in uCoat; slopes, gloss and bare metal in uSkin.
 */
const PER_TURN = (SHEET.tiles.hull[3] - 2 * SHEET.edge) / SHEET.high; // of the sheet's height: once round the hull
const INK = 17; // zone of what stands behind the panes

// What art/finish/aircraft/near.py names (INKS): colour, roughness; bare metal; light of its own by night.
const INKS = [
  [0.1, 0.105, 0.11, 0.8, 0, 0], [0.03, 0.032, 0.035, 0.6, 0, 1], [0.42, 0.26, 0.18, 0.55, 0, 0], [0.045, 0.032, 0.024, 0.7, 0, 0], [0.55, 0.56, 0.58, 0.8, 0, 0], [0.02, 0.021, 0.024, 0.7, 0, 0],
  [0.06, 0.065, 0.08, 0.85, 0, 0], [0.02, 0.02, 0.022, 0.5, 0, 0], [0.3, 0.31, 0.3, 0.5, 0, 0], [0.45, 0.46, 0.47, 0.34, 0.85, 0], [0.09, 0.075, 0.066, 0.55, 0.5, 0], [0.22, 0.2, 0.185, 0.42, 0.75, 0],
  [0.3, 0.28, 0.26, 0.4, 0.8, 0], [0.24, 0.245, 0.26, 0.34, 0.35, 0], [0.5, 0.51, 0.52, 0.55, 0, 0], [0.05, 0.052, 0.055, 0.55, 0.1, 0], [0.03, 0.03, 0.032, 0.6, 0, 0], [0.7, 0.71, 0.72, 0.15, 0.95, 0],
];
const num = (v) => v.toFixed(3), INK_GLSL = `const vec4 INK[${INKS.length}] = vec4[](${INKS.map((i) => `vec4(${i.slice(0, 4).map(num)})`)});\nconst vec2 INK_MORE[${INKS.length}] = vec2[](${INKS.map((i) => `vec2(${i.slice(4).map(num)})`)});\n`;

/** Where near.py's drivers 6 and 7 turn: heads, and the arm that waves (hidden while it does not). */
export const CREW_PART = /* glsl */ `
    else if ( drv == 6 ) { ang = pid == 26 ? uNearCrew.x : uNearCrew.y; }
    else if ( drv == 7 ) { ang = .55 * sin( uFleetTime * 9. ) * uNearCrew.z; fleetHide = step( uNearCrew.z, .02 ); }`;

const VERT = /* glsl */ `
vNearAft = normalize( normalMatrix * ( mat3( instanceMatrix ) * vec3( 0., 0., 1. ) ) );
`;
const HEAD = /* glsl */ `
${STAR_DECL}#include <fly_image>
uniform sampler2D uCoat, uSkin;
uniform vec4 uFleetBody, uFleetNight;
uniform vec3 uNearEye;   // our eye in its own frame, metres
uniform vec4 uNearCrew;  // w: the light over their heads, which they switch on to be seen
uniform vec4 uNearIn;    // how far it has come in, 0..1; 1 / the girth of its cabin; its plugs
varying vec3 vFleetLocal, vFleetNormal;
varying vec2 vFleetUv;
varying float vFleetStation, vFleetShade;
flat varying float vFleetZone;
flat varying vec4 vFleetInst;
flat varying vec3 vNearAft;
vec3 nearAcross( vec3 along, vec3 n ) { vec3 c = cross( along, n ); return c * inversesqrt( max( dot( c, c ), 1e-12 ) ); } // a fan, a bulkhead: square to the hull there is no way round it, but a number
${INK_GLSL}
`;
const SURFACE = /* glsl */ `
if ( uNearIn.x < 1. ) flyFadeIn( uNearIn.x );
int zone = int( vFleetZone + .5 );
bool hull = zone == ${ZONE.BODY}, painted = hull || zone == ${ZONE.WING} || zone == ${ZONE.FIN} || zone == ${ZONE.NACELLE} || zone == ${ZONE.FAIRING} || zone == ${ZONE.STAB};
vec3 P = vFleetLocal, N = normalize( vFleetNormal );
vec2 at = vec2( hull ? vFleetStation / ( 2. * uFleetBody.x + uNearIn.z + uNearIn.w ) : vFleetUv.x, vFleetUv.y );
vec4 coat = texture2D( uCoat, at ), skin = texture2D( uSkin, at );
vec3 nearCol = coat.rgb, nearEmit = vec3( 0. );
float nearRough = skin.b, nearMetal = skin.a, pane = hull ? 1. - coat.a : 0.;
vec2 slope = skin.rg * 2. - 1.; slope *= abs( slope ) * ${SHEET.slope};
{
  // A window is a hole in a wall a hand's breadth thick: the ray goes on behind the pane and meets the shade, the dark cabin or the frame's own side.
  vec3 v = normalize( uNearEye - P ), round_ = nearAcross( vec3( 0., 0., 1. ), N );
  vec2 go = -vec2( v.z, dot( v, round_ ) ) * .055 / max( dot( v, N ), .2 );
  vec2 deep = at + go * vec2( 1. / ( 2. * uFleetBody.x + uNearIn.z + uNearIn.w ), uNearIn.y * ${PER_TURN.toFixed(6)} );
  vec4 in_ = texture2D( uCoat, deep ), lamp = texture2D( uSkin, deep );
  if ( pane > .01 ) {
    float open = 1. - in_.a;
    vec3 behind = mix( vec3( .20, .195, .18 ) * ( .35 + .5 * max( N.y, 0. ) ), in_.rgb, open );
    nearCol = mix( coat.rgb, behind, pane ); nearRough = mix( .3, .045, pane ); nearMetal *= 1. - pane; slope *= 1. - pane;
    nearEmit += vec3( 1., .72, .43 ) * uFleetNight.x * pane * mix( .16 * lamp.b, lamp.b, open );
  }
}
if ( !painted ) {
  slope = vec2( 0. ); nearMetal = 0.;
  if ( zone == ${INK} ) { int ink = int( vFleetUv.x * 63. + .5 ); nearCol = INK[ ink ].rgb; nearRough = INK[ ink ].a; nearMetal = INK_MORE[ ink ].x; nearEmit = vec3( .10, .16, .15 ) * INK_MORE[ ink ].y * uFleetNight.x; if ( ink < 7 ) nearEmit += nearCol * vec3( 1., .84, .62 ) * uNearCrew.w * ( 1.3 * uFleetNight.x + .16 * dot( flyF.amb[ 4 ].rgb, vec3( .333 ) ) ); }
  else if ( zone == ${ZONE.METAL} ) { nearCol = vec3( .60, .61, .63 ); nearRough = .17; nearMetal = .95; }
  else if ( zone == ${ZONE.GEAR} ) { nearCol = vec3( .55, .56, .57 ); nearRough = .42; nearMetal = .2; }
  else if ( zone == ${ZONE.TIRE} ) { nearCol = vec3( .026 ); nearRough = .88; }
  else if ( zone == ${ZONE.HUB} ) { nearCol = vec3( .42, .43, .44 ); nearRough = .36; nearMetal = .7; }
  else if ( zone == ${ZONE.ACCENT} ) { // a spinner: dark, with the white mark that shows whether it turns
    float turn = atan( vFleetNormal.y, vFleetNormal.x ) * .159155 + vFleetUv.x * .55; nearCol = mix( vec3( .035 ), vec3( .55 ), smoothstep( .06, .04, abs( fract( turn ) - .5 ) ) * step( .12, vFleetUv.x ) ); nearRough = .34; }
  else if ( zone >= ${ZONE.LENS_R} && zone <= ${ZONE.LENS_W} ) { vec3 lens = zone == ${ZONE.LENS_R} ? vec3( .75, .04, .03 ) : zone == ${ZONE.LENS_G} ? vec3( .04, .6, .18 ) : vec3( .9 ); nearCol = lens * .5; nearRough = .08; nearEmit = lens * uFleetNight.z; }
  else { nearCol = vec3( .024, .026, .03 ); nearRough = .6; }
}
if ( zone == ${ZONE.FIN} ) nearEmit += nearCol * vec3( 1., .94, .86 ) * uFleetNight.y * .9 * mix( 1., .25, clamp( ( P.y - uFleetBody.y ) * .17, 0., 1. ) ) * smoothstep( .05, .25, abs( N.x ) ); // the lamps in the stabiliser
diffuseColor.rgb = nearCol;
#ifdef USE_INSTANCING_COLOR
  diffuseColor.rgb *= vColor.rgb; nearEmit *= vColor.rgb;
#endif
`;
// Slopes lie along the ship and round it; on a wing the sheet runs outward and aft, on a fin aft and up.
const NORMAL = /* glsl */ `
#include <normal_fragment_maps>
{
  bool wing = zone == ${ZONE.WING} || zone == ${ZONE.STAB};
  vec2 lie = wing ? vec2( slope.y, -sign( P.x ) * sign( N.y ) * slope.x ) : zone == ${ZONE.FIN} ? vec2( slope.x, sign( N.x ) * slope.y ) : slope;
  vec3 round_ = nearAcross( vNearAft, normal ), aft = cross( normal, round_ );
  normal = normalize( normal - lie.x * aft - lie.y * round_ );
}
`;

/** vertex: FLEET_VERTEX of fleet-material.js. body: half length, half height, stations of the plugs. */
export function nearMaterial(parts, body, shared, vertex) {
  const m = new MeshStandardMaterial({ roughness: 0.3, metalness: 0 });
  m.name = 'near-aircraft'; m.defines = { ...m.defines, ...STAR_DEFINES };
  applyBendAirAnchor(m, GLOBE.trafficBend);
  const uniforms = {
    uFleetPartA: { value: parts.A }, uFleetPartB: { value: parts.B }, uFleetPartC: { value: parts.C }, uFleetBody: { value: new Vector4(...body) },
    uCoat: { value: null }, uSkin: { value: null }, uNearEye: { value: new Vector3(0, 0, -1) }, uNearIn: { value: new Vector4(0, 0.5, 0, 0) }, uNearCrew: { value: new Vector4() },
  };
  m.userData.fleet = uniforms; m.userData.fleetShared = shared;
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    Object.assign(shader.uniforms, uniforms, shared);
    const put = (source, pairs) => pairs.reduce((s, [mark, text]) => { if (s.split(mark).length !== 2) throw new Error(`near aircraft: ${mark} changed`); return s.replace(mark, text); }, source);
    shader.vertexShader = put(shader.vertexShader, [
      ['#include <common>', `#include <common>\n${vertex.decl}${SHADE_VERT_DECL}${STAR_DECL}flat varying vec3 vNearAft;\nuniform vec4 uNearCrew;\nuniform vec4 uNearIn;\n`],
      ['#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${vertex.part(CREW_PART)}`],
      ['#include <begin_vertex>', `#include <begin_vertex>\n${vertex.place}${SHADE_VERT_POS}${STAR_VERT}${VERT}`],
      ['#include <logdepthbuf_vertex>', `#include <logdepthbuf_vertex>
#ifdef USE_REVERSED_DEPTH_BUFFER
if ( uNearIn.x < 1. ) gl_Position.z *= 1.0006; // while it comes in it lies just over the one it replaces
#endif`],
    ]);
    shader.fragmentShader = put(shader.fragmentShader, [
      ['#include <common>', `#include <common>\n${HEAD}`],
      ['#include <color_fragment>', SURFACE],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = nearRough;'],
      ['#include <metalnessmap_fragment>', 'float metalnessFactor = nearMetal;'],
      ['#include <normal_fragment_maps>', NORMAL],
      ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += nearEmit;'],
      ['#include <aomap_fragment>', `#include <aomap_fragment>\n${SHADE_FRAG}`],
    ]);
  };
  m.customProgramCacheKey = () => `near-aircraft-1|${key}`;
  return m;
}
