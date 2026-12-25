/**
 * What FINISH_AIRCRAFT adds to the paint of the traffic (../../fleet-material.js, FRAG_SURFACE): joints and panels of
 * different age, window frames, slats of bare metal and a dark coat over the tanks, hinge lines, streaks along the
 * flow, and the shade a hull throws on itself (aFleetShade, 0 where a model has none).
 */
/** In the air propeller and rotor blades (zones PROP and ACCENT of a turning part) give way to the discs of traffic-discs.js. */
export const BLADES_AWAY = ' if ( aFleetPart.x > 12.5 && aFleetPart.x < 14.5 && aFleetA.w > 0.5 ) fleetHide = 1.0;';
export const SHADE_VERT_DECL = 'attribute float aFleetShade;\nvarying float vFleetShade;\n';
export const SHADE_VERT_POS = '\nvFleetShade = aFleetShade;\n';
export const SHADE_FRAG = /* glsl */ `
reflectedLight.indirectDiffuse = mix( vec3( dot( reflectedLight.indirectDiffuse, vec3( .2126, .7152, .0722 ) ) ), reflectedLight.indirectDiffuse, .58 ) * ( 1. - vFleetShade ); // as on the player's aircraft (hero-material.js)
reflectedLight.indirectSpecular *= 1. - .9 * vFleetShade;
#ifdef USE_CLEARCOAT
  clearcoatSpecularIndirect *= 1. - .9 * vFleetShade;
#endif
`;
export const FINISH_FRAG_DECL = /* glsl */ `
varying float vFleetShade;
// A line w metres wide at distance d, seen with p metres a pixel: thinner than a pixel it fades, it never sparkles.
float fleetJoint( float d, float w, float p ) { return clamp( ( w * .5 + p * .5 - d ) / p, 0., min( 1., w / p ) ); }
float fleetEvery( float x, float step_ ) { return ( .5 - abs( fract( x / step_ ) - .5 ) ) * step_; }
// White paint keeps its shading only up to about .6, and nothing painted is blacker than .055.
vec3 fleetPaint( vec3 c ) { float l = dot( c, vec3( .2126, .7152, .0722 ) ); return c * ( 1. - .36 * smoothstep( .42, .92, l ) ) * ( l < .055 ? .055 / max( l, .006 ) : 1. ); }
`;

/** Airlines that do not exist: how the colours of a palette row are laid over hull, fin and engines. Real operators keep their own marks. */
const SCHEME = /* glsl */ `
    if ( !FLEET_OPERATOR && uFleetWin2.z > .5 ) {
      int scheme = int( fract( vFleetInst.y * .1373 + float( row ) * .211 ) * 9. );
      float whole = 2. * uFleetBody.x + vFleetInst.z + vFleetInst.w, t = s / whole, y = P.y / hh;
      float paint = 0., ribbon = 0.;
      if ( scheme < 3 ) { // the fin's colour runs on round the tail, a ribbon in front of it
        float d = s - whole * .80 - ( hh - P.y ) * ( scheme == 1 ? -.55 : .9 );
        paint = fleetIn( -d );
        ribbon = fleetIn( abs( d + .75 ) - .26 );
      } else if ( scheme < 5 ) { // a coloured belly that climbs into the tail
        float line = -.42 + 1.55 * pow( smoothstep( .50, 1.02, t ), 1.4 ) + ( scheme == 4 ? .35 * smoothstep( .16, .0, t ) : 0. );
        paint = fleetIn( ( y - line ) * hh );
        ribbon = fleetIn( abs( ( y - line ) * hh - .20 ) - .065 );
      } else if ( scheme == 5 ) { // a band along the windows, wider towards the tail
        float w = .30 + .55 * smoothstep( .45, .95, t );
        paint = fleetIn( abs( P.y - uFleetWin.w - .25 * smoothstep( .5, 1., t ) ) - w ) * step( uFleetCockpit2.w * .62, s );
        ribbon = fleetIn( abs( P.y - uFleetWin.w + w + .16 ) - .05 ) * step( uFleetCockpit2.w * .62, s );
      } else if ( scheme == 6 ) { // two slanting ribbons behind the wing
        float d = s - whole * .66 - ( hh - P.y ) * .8;
        paint = fleetIn( abs( d ) - .85 );
        ribbon = fleetIn( abs( d + 1.75 ) - .35 );
      }
      fleetCol = mix( mix( fleetCol, cFin, paint ), cAccent, ribbon );
    } else if ( uFleetWin2.z < .5 && hh < 1.4 ) { // light aircraft: a sweep along the side, a fine line below it
      float style = fract( vFleetInst.y * .1373 ), y = P.y / hh;
      float low = mix( -.46, -.20, step( .5, style ) ) + .95 * smoothstep( .32, 1., s / ( 2. * uFleetBody.x ) );
      fleetCol = mix( fleetCol, cFin, fleetIn( max( low - y, y - low - mix( .30, .66, fract( style * 7. ) ) ) * hh ) );
      fleetCol = mix( fleetCol, cAccent, fleetIn( abs( ( y - low ) * hh + .075 ) - .024 ) );
    }
    `;
