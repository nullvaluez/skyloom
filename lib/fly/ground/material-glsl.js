/**
 * ONE WORLD GROUND: the ground material's shader text (pure: three's ShaderChunk
 * only, so the node gate scripts/verify-ow-ground-shader.mjs runs the exact
 * edits on three's real program text). See material.js for the contract.
 *
 * Stages, all before three's lighting chunks:
 *   map stage     (three's map chunk; the LOD crossfade mixes the parent photo
 *                  into the sample here): the photo x the regional colour ratio
 *                  (the shared z11 reference atlas, lib/fly/r25-color-ref.js);
 *                  the photo's local mean for steep faces.
 *   mask          the tile mask (R water, G kind + shore distance, B class + seed).
 *   water         depth extinction of the photo, low roughness, a small wave normal.
 *   detail        (after three's normal chunks) class-chosen scanned detail as a
 *                  colour ratio (mean 1, so the photo mean survives), hex-tiled,
 *                  in two bands (near scans, mid aerial scans); on steep faces the
 *                  stretched photo fades to its local mean and rock is projected
 *                  on the two vertical planes (no stretch); the detail normal
 *                  perturbs the continuous DEM normal in a world-aligned frame.
 * Nothing here lights, hazes, fogs, exposes or grades.
 */
import { ShaderChunk } from 'three';
import { GROUND } from './config.js';
import { waveTrains } from './frame.js';

/** Class -> layers (index = GROUND_CLASS value; -1 = none). Layers are the detail
 * pack's (public/materials/ow-ground-detail-v1/manifest.json). */
export const CLASS_LAYERS = Object.freeze({
  //        photo wood scrub grass farm wet bare rock paved pitch developed snow
  near: [-1, 5, 0, 0, 1, 1, 3, 2, 4, 0, 4, 6],
  mid: [7, 7, 8, 7, 8, 7, 8, 9, 10, 7, 10, 8],
  strength: [0.6, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.35, 0.6],
});
// The water's wave trains (frame.js waveTrains): wave vectors on the anchor lattice,
// per-octave wavelength and slope amplitude.
const WAVES = waveTrains();
const WAVE_N = WAVES.length;
const glslVec2s = (a) => `vec2[${a.length}]( ${a.map(([x, y]) => `vec2( ${x.toFixed(9)}, ${y.toFixed(9)} )`).join(', ')} )`;
const waveGlsl = () => `const int gWN = ${WAVE_N};
const vec2 gWK[${WAVE_N}] = ${glslVec2s(WAVES.map((w) => w.k))};
const float gWL[${WAVE_N}] = ${glslFloats(WAVES.map((w) => w.lambda))};
const float gWA[${WAVE_N}] = float[${WAVE_N}]( ${WAVES.map((w) => w.slope.toFixed(5)).join(', ')} );
`;
const ROCK_NEAR = 2;
const ROCK_MID = 9;
export const DETAIL_LAYERS = 11;

const glslInts = (a) => `int[${a.length}]( ${a.join(', ')} )`;
const glslFloats = (a) => `float[${a.length}]( ${a.map((v) => v.toFixed(3)).join(', ')} )`;

const VERT_HEAD = /* glsl */ `
varying vec2 vGroundUv;
varying float vGroundH;
`;

