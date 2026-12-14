// All distances are in the room's metres. No screen-space noise or
// additional light, texture or reflection passes.

// Woven wool. Curves follow the bank of the gliders overhead. Keep the
// nap from the fabric atlas, and filter the pinstripes across a whole pixel.
export const GALLERY_WEAVE = /* glsl */ `
      bool high = rp.y > LG_UPPER_FLOOR - .01;
      vec2 centre = high ? (rp.x < -4.0 ? vec2(-6.55,9.35) : vec2(0.,10.95))
                         : (rp.x < 0.0 ? vec2(-5.4,6.5) : vec2(4.4,6.6));
      vec2 radius = high ? (rp.x < -4.0 ? vec2(1.75,1.) : vec2(3.95,2.125))
                         : (rp.x < 0.0 ? vec2(1.7,1.3) : vec2(2.6,1.45));
      vec2 q = rp.xz - centre;
      vec2 uv = q / radius;
      float px = max(.001, length(fwidth(q)));
      float hem = min(radius.x - abs(q.x), radius.y - abs(q.y));
      float arc = length((uv - vec2(-.58,1.25)) * vec2(1.12,1.)) * radius.y;
      float d = arc - radius.y * 1.34;
      vec3 dye = mix(vec3(.032,.132,.147), vec3(.09,.295,.286), smoothstep(-px,px,d));
      dye = mix(dye, vec3(.65,.235,.08), 1. - smoothstep(.12, .12 + px, abs(d-.19)));
      float ring = abs(abs(d + .15) - .125);
      float thread = min(ring, min(abs(hem-.071),abs(hem-.123)));
      float gold = (1. - smoothstep(.008, .008 + px, thread)) * min(1., .022/px);
      float medallion = length(q - radius * vec2(.41,-.31));
      dye = mix(dye, vec3(.815,.475,.16), 1. - smoothstep(.24*radius.y, .24*radius.y+px, medallion));
      dye *= mix(.42,1.,smoothstep(.135,.135+px,hem));
      dye = mix(dye, vec3(.91,.72,.39), gold);
      diffuseColor.rgb = dye * (.82 + .34 * lgHeight);
`;

// A brass course rose set flush into the stone, concentric inlays under
// the sculptural lamps, and a finer aggregate at the window seats.
export const GALLERY_STONE = /* glsl */ `
      vec2 pos = rp.xz - vec2(-.8, 6.35);
      float radius = length(pos);
      float delta = min(abs(radius - 1.43),abs(radius - 1.5));
      vec2 octant = abs(pos);
      float spoke = min(min(octant.x,octant.y),abs(octant.x - octant.y)*.7071);
      float ink = min(delta,spoke + max(0.,radius - 1.62) + max(0.,1.19 - radius));
      ink = min(ink, abs(radius-.32));
      float brass = (1.-smoothstep(.008,.008+px,ink)) * min(1.,.023/max(.001,px));
      diffuseColor.rgb *= vec3(.83,.89,.94) * (1. - .06 * smoothstep(1.48,1.53,radius));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.43,.228,.075), brass);
      lgRough = mix(lgRough, .73, brass);
`;

// A stone marquetry frieze on the east face of the stair. The landforms
// and fine brass paths are drawn in metres, fixed to the stair stringer.
export const GALLERY_MURAL = /* glsl */ `
    } else if (lgFlag == SURF_LONG && abs(rp.x - LG_STAIR_X1 - .05) < .003 &&
               rp.z >= LG_STAIR_Z0 && rp.z <= LG_STAIR_Z1 && rp.y < LG_UPPER_FLOOR) {
      vec2 p = vec2(LG_STAIR_Z1 - rp.z,rp.y);
      float aa = clamp(length(fwidth(p))*.63,.0007,.08);
      vec3 stone = mix(vec3(.99,.51,.21),vec3(.55,.245,.115),smoothstep(1.,3.7,p.y));
      float sun = length(p-vec2(1.72,2.16));
      stone = mix(stone,vec3(1.,.837,.414),1.-smoothstep(.83-aa,.83+aa,sun));
      float ridge = .78+max(max(1.2-abs(p.x-.16)*.63,1.48-abs(p.x-2.76)*.79),.53-abs(p.x-4.95)*.46);
      stone = mix(stone,vec3(.15,.39,.428),1.-smoothstep(ridge-aa,ridge+aa,p.y));
      float hill = .44+max(.83-abs(p.x-1.35)*.49,1.28-abs(p.x-4.08)*.58);
      stone = mix(stone,vec3(.042,.212,.231),1.-smoothstep(hill-aa,hill+aa,p.y));
      float nearHill = .29+max(.87-abs(p.x-.22)*.48,.55-abs(p.x-3.)*.35);
      stone = mix(stone,vec3(.028,.095,.122),1.-smoothstep(nearHill-aa,nearHill+aa,p.y));
      float course = length(p-vec2(5.48,6.2));
      float accent = min(abs(abs(course-5.6)-.066),abs(sun-.925));
      float seams = abs(fract(p.x/.56+.5)-.5)*.56;
      float edge = min(p.y-.14,LG_UPPER_FLOOR*(1.-p.x/(LG_STAIR_Z1-LG_STAIR_Z0))+.08-p.y);
      stone = mix(vec3(.034,.079,.081),stone,smoothstep(-aa,aa,edge));
      stone *= 1.-.4*(1.-smoothstep(0.,aa+.003,seams))*min(1.,.008/aa);
      float fillet = min(accent,abs(edge-.035));
      stone = mix(stone,vec3(.984,.724,.324),(1.-smoothstep(.012,.012+aa,fillet))*min(1.,.029/aa));
      diffuseColor.rgb = stone * (.81+.38*lgHeight);
      lgRough = .94;
`;