const EMBLEM = /* glsl */ `
    if ( !FLEET_OPERATOR && uFleetWin2.z > .5 ) {
      vec2 m = vec2( ( vFleetUv.x - .41 ) * 4.4 * sign( P.x ), ( vFleetUv.y - .56 ) * 6. );
      int mark = int( fract( vFleetInst.y * .0731 + float( row ) * .377 ) * 6. );
      float r = length( m ), sign_ = 0.;
      if ( mark == 0 ) sign_ = fleetIn( abs( r - .86 ) - .11 );
      else if ( mark == 1 ) sign_ = fleetIn( r - .84 ) * ( 1. - fleetIn( length( m - vec2( .36, .16 ) ) - .74 ) );
      else if ( mark == 2 ) sign_ = fleetIn( max( abs( m.x ) + m.y * .52 - .60, -m.y - .78 + abs( m.x ) * .75 ) );
      else if ( mark == 3 ) sign_ = fleetIn( abs( fleetEvery( m.y + m.x * .55, .62 ) ) - .14 ) * fleetIn( max( abs( m.x ), abs( m.y ) ) - 1.1 );
      else if ( mark == 4 ) sign_ = fleetIn( abs( m.x - m.y * .7 ) - .42 );
      vec3 ink = dot( cFin, vec3( .33 ) ) > .30 ? cAccent : mix( cBody, cAccent, step( .5, fract( vFleetInst.y * .317 ) ) );
      fleetCol = mix( fleetCol, ink, sign_ );
    }
    `;
const HULL = /* glsl */ `
    {
      float ps = max( fwidth( s ), 1e-4 ), py = max( fwidth( P.y ), 1e-4 ), bay = s / 2.7 + .31, h = P.y / hh, along = s / ( 2. * uFleetBody.x );
      // A white airliner is not white all round: grey paint below, where the hoses, the loaders and the wheels' spray leave their marks.
      float liner = step( 1.4, hh ), under = liner * smoothstep( -.10, -.95, h );
      fleetCol = mix( fleetCol, fleetCol * vec3( .60, .63, .67 ), liner * smoothstep( .28, .45, dot( fleetCol, vec3( .2126, .7152, .0722 ) ) ) * fleetIn( P.y + .57 * hh ) );
      float hold = 1e3; // two cargo doors on the right side
      for ( int i = 0; i < 2; i++ ) hold = min( hold, abs( fleetBox( vec2( s - 2. * uFleetBody.x * ( i == 0 ? .27 : .70 ), P.y + .40 * hh ), vec2( .64, .46 ), .09 ) ) );
      float rows = min( min( abs( h - .56 ), abs( h + .30 ) ), min( abs( h - .86 ), abs( h + .74 ) ) ) * hh;
      float joint = max( fleetJoint( fleetEvery( s + .84, 2.7 ), .018, ps ), fleetJoint( rows, .014, py ) * smoothstep( .15, .4, abs( N.x ) ) );
      joint = max( joint, 1.2 * liner * step( .2, N.x ) * fleetJoint( hold, .022, max( ps, py ) ) );
      vec2 plate = vec2( floor( bay ), floor( h * 2.1 + 9. ) + ( P.x > 0. ? 40. : 0. ) );
      float age = fleetHash( plate + vFleetInst.y * .13 ) - .5;
      fleetCol *= vec3( 1. ) + age * vec3( .050, .046, .034 );
      fleetRough += age * .07;
      // Streaks run aft from the joints, most of them low and far back.
      float streak = fleetNoise( vec2( s * .30, P.y * 11. + P.x * 3. ) ) * .65 + fleetNoise( vec2( s * .9, P.y * 31. ) ) * .35;
      float back = exp( -fract( bay ) * 3.2 );
      float dirt = smoothstep( .48, .80, streak ) * ( .10 + .30 * back + .45 * smoothstep( .1, -.9, h ) * smoothstep( .15, .8, along ) );
      dirt += under * ( .10 + .60 * smoothstep( .40, .54, along ) * smoothstep( .92, .66, along ) * smoothstep( .30, .75, streak ) );
      fleetCol = mix( fleetCol, vec3( .085, .075, .062 ), min( dirt * .42, .6 ) );
      fleetRough += dirt * .2;
      fleetCol *= 1. - .55 * joint;
    }
    `;