function fragDecls({ lod, scenery, refN }) {
  return /* glsl */ `
varying vec2 vGroundUv;
varying float vGroundH;
uniform sampler2D uGroundMask;
uniform float uGroundMaskOn;
uniform sampler2D uGroundNmap;  // the tile's shading normal map (east, north; companded)
uniform float uGroundNmapOn;
uniform vec4 uGroundTile;    // x tile width (true m), y true metres per world unit, z mean-colour footprint (m)
uniform vec4 uGroundOrigin;  // xy tile south-west corner minus its 64 m hex anchor (true m), zw that anchor in 64 m hex lattice units
uniform vec4 uGroundRefXf;   // (2^(refZoom - z), x * s, y * s, z - refZoom)
uniform sampler2D uGroundRef;
uniform vec4 uGroundRefWin;
uniform float uGroundRefGain;
uniform vec2 uGroundRefLimits;
uniform vec4 uGroundWater;   // x calm water roughness, y wave shore ramp (m), z depth per metre of shore distance, w max depth
uniform vec3 uGroundSigma;   // water extinction per metre (linear rgb, turbidity included)
uniform vec3 uGroundDeepSea; // deep-water albedo (linear): sea
uniform vec3 uGroundDeepLake; // and lakes and rivers
uniform vec4 uGroundWave;    // x wave clock (s), y lake amplitude, z river amplitude
uniform vec2 uGroundWaveFade; // pixels per wavelength over which an octave fades in
uniform vec2 uGroundWaveO;   // the tile corner's metres past its wave lattice point (frame.js)
uniform float uGroundShoreStep;
uniform sampler2DArray uGroundAlb;
uniform sampler2DArray uGroundNrm;
uniform float uGroundDetailOn;
uniform vec4 uGroundLayer[${DETAIL_LAYERS}];     // x 1 / size (m), y contrast, z chroma, w 64 / size
uniform vec3 uGroundLayerMean[${DETAIL_LAYERS}]; // 1 / the stored ratio's mean
uniform vec4 uGroundBands;   // near full, near end, mid full, mid end (true m)
uniform vec4 uGroundSteep;   // slope (1 - n.y) ramps past the class threshold: xy grey / flatten, zw projected rock
uniform vec4 uGroundSteepK;  // x grey amount, y streak flatten amount, z rock far end (true m)
uniform vec4 uGroundCanopy;  // canopy surface: xy fade in, zw fade out (true m)
uniform vec2 uGroundCanopyK; // x relief metres per unit of luminance, y slope limit
${scenery ? `#define OW_GROUND_SCENERY\nuniform float uGroundRefBorn[${refN}];\nuniform float uGroundRefTime;\n` : ''}${lod ? 'uniform float uLodFadeMix;\nuniform vec4 uLodFadeUV;\nuniform sampler2D uLodFadeMap;\n' : ''}`;
}