// Local irradiance from the reading lamp and reflected pools along each
// installation. The existing aperture, occlusion and night dimmer still apply.
export const GALLERY_LIGHT = /* glsl */ `
    #ifdef USE_SHEEN
      if (lgFlag == SURF_RUG) {
        sheenSpecularDirect *= .15;
        sheenSpecularIndirect *= .15;
      }
    #endif
    float topRoom = step(LG_UPPER_FLOOR - .001, lgP.y);
    float warmGain = uLoungeLight.w * uLoungeGlow[GLOW_TABLE];
    vec3 shadeL = vec3(.310, .824, -.941) - lgP;
    float d2 = dot(shadeL, shadeL);
    if (d2 < .52 && lgP.y > .664) {
      float wrap = saturate((dot(lgN,shadeL) + .032) * inversesqrt(d2 + .005));
      float light = wrap * (1. - smoothstep(.09,.52,d2)) / (d2 + .019);
      vec3 lit = vec3(1.,.679,.34) * (.014 + warmGain*.105) * light;
      lgB += lit;
      // Broad, warm reflected glint on the coffee glaze and lens rims.
      vec3 h = shadeL + lgV * sqrt(d2 + .0001);
      float spec = pow(saturate(dot(lgN,h) * inversesqrt(dot(h,h) + .001)), 14.);
      reflectedLight.directSpecular += lit * (.045 * spec * (1. - material.roughness));
    }
    float deck = mix(4.38, LG_UPPER_ROOF, topRoom);
    float lane = mix(7.4, 11., topRoom);
    float ceiling = max(0., deck-lgP.y);
    float bright = mix(uLoungeGlow[3],uLoungeGlow[2],topRoom) * uLoungeLight.w;
    vec2 offset = vec2(mix(max(abs(lgP.x+2.65)-3.6,0.),lgP.x-3.45*clamp(floor(lgP.x/3.45+.5),-2.,2.), topRoom), lgP.z-lane);
    float under = (1.-smoothstep(.18,1.25,ceiling)) / (1. + dot(offset,offset)*1.75);
    float pool = 1. / (1.+dot(offset,offset)*.38);
    float wall = (1.-smoothstep(0.,1.8,abs(lgP.z-14.2))) * smoothstep(4.,5.5,abs(lgP.x)) * (1.-topRoom);
    lgB += vec3(1.,.62,.32) * bright * (1.3*under + .34*pool + .88*wall);
    // Cool window fill and a warmer secondary bounce from the timber give
    // vertical surfaces definition without changing exposure on the runway.
    float pane = max(1.-smoothstep(0.,5.,lgP.z-mix(-1.2,8.,topRoom)),smoothstep(10.,14.,lgP.z));
    lgB += vec3(.48,.71,1.) * pane * (.09 + .26*uLoungeLight.z) * (.76 - .21*lgN.y);
    lgB += vec3(1.,.72,.48) * (.22 + .10*warmGain) * (.9-.38*lgN.y);
    float stairWash = (1.-smoothstep(.06,1.85,abs(lgP.x-LG_STAIR_X1))) * (1.-topRoom);
    lgB += vec3(1.,.81,.58) * stairWash * (.6+.55*bright) * max(0.,lgN.x);
`;