const WING = /* glsl */ `
    {
      float u = vFleetUv.x, pu = max( fwidth( u ), 1e-5 ), px = max( fwidth( P.x ), 1e-4 ), top = step( 0., N.y );
      float box = fleetIn( abs( u - .385 ) - .215 ) * ( zone == ZONE_WING ? 1. : .5 );
      fleetCol = mix( fleetCol, fleetCol * mix( .80, .46, top ), box );
      fleetRough = mix( fleetRough, .58, box );
      float hinge = max( max( fleetJoint( abs( u - .135 ), .0035, pu ), fleetJoint( abs( u - .73 ), .0055, pu ) ), fleetJoint( abs( u - .60 ), .003, pu ) * top );
      float rib = fleetJoint( fleetEvery( P.x, 2.3 ), .016, px ) * step( .13, u );
      float age = fleetHash( vec2( floor( P.x / 2.3 ), floor( u * 5. ) + 13. * top ) + vFleetInst.y * .07 ) - .5;
      fleetCol *= 1. + age * .07;
      float streak = fleetNoise( vec2( P.x * 5.5, u * 2.4 ) );
      fleetCol = mix( fleetCol, vec3( .07, .062, .052 ), smoothstep( .5, .85, streak ) * smoothstep( .4, 1., u ) * .30 );
      float metal = fleetIn( u - ( zone == ZONE_WING ? .085 : .05 ) );
      fleetCol = mix( fleetCol, vec3( .58, .59, .61 ), metal );
      fleetMetal = mix( fleetMetal, .9, metal );
      fleetRough = mix( fleetRough, .26, metal );
      fleetCol *= 1. - .62 * max( hinge, rib * .6 );
    }
`;
const FIN = /* glsl */ `
    {
      float u = vFleetUv.x, pu = max( fwidth( u ), 1e-5 ), py = max( fwidth( P.y ), 1e-4 );
      float lines = max( fleetJoint( abs( u - .69 ), .006, pu ), .6 * fleetJoint( fleetEvery( P.y + .4, 1.9 ), .016, py ) );
      fleetCol *= 1. + ( fleetHash( vec2( floor( ( P.y + .4 ) / 1.9 ), floor( u * 3. ) ) + vFleetInst.y * .11 ) - .5 ) * .05;
      float metal = fleetIn( u - .045 );
      fleetCol = mix( fleetCol, vec3( .58, .59, .61 ), metal );
      fleetMetal = mix( fleetMetal, .9, metal );
      fleetCol *= 1. - .5 * lines;
    }
    `;
const NACELLE = /* glsl */ `
    {
      float u = vFleetUv.x, pu = max( fwidth( u ), 1e-5 );
      float lines = max( fleetJoint( abs( u - .16 ), .006, pu ), fleetJoint( abs( u - .52 ), .008, pu ) );
      fleetCol = mix( fleetCol, vec3( .58, .59, .61 ), fleetIn( u - .10 ) );
      fleetMetal = mix( fleetMetal, .9, fleetIn( u - .10 ) );
      fleetCol *= 1. - .5 * lines;
      fleetCol = mix( fleetCol, vec3( .10, .088, .075 ), smoothstep( .84, 1., u ) * .55 );
    }
`;

function put(src, marks) {
  let s = src;
  for (const [mark, text, where] of marks) {
    if (s.split(mark).length !== 2) throw new Error(`traffic surface: "${mark}" changed`);
    s = s.replace(mark, where === 'after' ? mark + text : where === 'before' ? text + mark : text);
  }
  return s;
}

/** The old surface with the marks of the finish line in it. */
export function finishSurface(source, wingZone) {
  let s = put(source, [
    ['  vec4 flags = texelFetch(', '  cBody = fleetPaint( cBody ); cBelly = fleetPaint( cBelly ); cFin = fleetPaint( cFin ); cNac = fleetPaint( cNac ); cWing = fleetPaint( cWing ); cAccent = fleetPaint( cAccent ); cRadome = fleetPaint( cRadome );\n', 'before'],
    ['float side = smoothstep( 0.3, 0.55, abs( N.x ) );', SCHEME + HULL, 'before'],
    ['float win = 0.0, frame = 0.0;', ' float rim = 0.0;', 'after'],
    ['win = max( win, fleetIn( fleetBox( wp, half_, rad ) ) * inRow );', ' rim = max( rim, fleetIn( fleetBox( wp, half_ + .04, rad + .04 ) ) * inRow );', 'after'],
    ['      frame *= side;', ' fleetCol = mix( fleetCol, fleetCol * .52, rim * side * ( 1. - win ) );', 'after'],
    ['fleetCol *= 1.0 - 0.06 * grime * smoothstep( 0.55, 1.0, vFleetUv.x );', WING.replaceAll('ZONE_WING', String(wingZone)), 'after'],
    ['// Logo flood lamps', EMBLEM + FIN, 'before'],
    ['fleetCol *= 1.0 - 0.35 * smoothstep( 0.8, 1.0, vFleetUv.x ) * grime;', NACELLE],
  ]);
  return s;
}