// Functions: after three's declarations (they read map and vMapUv).
function fragFuncs({ lod, refZoom, refSlotPx }) {
  return /* glsl */ `
${waveGlsl()}uvec2 gPcg2( uvec2 v ) {
	v = v * 1664525u + 1013904223u;
	v.x += v.y * 1664525u; v.y += v.x * 1664525u;
	v = v ^ ( v >> 16u );
	v.x += v.y * 1664525u; v.y += v.x * 1664525u;
	v = v ^ ( v >> 16u );
	return v;
}
vec2 gHash2( ivec2 p ) { return vec2( gPcg2( uvec2( p + ivec2( 0x40000000 ) ) ) ) * ( 1.0 / 4294967296.0 ); }

// The regional colour ratio: the shared z11 reference over this tile's photo at
// the matching mip (the legacy R25 rule, read from the same atlas and uniforms).
vec3 gRefRatio( vec3 pigment${lod ? ', float parentMix' : ''} ) {
	if ( uGroundRefGain <= 0.0 || uGroundRefXf.x <= 0.0 ) return vec3( 1.0 );
	vec2 t = vec2( vGroundUv.x, 1.0 - vGroundUv.y ) * uGroundRefXf.x + uGroundRefXf.yz;
	vec2 w = t - uGroundRefWin.xy;
#ifdef OW_GROUND_SCENERY
	w.x = mod( w.x, ${(2 ** refZoom).toFixed(1)} );
#endif
	float edge = smoothstep( 0.0, uGroundRefWin.w, min( w.x, w.y ) ) * smoothstep( 0.0, uGroundRefWin.w, uGroundRefWin.z - max( w.x, w.y ) );
	if ( edge <= 0.0 ) return vec3( 1.0 );
	vec4 ref = textureLod( uGroundRef, fract( t / uGroundRefWin.z ), 0.0 );
	float texW = float( textureSize( map, 0 ).x );
	float lodK = clamp( log2( texW / ${refSlotPx.toFixed(1)} ) + uGroundRefXf.w, 0.0, log2( texW ) );
	vec3 lo = textureLod( map, vMapUv, lodK ).rgb;
${lod ? `	if ( parentMix > 0.0 ) {
		float scale = uLodFadeUV.x * float( textureSize( uLodFadeMap, 0 ).x ) / texW;
		vec3 parentLo = textureLod( uLodFadeMap, vMapUv * uLodFadeUV.xy + uLodFadeUV.zw, lodK + log2( max( 0.0001, scale ) ) ).rgb;
		lo = mix( lo, parentLo, parentMix );
	}
` : ''}#ifdef OW_GROUND_SCENERY
	ivec2 slot = ivec2( mod( floor( t ), uGroundRefWin.z ) );
	edge *= smoothstep( 0.0, 1.2, uGroundRefTime - uGroundRefBorn[ slot.y * int( uGroundRefWin.z ) + slot.x ] );
	ref.rgb /= max( ref.a, 0.0001 );
#endif
	vec3 k = clamp( ( ref.rgb + 0.004 ) / ( lo + 0.004 ), vec3( uGroundRefLimits.x ), vec3( uGroundRefLimits.y ) );
	k = mix( vec3( 1.0 ), k, clamp( ref.a * edge * uGroundRefGain, 0.0, 1.0 ) );
#ifdef OW_GROUND_SCENERY
	// A broad reference texel can hold a white roof in a lawn: neutral pixels take the exposure only.
	float peak = max( max( pigment.r, pigment.g ), pigment.b );
	float chroma = ( peak - min( min( pigment.r, pigment.g ), pigment.b ) ) / max( 0.001, peak );
	const vec3 lumW = vec3( 0.2126, 0.7152, 0.0722 );
	float eg = dot( pigment * k, lumW ) / max( 0.0001, dot( pigment, lumW ) );
	k = mix( vec3( eg ), k, smoothstep( 0.06, 0.36, chroma ) );
#endif
	return k;
}

// Hex tiling of one detail layer: the three lattice vertices around p (in layer
// cells), each sampling the scan relative to itself with a hashed rotation and
// offset. Lattice ids are physical (idOff), so tiles continue across tile edges.
void gHex( vec2 p, vec2 dpx, vec2 dpy, ivec2 idOff, int L, out vec3 rat, out vec3 nrm ) {
	vec2 sk = vec2( p.x - p.y * 0.57735027, p.y * 1.15470054 );
	ivec2 b = ivec2( floor( sk ) );
	vec2 f = fract( sk );
	float fz = 1.0 - f.x - f.y;
	ivec2 v0, v1, v2;
	vec3 w;
	if ( fz > 0.0 ) { w = vec3( fz, f.y, f.x ); v0 = b; v1 = b + ivec2( 0, 1 ); v2 = b + ivec2( 1, 0 ); }
	else { w = vec3( -fz, 1.0 - f.y, 1.0 - f.x ); v0 = b + ivec2( 1, 1 ); v1 = b + ivec2( 1, 0 ); v2 = b + ivec2( 0, 1 ); }
	w = w * w * w;
	w /= max( 1e-5, w.x + w.y + w.z );
	rat = vec3( 0.0 );
	nrm = vec3( 0.0 );
	float layer = float( L );
	for ( int i = 0; i < 3; i++ ) {
		ivec2 v = i == 0 ? v0 : ( i == 1 ? v1 : v2 );
		vec2 h = gHash2( v + idOff );
		float a = h.x * 6.2831853;
		float ca = cos( a ), sa = sin( a );
		mat2 R = mat2( ca, sa, -sa, ca );
		vec2 vp = vec2( float( v.x ) + 0.5 * float( v.y ), 0.8660254 * float( v.y ) );
		vec2 uv = R * ( p - vp ) + h;
		vec3 c = textureGrad( uGroundAlb, vec3( uv, layer ), R * dpx, R * dpy ).rgb;
		vec3 n = textureGrad( uGroundNrm, vec3( uv, layer ), R * dpx, R * dpy ).rgb;
		vec2 nxy = ( n.xy * 2.0 - 1.0 ) * R; // texture frame back to east / north
		float wi = i == 0 ? w.x : ( i == 1 ? w.y : w.z );
		rat += c * wi;
		nrm += vec3( nxy, n.z ) * wi;
	}
}

// A layer's colour ratio (mean 1), its chroma and contrast, scaled by weight w.
vec3 gRatio( vec3 rat, float cav, int L, float w ) {
	vec3 r = rat * uGroundLayerMean[ L ];
	float l = dot( r, vec3( 0.2126, 0.7152, 0.0722 ) );
	r = mix( vec3( l ), r, uGroundLayer[ L ].z );
	r *= 1.0 + ( cav - 0.5 ) * 0.25;
	return max( vec3( 0.0 ), 1.0 + ( r - 1.0 ) * ( uGroundLayer[ L ].y * w ) );
}
`;
}

// After three's map chunk: tile coordinates (their derivatives in uniform flow),
// the mask, and the water body.
const MASK_FRAGMENT = /* glsl */ `
	vec2 gP = vGroundUv * uGroundTile.x + uGroundOrigin.xy;
	vec2 gPdx = dFdx( gP ), gPdy = dFdy( gP );
	vec2 gHd = vec2( dFdx( vGroundH ), dFdy( vGroundH ) );
	vec4 gMaskL = texture2D( uGroundMask, vGroundUv );
	ivec2 gMaskSize = textureSize( uGroundMask, 0 );
	vec2 gJit = gHash2( ivec2( floor( gP * 2.0 ) ) ) - 0.5;
	vec4 gMaskN = texelFetch( uGroundMask, clamp( ivec2( floor( vGroundUv * vec2( gMaskSize ) + gJit * 0.9 ) ), ivec2( 0 ), gMaskSize - 1 ), 0 );
	float gWater = gMaskL.r * uGroundMaskOn;
	float gDist = length( vViewPosition ) * uGroundTile.y;
	float gG = floor( gMaskN.g * 255.0 + 0.5 );
	float gKind = floor( gG / 64.0 );
	float gShoreM = mod( gG, 64.0 ) * uGroundShoreStep;
	if ( gWater > 0.0 && gKind > 0.5 ) {
		// The water body: the bottom (the photo) through the water column, down and up,
		// over the body's own deep colour. The shallows and the shoreline are the photo's;
		// open water is the deep colour (never the photo's mosaic, glare or murk).
		float gDepth = min( gShoreM * uGroundWater.z, uGroundWater.w );
		vec3 gT = exp( -uGroundSigma * ( 2.0 * gDepth ) );
		vec3 gDeep = gKind > 1.5 ? uGroundDeepLake : uGroundDeepSea;
		diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * gT + gDeep * ( 1.0 - gT ), gWater );
	}
`;

const ROUGHNESS_FRAGMENT = /* glsl */ `
	float gRoughLand = roughnessFactor;
	roughnessFactor = mix( gRoughLand, uGroundWater.x, gWater );
`;

// After three's normal chunks (normal = the interpolated DEM normal, view space).
const DETAIL_FRAGMENT = (scenery) => /* glsl */ `
	vec3 gNw = normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
	vec3 gPert = vec3( 0.0 );
	if ( gWater > 0.0 && gKind > 0.5 ) {
		// The waves (GROUND.water.waves): octaves of two trains each. An octave fades out as
		// its wavelength nears the pixel footprint, and the slope variance it can no longer
		// show becomes roughness, so the sun path keeps its energy and widens with distance
		// instead of aliasing. Wave vectors sit on the anchor lattice: the waves continue
		// across tiles and levels. Lakes and rivers are calmer; the shallows calm down.
		float gAmpK = ( gKind > 2.5 ? uGroundWave.z : ( gKind > 1.5 ? uGroundWave.y : 1.0 ) ) * smoothstep( 0.0, uGroundWater.y, gShoreM );
		float gFoot = max( max( length( gPdx ), length( gPdy ) ), 1e-3 );
		vec2 gPw = vGroundUv * uGroundTile.x + uGroundWaveO;
		vec2 gWv = vec2( 0.0 );
		float gWaveVar = 0.0;
		for ( int i = 0; i < gWN; i++ ) {
			float gVis = smoothstep( uGroundWaveFade.x, uGroundWaveFade.y, gWL[ i ] / gFoot );
			float gA = gWA[ i ] * gAmpK;
			vec2 gK = gWK[ i ];
			float gPh = dot( gPw, gK ) - sqrt( 9.81 * length( gK ) ) * uGroundWave.x + float( i ) * 1.93;
			gWv += normalize( gK ) * ( gA * gVis * sin( gPh ) );
			gWaveVar += 0.5 * gA * gA * ( 1.0 - gVis );
		}
		gPert += vec3( gWv.x, 0.0, -gWv.y ) * gWater;
		float gR0 = uGroundWater.x * uGroundWater.x;
		roughnessFactor = mix( gRoughLand, sqrt( sqrt( gR0 * gR0 + gWaveVar ) ), gWater );
	}
	if ( uGroundDetailOn > 0.5 ) {
		float gD = gDist;
		int gCls = int( mod( floor( gMaskN.b * 255.0 + 0.5 ), 16.0 ) * uGroundMaskOn );
		gCls = min( gCls, 11 );
		const int gNearL[12] = ${glslInts(CLASS_LAYERS.near)};
		const int gMidL[12] = ${glslInts(CLASS_LAYERS.mid)};
		const float gStr[12] = ${glslFloats(CLASS_LAYERS.strength)};
		const float gThrC[12] = ${glslFloats(GROUND.material.steepThr)};
		float gDry = 1.0 - gWater;
		float gSlope = 1.0 - gNw.y;
		float gThr = gThrC[ gCls ];
		float gGrey = smoothstep( gThr + uGroundSteep.x, gThr + uGroundSteep.y, gSlope ) * gDry;
		float gSteep = smoothstep( gThr + uGroundSteep.z, gThr + uGroundSteep.w, gSlope ) * gDry;
		float gFlat = gDry - gSteep;
		if ( gGrey > 0.0 ) {
			// A top-down photo stretched down a steep face: keep its brightness, flatten its
			// streaks toward the local mean and take most of its colour (rim trees and baked
			// shadow become stains on the rock, not green paint down a wall).
			vec3 gC = gPhotoMean + ( diffuseColor.rgb - gPhotoMean ) * ( 1.0 - uGroundSteepK.y * gGrey );
			diffuseColor.rgb = mix( gC, vec3( dot( gC, vec3( 0.2126, 0.7152, 0.0722 ) ) ), uGroundSteepK.x * gGrey );
		}
		float gWn = 1.0 - smoothstep( uGroundBands.x, uGroundBands.y, gD );
		float gWm = 1.0 - smoothstep( uGroundBands.z, uGroundBands.w, gD );
		ivec2 gAnchor = ivec2( uGroundOrigin.zw );
		vec3 gRat = vec3( 1.0 );
		vec3 gR3, gN3;
		int gL = gMidL[ gCls ];
		if ( gWm * gFlat > 0.0 ) {
			vec4 gLa = uGroundLayer[ gL ];
			gHex( gP * gLa.x, gPdx * gLa.x, gPdy * gLa.x, gAnchor * int( gLa.w ), gL, gR3, gN3 );
			float gWt = gWm * gFlat * gStr[ gCls ];
			gRat *= gRatio( gR3, gN3.z, gL, gWt );
			gPert += vec3( gN3.x, 0.0, -gN3.y ) * gWt;
		}
		gL = gNearL[ gCls ];
		if ( gL >= 0 && gWn * gFlat > 0.0 ) {
			vec4 gLa = uGroundLayer[ gL ];
			gHex( gP * gLa.x, gPdx * gLa.x, gPdy * gLa.x, gAnchor * int( gLa.w ), gL, gR3, gN3 );
			float gWt = gWn * gFlat * gStr[ gCls ];
			gRat *= gRatio( gR3, gN3.z, gL, gWt );
			gPert += vec3( gN3.x, 0.0, -gN3.y ) * gWt;
		}
		if ( gSteep > 0.0 ) {
			// Steep faces: the rock detail comes from the two vertical-plane projections (no stretch).
			vec2 gPw = abs( gNw.xz ) + 1e-4;
			gPw /= gPw.x + gPw.y;
			float gWr = gSteep * ( 1.0 - smoothstep( uGroundSteepK.z * 0.6, uGroundSteepK.z, gD ) );
			for ( int gPl = 0; gPl < 2; gPl++ ) {
				float gWp = gPl == 0 ? gPw.y : gPw.x;  // plane 0 (east, up) faces north / south; plane 1 (north, up) faces east / west
				if ( gWp < 0.05 ) continue;
				vec2 gQ = gPl == 0 ? vec2( gP.x, vGroundH ) : vec2( gP.y, vGroundH );
				vec2 gQdx = gPl == 0 ? vec2( gPdx.x, gHd.x ) : vec2( gPdx.y, gHd.x );
				vec2 gQdy = gPl == 0 ? vec2( gPdy.x, gHd.y ) : vec2( gPdy.y, gHd.y );
				vec3 gTu = gPl == 0 ? vec3( 1.0, 0.0, 0.0 ) : vec3( 0.0, 0.0, -1.0 );
				vec4 gLa = uGroundLayer[ ${ROCK_MID} ];
				gHex( gQ * gLa.x, gQdx * gLa.x, gQdy * gLa.x, ivec2( 0, int( gPl ) * 7919 ), ${ROCK_MID}, gR3, gN3 );
				float gWt = gWp * gWr;
				gRat *= gRatio( gR3, gN3.z, ${ROCK_MID}, gWt );
				gPert += ( gTu * gN3.x + vec3( 0.0, 1.0, 0.0 ) * gN3.y ) * gWt;
				if ( gWn > 0.0 ) {
					gLa = uGroundLayer[ ${ROCK_NEAR} ];
					gHex( gQ * gLa.x, gQdx * gLa.x, gQdy * gLa.x, ivec2( 0, int( gPl ) * 7919 ), ${ROCK_NEAR}, gR3, gN3 );
					gWt = gWp * gSteep * gWn;
					gRat *= gRatio( gR3, gN3.z, ${ROCK_NEAR}, gWt );
					gPert += ( gTu * gN3.x + vec3( 0.0, 1.0, 0.0 ) * gN3.y ) * gWt;
				}
			}
		}
		diffuseColor.rgb *= gRat;
		if ( gCls == 1 ) {
			// The canopy surface (wood beyond the trees' reach): the photo's brightness is the
			// canopy's height, differenced across the pixel's own footprint (explicit LOD, so
			// no derivative is taken in this branch), as a bump in the world frame.
			float gCan = smoothstep( uGroundCanopy.x, uGroundCanopy.y, gD ) * ( 1.0 - smoothstep( uGroundCanopy.z, uGroundCanopy.w, gD ) ) * gDry;
			if ( gCan > 0.0 ) {
				float gTw = float( textureSize( map, 0 ).x );
				float gFm = max( max( length( gPdx ), length( gPdy ) ), uGroundTile.x / gTw );
				float gLod = log2( gFm * gTw / uGroundTile.x );
				vec2 gE = vec2( gFm / uGroundTile.x, 0.0 );
				const vec3 gLw = vec3( 0.2126, 0.7152, 0.0722 );
				float gHe = dot( textureLod( map, vMapUv + gE.xy, gLod ).rgb - textureLod( map, vMapUv - gE.xy, gLod ).rgb, gLw );
				float gHn = dot( textureLod( map, vMapUv + gE.yx, gLod ).rgb - textureLod( map, vMapUv - gE.yx, gLod ).rgb, gLw );
				vec2 gG = vec2( gHe, gHn ) * ( uGroundCanopyK.x / ( 2.0 * gFm ) ); // height slope east, north
				gG /= max( 1.0, length( gG ) / uGroundCanopyK.y );
				gPert += vec3( -gG.x, 0.0, gG.y ) * gCan;
			}
		}
	}
	if ( dot( gPert, gPert ) > 0.0 ) {
		// Remove the part along the normal, then tilt it (a world-aligned frame).
		gPert -= gNw * dot( gPert, gNw );
		normal = normalize( ( viewMatrix * vec4( normalize( gNw + gPert ), 0.0 ) ).xyz );
	}
`;

const WATER_NORMAL_FRAGMENT = /* glsl */ `
	if ( uGroundNmapOn > 0.5 ) {
		// The tile's own-level DEM normal (finer than the grid's 64 cells): the lighting normal.
		float gNr = float( textureSize( uGroundNmap, 0 ).x );
		vec2 gS = texture2D( uGroundNmap, vGroundUv * ( ( gNr - 1.0 ) / gNr ) + 0.5 / gNr ).rg * 2.0 - 1.0;
		gS *= abs( gS );
		normal = normalize( ( viewMatrix * vec4( gS.x, sqrt( max( 0.0, 1.0 - dot( gS, gS ) ) ), -gS.y, 0.0 ) ).xyz );
	}
	normal = normalize( mix( normal, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ), gWater ) );
`;

/** three's own map chunk with the LOD crossfade blend on the sample (lib/fly/lod-crossfade.js),
 * then the regional colour ratio and the photo's local mean, both in the colour stage. */
function mapChunk(lod) {
  const base = lod ? lod.chunk : ShaderChunk.map_fragment;
  const fade = lod
    ? 'if ( uLodFadeMix > 0.0 ) {\n' +
      '\t\tsampledDiffuseColor = mix( sampledDiffuseColor, texture2D( uLodFadeMap, vMapUv * uLodFadeUV.xy + uLodFadeUV.zw ), uLodFadeMix );\n' +
      '\t}\n\t'
    : '';
  const ratio =
    `vec3 gRefK = gRefRatio( sampledDiffuseColor.rgb${lod ? ', uLodFadeMix' : ''} );\n` +
    '\tsampledDiffuseColor.rgb *= gRefK;\n' +
    '\tgPhotoMean = textureLod( map, vMapUv, clamp( log2( uGroundTile.z * float( textureSize( map, 0 ).x ) / max( 1.0, uGroundTile.x ) ), 0.0, 12.0 ) ).rgb * gRefK * diffuseColor.rgb;\n\t';
  return '\tvec3 gPhotoMean = diffuseColor.rgb;\n' + base.replace('diffuseColor *= sampledDiffuseColor;', `${fade}${ratio}diffuseColor *= sampledDiffuseColor;`);
}

/** The program key for a material with / without the LOD crossfade slot. */
export function groundProgramKey(lod) {
  return lod ? `${GROUND.material.key}-lod` : GROUND.material.key;
}

/**
 * The exact text edits, exported for the shader gate (scripts/verify-ow-ground-shader.mjs).
 * opts.scenery: the colour reference atlas is in its SCENERY_COLOR form (premultiplied,
 * slots born over time); opts.refN: its slot count; opts.refZoom / refSlotPx: its
 * zoom and slot size (R25_GROUND.colorRef).
 */
export function editGroundShader(shader, lod, opts = {}) {
  const scenery = !!opts.scenery;
  const refN = opts.refN ?? 64;
  const refZoom = opts.refZoom ?? 11;
  const refSlotPx = opts.refSlotPx ?? 64;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
    .replace('#include <uv_vertex>', '#include <uv_vertex>\n\tvGroundUv = uv;')
    .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n\tvGroundH = transformed.z;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${fragDecls({ lod, scenery, refN })}`)
    .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${fragFuncs({ lod, refZoom, refSlotPx })}`)
    .replace('#include <map_fragment>', `${mapChunk(lod)}\n${MASK_FRAGMENT}`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${ROUGHNESS_FRAGMENT}`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${WATER_NORMAL_FRAGMENT}${DETAIL_FRAGMENT(scenery)}`);
  return shader;
}
