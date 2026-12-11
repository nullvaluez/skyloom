'use client';
import { satelliteVisualsOn, satelliteEffectTier } from '@/lib/fly/satellite-visuals';
import { cinemaOn, cinemaProfile, subscribeCinemaEffects, getCinemaEffectLevel } from '@/lib/fly/cinema-policy';
import {isMobileGraphicsClass} from '@/lib/fly/device-class';
import { resolveSatelliteAtmosphere } from '@/lib/fly/satellite-atmosphere';
import { immersiveOn } from '@/lib/fly/immersive';
import { ImmersiveCloudPass } from '@/lib/fly/immersive-cloud-pass';
// LIVING WORLD (FILM_GRADE): display-space grain, merged into the grade pass.
import { FilmGradeEffect, filmGradeOn } from '@/lib/fly/film-grade';
import { SkyOverlayPass, setSkyOverlayDeferred } from '@/lib/fly/sky-overlay-pass';
// R25 C SKY: the Enhanced aerial variant + the tint-only grade, both decided
// by r25On (through aerialR25Wanted), so Classic builds today's chain exactly.
import { aerialR25Wanted } from '@/lib/fly/r25-sky';
import { r25On } from '@/lib/fly/visuals-profile';
import { R25_SKY } from '@/lib/fly/fly-constants';
import { releaseBloomTargets } from '@/lib/fly/release-bloom-targets';
import { HDRGradeEffect } from '@/lib/fly/hdr-grade';
import { PHOTO_LIGHT_ON } from '@/lib/fly/photo-flags';
import { hdrGuardBloom } from '@/lib/fly/hdr-guard';
import { mobileEnhancedOn, resolveMobileEnhanced } from '@/lib/fly/mobile-enhanced';
import { MobileBloomEffect } from '@/lib/fly/mobile-bloom';
// ONE WORLD LIGHT (FLY_ONE_WORLD.md 4.1): one haze, exposure in one place; N8AO
// stays until the core's sky visibility replaces it.
import { oneWorldOn, oneWorldTune } from '@/lib/fly/one-world';
import { OwAerialEffect, OwToneEffect } from '@/lib/fly/light/post';
import { OwCloudPass } from '@/lib/fly/light/cloud-pass';
import { OwTaaPass } from '@/lib/fly/light/taa';
import { worldPreset } from '@/lib/fly/world/preset';


import { forwardRef, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Vector2 } from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BrightnessContrast,
  DepthOfField,
  HueSaturation,
  Noise,
  ToneMapping,
  Vignette,
  SMAA,
} from '@react-three/postprocessing';
import {
  BlendFunction,
  BloomEffect,
  BrightnessContrastEffect,
  DepthOfFieldEffect,
  EdgeDetectionMode,
  HueSaturationEffect,
  MaskFunction,
  NoiseEffect,
  SMAAEffect,
  SMAAPreset,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import {
  AERIAL_PERSPECTIVE,
  DEPTH_FIX,
  DEPTH_PASS,
  FLIGHT,
  POST_ORDER,
  SKY,
  SKY_LIVE,
  SPEED_FEEL,
  TOY,
} from '@/lib/fly/fly-constants';
import { depthSubOn } from '@/lib/fly/depth-pass';
import { useFlyStore } from '@/stores/fly-store';
import { WhiteBalanceEffect } from './WhiteBalance';
import { AerialPerspectiveEffect } from './AerialPerspective';
import { SpeedLinesEffect, speedFeelStrength } from './SpeedLines';
import { FlyEffectComposer } from './FlyEffectComposer';
import { attachLivingGround } from '@/lib/fly/living-ground';
import {
  createN8AOPass,
  disposeN8AOPass,
  getN8AOState,
  setN8AOProbes,
  warmN8AOPass,
} from './N8AO';

// Bloom buffer scale per quality tier; at 'low' bloom is dropped entirely
// (the composer stays for SMAA — cheaper than MSAA on integrated GPUs).
const BLOOM_SCALE = { high: 0.5, medium: 0.3, low: 0 };

// Per-style bloom grade: the neon tracers/letters need bloom in EVERY
// style; the threshold decides what else glows (nothing in daylight,
// the neon palette values in the dark styles).
const BLOOM_BY_STYLE = {
  satellite: { intensity: SKY.bloomIntensity, threshold: SKY.bloomThreshold },
  toy: { intensity: TOY.bloomIntensity, threshold: TOY.bloomThreshold },
};

// Round 13 P0: filmic tone-map modes. Named strings live in the constants
// (SKY.toneMapping.byStyle) so the loser stays one edit away; 'None' skips
// the pass entirely (the pre-R13 linear→sRGB baseline).
const TONE_MODES = {
  AgX: ToneMappingMode.AGX,
  ACES: ToneMappingMode.ACES_FILMIC,
  Neutral: ToneMappingMode.NEUTRAL,
  None: null,
};

const lerp = (a, b, t) => a + (b - a) * t;

function makeBloom(intensity, luminanceThreshold, resolutionScale, levels) {
  const options = {
    blendFunction: BlendFunction.ADD,
    mipmapBlur: true,
    intensity,
    luminanceThreshold,
    luminanceSmoothing: 0.2,
    resolutionScale,
  };
  return hdrGuardBloom(levels == null
    ? new BloomEffect(options)
    : new MobileBloomEffect(options, { scale: resolutionScale, levels }));
}

const SceneBloom = forwardRef(function SceneBloom({ intensity, luminanceThreshold, resolutionScale, levels }, ref) {
  const effect = useMemo(() => makeBloom(intensity, luminanceThreshold, resolutionScale, levels),
    [intensity, luminanceThreshold, resolutionScale, levels]);
  useEffect(() => () => effect.dispose(), [effect]);
  return <primitive object={effect} ref={ref} dispose={null} />;
});

// ---------------------------------------------------------------------------
// R24 C (DEPTH_FIX, recon L2 / FL-07) — the reversed-depth DOUBLE CONVERSION.
//
// This canvas runs `reversedDepthBuffer: true` (FlyCanvas.jsx:100), so three
// r185 injects `#define USE_REVERSED_DEPTH_BUFFER` into every non-raw
// ShaderMaterial program (three.module.js:6829/:6999 off the renderer's depth
// state at :7495) AND its packing chunk switches `perspectiveDepthToViewZ` to
// the reversed-input formula (:463 — `(near*far)/((near-far)*depth-near)`,
// which expects the RAW reversed value).
//
// postprocessing 6.39.2's CircleOfConfusionMaterial (index.js:4939) ALSO
// un-reverses, in its own readDepth, under the same define. Two conversions,
// then a formula that wanted zero: every fragment reconstructs at ~-2.5 m
// (= -cameraNear), which is why toy-high DoF is a flat ~0.177 CoC over the
// whole frame instead of a sharp 700 m band. Proven numerically in
// `scripts/r24-c-depth-roundtrip-proof.mjs`.
//
// The fix is to delete the library's un-reverse from THIS material instance so
// the raw reversed value reaches three's reversed-aware formula. It is safe on
// a device that did NOT get a reversed buffer: the define is absent there, the
// `#elif` branch never ran, and removing its body changes nothing.
//
// `getViewPosition` needs no patch, and that is worth stating because it looks
// wrong: it builds `vec3(uv, depth) * 2.0 - 1.0`, which is the WebGL [-1,1]
// NDC-z convention while reversed depth runs zero-to-one clip control. But row
// 2 of the inverse of three's perspective matrix is `[0, 0, 0, -1]` — the
// reconstructed view Z comes from the CLIP W, i.e. from `viewZ`, and the
// bogus NDC z multiplies a zero. X and Y likewise scale by w alone. So the
// reconstruction is exact once viewZ is, and the one-token deletion is the
// whole fix.
const COC_UNREVERSE = '\ndepth=1.0-depth;';

/** Patch one DepthOfFieldEffect's CoC material. Idempotent; never throws. */
function patchDofDepth(effect) {
  if (!DEPTH_FIX.enabled || !effect) return effect;
  try {
    const m = effect.cocMaterial;
    if (!m || m.userData.__r24DepthFix) return effect;
    if (m.fragmentShader.includes(COC_UNREVERSE)) {
      m.fragmentShader = m.fragmentShader.replace(COC_UNREVERSE, '\n');
      m.needsUpdate = true;
    }
    m.userData.__r24DepthFix = true;
  } catch {
    // A library shape change must cost a blur band, never a boot.
  }
  return effect;
}

/**
 * ROUND 21 (A GOVERNOR, S2/S4) — the post chain as DATA.
 *
 * The R20 composer rebuilt every pass on every re-render of this component
 * (@react-three/postprocessing lists `children` — a fresh array each render —
 * in its pass-assembly effect's dependency array), and postprocessing's
 * removePass never disposes, so each rebuild leaked an EffectPass, its
 * EffectMaterial and the compiled program; with AerialPerspectiveEffect
 * declaring EffectAttribute.DEPTH it also churned the composer's depth target.
 * The React half of the fix is here: the child list is derived ONLY from the
 * discrete inputs below and useMemo'd, so a DPR state change or an unrelated
 * store tick leaves element identity untouched.
 *
 * It is also the SINGLE SOURCE OF TRUTH for the pre-warm. Each descriptor
 * carries both an `el()` (the production React element, using the caller's
 * long-lived effect singletons) and a `raw()` (a fresh postprocessing effect
 * built from the SAME option values). @react-three/postprocessing's wrappers
 * are thin — wrapEffect does `new Ctor({...defaults, ...props})` — so the two
 * paths generate the same merged fragment shader, which is what lets
 * lib/fly/prewarm.js compile the ALTERNATE tier's chain at boot and have the
 * real tier flip find that program already in three's cache.
 *
 * Ordering is load-bearing and unchanged from R19/R20: speed lines first (they
 * sample the un-graded scene buffer), aerial perspective next (the tile haze
 * band and the SkyDome rim are baked in the scene render, so a post haze must
 * precede the grade or it steps at the horizon), then the per-style grade,
 * then vignette + SMAA, then the filmic tone map LAST.
 */
export function buildPassList(style, tier, ctx = {}) {
  const toy = style === 'toy';
  const sat = style === 'satellite';
  const bloomScale = BLOOM_SCALE[tier] ?? 0.5;
  const bloom = BLOOM_BY_STYLE[style] ?? BLOOM_BY_STYLE.satellite;
  const mobileBloom = sat && mobileEnhancedOn() && resolveMobileEnhanced().bloom;
  const mobileBloomBudget = mobileBloom ? resolveMobileEnhanced() : null;
  const toneName = ctx.toneName ?? (cinemaOn()?'AgX':SKY.toneMapping.byStyle[style]) ?? 'ACES';
  const toneMode = TONE_MODES[toneName];
  const aerialOn = sat && AERIAL_PERSPECTIVE.enabled && (tier === 'high' || immersiveOn('lighting'));
  const cloudOn = sat && immersiveOn('clouds');
  const speedOn = SPEED_FEEL.enabled && tier === 'high' && ctx.speedMount !== false && !(sat && immersiveOn('camera'));
  // R25 C: which aerial TEXT. The live chain passes the instance it chose
  // (ctx.r25Aerial alongside ctx.aerial); the prewarm passes nothing and gets
  // the same predicate evaluated now. Classic keeps the R19 constructor call.
  const r25Aerial = sat && (ctx.r25Aerial ?? aerialR25Wanted());
  const aerialRaw = r25Aerial ? () => new AerialPerspectiveEffect({ r25: true }) : () => new AerialPerspectiveEffect();
  // ONE WORLD LIGHT: on its path the chain is the one law's — the physical
  // aerial perspective alone (OwAerialEffect), exposure and the curve as one
  // effect after bloom (OwToneEffect, the look inside AgX), and no AO, HDR
  // grade or film grade. Off the path every line below is the previous chain.
  const ow = sat && (ctx.owLight ?? oneWorldOn('light'));
  const aerialSpec = ow
    ? { id: 'aerial', el: () => <primitive key="ow-aerial" object={ctx.owAerial} dispose={null} />, raw: () => new OwAerialEffect() }
    : { id: 'aerial', el: () => <primitive key="aerial" object={ctx.aerial} dispose={null} />, raw: aerialRaw };
  const list = [];

  // ROUND 22 (D "DEPTH") — N8AO, FIRST in the chain.
  //
  // Position is a correctness argument, not taste: ambient occlusion darkens
  // the scene colour, and bloom's luminance pass reads that colour to decide
  // what glows. Running AO after bloom would let a crevice that AO is about to
  // blacken still bloom on its pre-AO luminance.
  //
  // It is a `Pass`, not an `Effect` — n8ao ping-pongs six of its own fullscreen
  // targets, so it can neither merge into the existing EffectPass nor even be
  // grouped like a convolution EFFECT. FlyEffectComposer's assembly loop
  // already handles that case (`else if (child instanceof Pass)`: added
  // straight through, and NOT entered into `owned`, so the React-owned instance
  // is never disposed by a pass-list rebuild).
  //
  // `raw: () => null` is deliberate and load-bearing. prewarm.js builds its
  // warm chain from THIS list and calls `effect.getAttributes()` on every
  // non-null `raw()` result; a Pass has no such method, and the TypeError would
  // be swallowed by runPrewarm's outer try — aborting B's ENTIRE warm, not just
  // this one entry. Returning null drops the descriptor at prewarm's own
  // `if (e) push` guard, and N8AO.jsx self-warms its four materials at
  // construction instead. (Reported to Fable: buildPassList is the single
  // source for EFFECTS; it cannot carry a Pass into the warm set as written.)
  // Mounted in the CHAIN only at satellite-high, but the instance itself is
  // kept alive across tier steps (see the Effects component) — a retained pass
  // is what keeps its four programs refcounted, which is what makes a
  // high->medium->low->high ladder cycle program-flat. Disposing it on every
  // tier step measured +10 programs across one cycle.
  // ONE WORLD LIGHT keeps N8AO until the core's sky visibility replaces it
  // (light report §5 step 9: per-vertex skyVis from the city stream, or AO
  // on the ambient share). Without it the city read flat: capture s2d,
  // nyc-street city luma p5/p25 29/60 against the baseline's 12/39, while
  // open country matched the baseline to two luma at every percentile.
  if (ctx.n8ao && sat && tier === 'high') {
    list.push({
      id: 'n8ao',
      el: () => <primitive key="n8ao" object={ctx.n8ao} dispose={null} />,
      raw: () => null,
    });
  }

  if (cloudOn) {
    // Atmosphere reads terrain depth. Apply it before cloud compositing so it
    // cannot haze a nearby cloud using the mountain kilometres behind it.
    if (aerialOn || ow) list.push(aerialSpec);
    list.push({id:'immersive-clouds',boundary:true,el:()=> ctx.clouds ? <primitive key="immersive-clouds" object={ctx.clouds} dispose={null} /> : null,raw:()=>null});
    // Depth-less airborne marks (traffic trails, far traffic glints, plumes,
    // the player contrail) are drawn HERE, after the cloud composite replaced
    // every depth-empty pixel with the analytic sky and before bloom, so they
    // survive against the daytime sky and still glow (lib/fly/sky-overlay-pass.js).
    // A Pass like the cloud pass: boundary, no raw twin, no program of its own.
    if (ctx.overlay) list.push({id:'sky-overlays',boundary:true,el:()=> <primitive key="sky-overlays" object={ctx.overlay} dispose={null} />,raw:()=>null});
  }
  // ONE WORLD LIGHT: temporal anti-aliasing on the finished scene, before
  // bloom and the curve (lib/fly/light/taa.js). A Pass: no raw twin; it warms
  // its own two programs. SMAA is dropped below while it runs.
  const owTaa = ow && ctx.owTaa;
  if (owTaa) list.push({ id: 'ow-taa', boundary: true, el: () => <primitive key="ow-taa" object={ctx.owTaa} dispose={null} />, raw: () => null });
  if (bloomScale > 0) {
    const scale = mobileBloom ? mobileBloomBudget.bloomScale : bloomScale;
    const levels = mobileBloom ? mobileBloomBudget.bloomLevels : undefined;
    list.push({
      id: 'bloom',
      el: () => (
        <SceneBloom
          key="bloom"
          ref={ctx.setBloom}
          intensity={bloom.intensity}
          luminanceThreshold={bloom.threshold}
          resolutionScale={scale}
          levels={levels}
        />
      ),
      raw: () => makeBloom(bloom.intensity, bloom.threshold, scale, levels),
    });
  }
  if (speedOn) {
    list.push({
      id: 'speed',
      el: () => <primitive key="speed" object={ctx.speedLines} dispose={null} />,
      raw: () => new SpeedLinesEffect(),
    });
  }
  if ((aerialOn || ow) && !cloudOn) list.push(aerialSpec);
  if (sat && cinemaOn()) {
    if(!PHOTO_LIGHT_ON && !ow)list.push({
      id: 'hdr-grade',
      el: () => <primitive key="hdr-grade" object={ctx.hdrGrade} dispose={null} />,
      raw: () => new HDRGradeEffect(),
    });
  } else if (sat) {
    list.push({
      id: 'sat-hue',
      el: () => <HueSaturation key="sat-hue" saturation={SKY.grade.saturation} />,
      raw: () => new HueSaturationEffect({ saturation: SKY.grade.saturation }),
    });
    list.push({
      id: 'sat-bc',
      el: () => (
        <BrightnessContrast
          key="sat-bc"
          brightness={SKY.grade.brightness}
          contrast={SKY.grade.contrast}
        />
      ),
      raw: () =>
        new BrightnessContrastEffect({
          brightness: SKY.grade.brightness,
          contrast: SKY.grade.contrast,
        }),
    });
    list.push({
      id: 'sat-wb',
      el: () => <primitive key="sat-wb" object={ctx.whiteBalance} dispose={null} />,
      raw: () => new WhiteBalanceEffect({ balance: SKY.grade.neutral }),
    });
  }
  if (toy) {
    list.push({
      id: 'toy-hue',
      el: () => <HueSaturation key="toy-hue" saturation={TOY.saturation} />,
      raw: () => new HueSaturationEffect({ saturation: TOY.saturation }),
    });
    list.push({
      id: 'toy-bc',
      el: () => <BrightnessContrast key="toy-bc" contrast={TOY.contrast} />,
      raw: () => new BrightnessContrastEffect({ contrast: TOY.contrast }),
    });
    if (tier === 'high') {
      list.push({
        id: 'toy-dof',
        el: () => (
          <DepthOfField
            key="toy-dof"
            ref={ctx.setDof}
            worldFocusDistance={TOY.dofFocusM}
            worldFocusRange={TOY.dofRangeM}
            bokehScale={TOY.dofBokeh}
          />
        ),
        // drei's DepthOfField is NOT wrapEffect: it reads the composer camera
        // from context and restores the 6.21.3 mask behavior. Both are
        // replicated here so the warmed program matches.
        raw: (warmCtx) => {
          const e = new DepthOfFieldEffect(warmCtx?.camera, {
            blendFunction: undefined,
            worldFocusDistance: TOY.dofFocusM,
            worldFocusRange: TOY.dofRangeM,
            focusDistance: undefined,
            focusRange: undefined,
            focalLength: undefined,
            bokehScale: TOY.dofBokeh,
            resolutionScale: undefined,
            resolutionX: undefined,
            resolutionY: undefined,
            width: undefined,
            height: undefined,
          });
          if (e.maskPass) e.maskPass.maskFunction = MaskFunction.MULTIPLY_RGB_SET_ALPHA;
          // R24 C (DEPTH_FIX): the warm twin must carry the SAME CoC fragment
          // text as production or the pre-warm compiles a program the real
          // chain never uses — the el()/raw() contract in this file's header.
          return patchDofDepth(e);
        },
      });
    }
    list.push({
      id: 'toy-noise',
      el: () => <Noise key="toy-noise" premultiply opacity={TOY.grainOpacity} />,
      // wrapEffect(NoiseEffect, { blendFunction: BlendFunction.COLOR_DODGE });
      // `opacity` is consumed by the wrapper as blendMode-opacity-value, not a
      // constructor arg — a uniform, so it never touches the shader text.
      raw: () => {
        const e = new NoiseEffect({
          blendFunction: BlendFunction.COLOR_DODGE,
          premultiply: true,
        });
        e.blendMode.opacity.value = TOY.grainOpacity;
        return e;
      },
    });
  }
  if(!(sat&&cinemaOn()&&PHOTO_LIGHT_ON))list.push({
    id: 'vignette',
    el: () => <Vignette key="vignette" eskil={false} offset={0.25} darkness={0.55} />,
    raw: () => new VignetteEffect({ eskil: false, offset: 0.25, darkness: 0.55 }),
  });
  // LIVING WORLD (FILM_GRADE): after the grade and vignette, display-referred;
  // a non-convolution effect, so it merges into the same EffectPass (no pass).
  if (sat && cinemaOn() && !PHOTO_LIGHT_ON && filmGradeOn(tier) && !ow) {
    list.push({
      id: 'film-grade',
      el: () => <primitive key="film-grade" object={ctx.filmGrade} dispose={null} />,
      raw: () => new FilmGradeEffect(),
    });
  }
  if (!owTaa) list.push(smaaSpec(ctx));
  // ONE WORLD LIGHT: exposure and the curve are one effect on its path (id
  // 'tone', so the display-space reorder places it where the curve goes).
  if (ow) list.push({ id: 'tone', el: () => <primitive key="ow-tone" object={ctx.owTone} dispose={null} />, raw: () => new OwToneEffect() });
  else if (toneMode != null) list.push(toneSpec(toneMode));

  // ── R24 C (POST_ORDER, recon L6) ────────────────────────────────────────
  // The chain above is R21's, verbatim, and it is what ships with the flag
  // off. The reorder is expressed as a PERMUTATION of that same descriptor
  // list rather than as a second list, so the el()/raw() twins cannot drift
  // apart (Effects.jsx's whole contract: the pre-warm compiles `raw`, and if
  // it stops matching `el` the warm compiles a program production never uses).
  return POST_ORDER.enabled ? reorderForDisplaySpace(list) : list;
}

/**
 * SMAA descriptor. With POST_ORDER on it is OUR instance mounted as a
 * <primitive>, not drei's <SMAA>: drei's wrapper spreads constructor options
 * back onto the effect as R3F props (`applyProps` would try `effect.preset =`,
 * which SMAAEffect exposes only as `applyPreset`), so the option-carrying
 * element and the raw() twin could not be built the same way through it.
 */
function smaaSpec(ctx) {
  if (!POST_ORDER.enabled) {
    return { id: 'smaa', el: () => <SMAA key="smaa" />, raw: () => new SMAAEffect({}) };
  }
  const opts = {
    preset: SMAAPreset[String(POST_ORDER.smaaPreset).toUpperCase()] ?? SMAAPreset.HIGH,
    // LUMA over the default COLOR: the input is now TONE-MAPPED and bounded to
    // [0,1] (see reorderForDisplaySpace), so a luma detector is both cheaper
    // and better-conditioned. On the pre-R24 chain it would have been reading
    // scene-linear HDR, where an emissive at 8.0 swamps every real edge.
    edgeDetectionMode: EdgeDetectionMode.LUMA,
  };
  return {
    id: 'smaa',
    el: () => <primitive key="smaa" object={ctx.smaa} dispose={null} />,
    raw: () => new SMAAEffect(opts),
    opts,
  };
}

function toneSpec(toneMode) {
  return {
    id: 'tone',
    el: () => <ToneMapping key="tone" mode={toneMode} />,
    raw: () => new ToneMappingEffect({ mode: toneMode }),
  };
}

/**
 * R24 C (POST_ORDER, recon L6) — move the filmic curve BEFORE the grade and
 * leave SMAA last.
 *
 * R21 order: bloom → speed → aerial → grade → vignette → SMAA → ACES.
 * R24 order: bloom → speed → aerial → ACES → grade → vignette → SMAA.
 *
 * Three separate defects, one permutation:
 *
 *  (1) The grade preceded the curve. HueSaturation / BrightnessContrast /
 *      WhiteBalance all declare `inputColorSpace = SRGBColorSpace`, so the
 *      merged pass encodes to sRGB before them and decodes after — but it was
 *      encoding SCENE-LINEAR HDR, which is unbounded. A contrast knob applied
 *      to a value of 8.0 and then re-curved by ACES is not a contrast knob; it
 *      is a function of how bright the emissives happen to be. After the curve
 *      the values are in [0,1] and the knobs behave like knobs.
 *  (2) SMAA's edge detector saw the same unbounded values, so dark-region
 *      edges (night window grids, road ribbons) were compressed below its
 *      threshold and emissive edges were over-weighted. It now runs on the
 *      tone-mapped signal.
 *  (3) Nothing dithered the final 8-bit encode. See `finishPassChain`.
 *
 * BLOOM STAYS FIRST and stays pre-tonemap — that placement is correct (it is
 * a lens/sensor effect on scene radiance) and R21's bloom luma gates were
 * calibrated with it there. AERIAL STAYS PRE-CURVE for the R19 reason: the
 * tile band and the SkyDome rim are baked in the SCENE render, so a post haze
 * mixing toward the same rim colour has to happen in the same space they did
 * or the horizon steps. DOF also stays pre-curve — a lens blur is radiance
 * averaging, and averaging after a filmic curve darkens bright bokeh.
 *
 * PASS COUNT CAN ONLY FALL, never rise: the tone descriptor stops being a
 * trailing non-convolution effect of its own and merges into the grade group.
 * Satellite high 4 → 3 EffectPasses, toy high 6 → 5. That matters because
 * Owens has zero draw headroom at 261.
 */
// Cloud composition adds scene-linear radiance and casts terrain shadows.
// It must stay before the display curve, just like aerial perspective.
const PRE_CURVE = new Set(['n8ao', 'immersive-clouds', 'sky-overlays', 'ow-taa', 'bloom', 'speed', 'aerial', 'toy-dof']);

function reorderForDisplaySpace(list) {
  const tone = list.find((p) => p.id === 'tone');
  if (!tone) return list; // toneName 'None' — nothing to move
  const smaa = list.find((p) => p.id === 'smaa');
  const pre = list.filter((p) => PRE_CURVE.has(p.id));
  const post = list.filter(
    (p) => !PRE_CURVE.has(p.id) && p.id !== 'tone' && p.id !== 'smaa'
  );
  return [...pre, tone, ...post, ...(smaa ? [smaa] : [])];
}

/**
 * Round 16: satellite bloom BREATHES with the clock. The daylight grade
 * (SKY.bloomIntensity 0.7 / threshold 0.85) exists so that nothing but the
 * tracers glows in sunlight — which is right at noon and wrong at midnight,
 * where the whole point of the new night ground (city lights, runway lights,
 * lit windows) is that it glows. `nightT` is 0 at/above SKY_LIVE.bloomNight
 * .dayFrac, so every sun-pinned DAYLIGHT gate sees exactly the JSX constants
 * and toy (which never calls this) is untouched.
 *
 * Written as direct property mutation on the live effect: changing the JSX
 * props would reconstruct the BloomEffect and force an EffectPass recompile
 * on every tick.
 */
function applyBloom(effect, frac) {
  const bn = SKY_LIVE.bloomNight;
  const nightT = Math.min(1, Math.max(0, 1 - frac / bn.dayFrac));
  const intensity = lerp(SKY.bloomIntensity, bn.intensity, nightT);
  const threshold = lerp(SKY.bloomThreshold, bn.threshold, nightT);
  effect.intensity = intensity;
  if (effect.luminanceMaterial) effect.luminanceMaterial.threshold = threshold;
  if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
    (window.__flyStats ??= {}).bloom = {
      intensity: +intensity.toFixed(3),
      threshold: +threshold.toFixed(3),
      nightT: +nightT.toFixed(3),
    };
  }
}

/**
 * The single post chain: Bloom + Vignette + SMAA + a FINAL filmic tone map
 * (round 13), plus a per-style grade — the diorama grade (tilt-shift DOF +
 * grain + saturation/contrast) in Toy, and a color + sun-driven warm/cool
 * white balance in Satellite. multisampling=0 — MSAA multiplies composer
 * buffers; SMAA covers AA far cheaper on integrated GPUs. Reconfigures only
 * on discrete store transitions.
 */
export const Effects = memo(function Effects({ runtime }) {
  const sceneTier = useFlyStore((s) => s.qualityTier);
  const mapStyle = useFlyStore((s) => s.mapStyle);
  const sat = mapStyle === 'satellite';
  const flightCamera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  // ONE WORLD LIGHT: its path's cloud pass draws the cloud layer's shadow map
  // for the light core instead of darkening the composite (lib/fly/light/cloud-pass.js).
  const owCloudVisuals = useFlyStore((s) => s.visuals);
  const owLightClouds = sat && oneWorldOn('light', { mapStyle, visuals: owCloudVisuals });
  const clouds = useMemo(() => sat && immersiveOn('clouds') ? (owLightClouds ? new OwCloudPass(flightCamera,runtime) : new ImmersiveCloudPass(flightCamera,runtime)) : null, [sat,flightCamera,runtime,owLightClouds]);
  useEffect(() => () => clouds?.dispose(), [clouds]);
  // LIVING WORLD GROUND: hands the aerial pass the runtime its city lights
  // and valley mist read. A no-op with NIGHT_LIGHTS and GROUND_MIST off.
  useEffect(() => attachLivingGround(runtime), [runtime]);
  // The overlay pass exists exactly when the cloud pass does, and the overlays
  // move to its layer in the SAME commit that puts it in the chain (the
  // composer's own pass assembly is a child layout effect, so it has already
  // run) — no frame can draw them twice, or not at all.
  const overlay = useMemo(() => (clouds ? new SkyOverlayPass(scene, flightCamera, clouds) : null), [clouds, scene, flightCamera]);
  useLayoutEffect(() => {
    setSkyOverlayDeferred(!!overlay);
    // Dev-only A/B handle: deferral off draws the overlays in the main pass
    // again (where the day sky composite erases them) — the pre-fix frame.
    if (process.env.NODE_ENV === 'development' && overlay) window.__flySkyOverlays = { pass: overlay, setDeferred: setSkyOverlayDeferred };
    return () => {
      setSkyOverlayDeferred(false);
      if (process.env.NODE_ENV === 'development' && window.__flySkyOverlays?.pass === overlay) delete window.__flySkyOverlays;
    };
  }, [overlay]);
  const renderDpr = useThree((s) => s.viewport.dpr);
  useSyncExternalStore(subscribeCinemaEffects,getCinemaEffectLevel,()=>0);
  useFlyStore(s=>s.qualityPreset);
  const effective=cinemaOn()?cinemaProfile(sceneTier):null;
  const qualityTier = effective ? effective.effectsTier : sat && satelliteVisualsOn()
    ? satelliteEffectTier(sceneTier, renderDpr) : sceneTier;
  useEffect(() => { clouds?.setTier(qualityTier); }, [clouds,qualityTier]);

  // Tone-map mode: constant per style, with a dev-only live override so the
  // A/B capture (scripts/r13-tonemap-capture.js) can flip AgX/ACES/None
  // without a rebuild. Changing the mode reconstructs only the tone pass.
  const [toneOverride, setToneOverride] = useState(null);
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development' || typeof window === 'undefined') return;
    window.__flySetTone = (m) => setToneOverride(m ?? null);
    return () => {
      if (window.__flySetTone) delete window.__flySetTone;
    };
  }, []);

  // The new environment owns bloom and exposure chroma on the same frame as
  // lighting. The legacy five-second grade cadence remains the control path.
  useFrame(()=>{
    const e=runtime.cinemaEnvironment;if(!e)return;
    whiteBalance.setBalance(1,1,1);
    if(bloomRef.current){bloomRef.current.intensity=e.bloomIntensity;bloomRef.current.luminanceMaterial.threshold=e.bloomThreshold;}
  },0);
  // R25 C: `window.__flyToneOverride` ('Neutral' | 'AgX' | 'ACES' | 'None') —
  // a DEV PIN, read at mount like the other fleet pins. Neutral tone mapping
  // never ships without a user A/B (plan C.7); this is how that A/B is taken.
  const tonePin =
    (process.env.NODE_ENV === 'development'||(PHOTO_LIGHT_ON&&cinemaOn())) && typeof window !== 'undefined' && window.__flyToneOverride in TONE_MODES
      ? window.__flyToneOverride
      : null;
  const toneName = toneOverride ?? tonePin ?? (cinemaOn()?'AgX':SKY.toneMapping.byStyle[mapStyle]) ?? 'ACES';
  if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
    (window.__flyStats ??= {}).toneMode = toneName;
  }

  // Live handle on the BloomEffect. A CALLBACK ref on purpose: @react-three/
  // postprocessing's wrapper memoises its constructor args on
  // `JSON.stringify(restProps)`, and an object ref would put the effect
  // instance (circular) into that stringify the moment it populated. Functions
  // are dropped by JSON.stringify, so a callback ref is invisible to it.
  // If the handle never arrives the bloom simply stays on its JSX day grade —
  // a missing flourish, never a broken frame.
  const bloomRef = useRef(null);
  const bloomFracRef = useRef(null); // last sun frac, so a rebuilt effect catches up
  const setBloom = useCallback((o) => {
    // R3F defers disposal of reconstructed host objects until idle. A style or
    // tier switch otherwise overlaps ~26 MiB of outgoing bloom targets with
    // the incoming chain. Refs detach during commit, before the next draw.
    // Release only targets now: keep shader references until the incoming
    // effect has reused them, then let R3F perform its normal full disposal.
    if (bloomRef.current && bloomRef.current !== o) releaseBloomTargets(bloomRef.current);
    bloomRef.current = o ?? null;
    if (o && bloomFracRef.current != null) applyBloom(o, bloomFracRef.current);
  }, []);

  // Satellite white-balance effect (one persistent instance — the balance
  // uniform is mutated in place; no reconstruction/recompile per sun step).
  const whiteBalance = useMemo(
    () => new WhiteBalanceEffect({ balance: SKY.grade.neutral }),
    []
  );
  const hdrGrade = useMemo(() => new HDRGradeEffect(), []);
  useEffect(() => () => hdrGrade.dispose(), [hdrGrade]);
  const filmGrade = useMemo(() => new FilmGradeEffect(), []);
  useEffect(() => () => filmGrade.dispose(), [filmGrade]);

  // Round 19 (B): depth-based aerial perspective. Mounted ONLY on satellite +
  // high tier — declaring EffectAttribute.DEPTH makes the composer allocate a
  // depth texture, which is a real (if small) cost, so medium/low must not pay
  // it. Its uniforms are fed by FlyScene's -50 block through module setters, so
  // the instance itself is constructed once and never reconfigured.
  const aerialClassic = useMemo(() => new AerialPerspectiveEffect(), []);
  // R25 C SKY: the Enhanced aerial is a SECOND long-lived instance, built the
  // first time the profile asks for it (lazily — Classic never allocates it)
  // and kept, so toggling back and forth swaps two stable objects and the
  // composer's pass-list diff does the rest. `visuals` is the discrete input
  // (a Settings toggle), never a per-frame one.
  const visuals = useFlyStore((s) => s.visuals);
  // ONE WORLD LIGHT: the path's own two effects (built only on the path).
  const owLight = sat && oneWorldOn('light', { mapStyle, visuals });
  const owAerial = useMemo(() => (owLight ? new OwAerialEffect() : null), [owLight]);
  const owTone = useMemo(() => (owLight ? new OwToneEffect() : null), [owLight]);
  useEffect(() => () => owTone?.dispose(), [owTone]);
  // TAA on the path unless the one-load tune or the preset turns it off.
  const owTaaOn = owLight && (oneWorldTune('light')?.taa ?? worldPreset()?.light?.taa ?? true) !== false;
  const owTaa = useMemo(() => (owTaaOn ? new OwTaaPass(flightCamera, runtime) : null), [owTaaOn, flightCamera, runtime]);
  useEffect(() => () => owTaa?.dispose(), [owTaa]);
  useEffect(() => {
    owAerial?.bind(runtime, flightCamera);
    return () => owAerial?.dispose();
  }, [owAerial, runtime, flightCamera]);
  const r25Aerial = useMemo(() => sat && visuals === 'enhanced' && aerialR25Wanted(), [sat, visuals]);
  const aerialR25Ref = useRef(null);
  const aerial = useMemo(
    () => (r25Aerial ? (aerialR25Ref.current ??= new AerialPerspectiveEffect({ r25: true })) : aerialClassic),
    [r25Aerial, aerialClassic]
  );

  // ---- R24 C (POST_ORDER / DEPTH_FIX) -----------------------------------
  // The SMAA instance we own, built through `smaaSpec().raw()` — literally the
  // same constructor call the pre-warm makes, so the merged program can never
  // differ between the warmed chain and the live one. Null (and unused) with
  // the flag off, where drei's <SMAA> stays exactly as R21 shipped it.
  const smaa = useMemo(() => (POST_ORDER.enabled ? smaaSpec({}).raw() : null), []);
  useEffect(() => () => smaa?.dispose?.(), [smaa]);
  // DEPTH_FIX reaches drei's <DepthOfField> through a CALLBACK ref, for the
  // reason the bloom handle above documents: the wrapper memoises its
  // constructor args on JSON.stringify(restProps), and JSON.stringify drops
  // functions — an object ref would land the (circular) effect instance in
  // that stringify. drei's DepthOfField is forwardRef onto its <primitive>, so
  // this is the effect itself. patchDofDepth is idempotent and never throws.
  const setDof = useCallback((o) => {
    if (o) patchDofDepth(o);
    // R24 C (DEPTH_FIX): publish the live effect so verify-depth-roundtrip's
    // gate (0b) reads a HANDLE rather than inferring one from a pixel. Same
    // dev-only park-handle idiom as the probe itself; the branch is statically
    // false in a production build, so nothing is written there.
    if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
      window.__flyDof = o ?? null;
    }
  }, []);

  // ---- Round 19 (E SLIPSTREAM): speed lines -----------------------------
  // HIGH TIER ONLY, and that is a §1 decision-2 constraint rather than taste:
  // every R19 visual spend is high-tier-gated and medium/low must stay
  // byte-identical to R18 (phones are capped at medium). Style-agnostic —
  // Neon flies at the same 750 m/s and needs the same cue — because the effect
  // adds no draw either way. `__flySpeedLines.setMount(false)` is verify-feel's
  // A/B leg: it UNMOUNTS the primitive, so the composer rebuilds the merged
  // program without it and the cruise comparison is against a genuinely
  // absent effect, not merely a zeroed one.
  const [speedMountPin, setSpeedMountPin] = useState(true);
  const speedLines = useMemo(() => new SpeedLinesEffect(), []);
  const speedOn = SPEED_FEEL.enabled && qualityTier === 'high' && speedMountPin;
  const speedTimeRef = useRef(0);
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development' || typeof window === 'undefined') return;
    window.__flySpeedLines = {
      setMount: (v) => setSpeedMountPin(!!v),
      get: () => speedLines.getFeel(),
    };
    return () => {
      if (window.__flySpeedLines) delete window.__flySpeedLines;
    };
  }, [speedLines]);
  // The feed. Priority 0: after FlyScene's -50 publish (so flight state is
  // this frame's), before the composer's priority-1 render. Pure arithmetic +
  // uniform writes — nothing here reaches React or the store.
  useFrame((_, delta) => {
    if (!speedOn) return;
    const flight = runtime?.flight;
    if (!flight) return;
    const dt = Math.min(delta, 0.05);
    speedTimeRef.current += dt;
    const F = flight.cfg ?? FLIGHT;
    const speedFrac = Math.min(1, flight.speed / F.speeds.boost);
    // EXACTLY 0 at and below onFrac — cruise is 0.24 against a 0.55 gate, so
    // this is a literal zero and the shader's early-out fires.
    const strength = speedFeelStrength(speedFrac, SPEED_FEEL);
    const agl = Number.isFinite(flight.agl) ? Math.max(0, flight.agl) : Infinity;
    const band = SPEED_FEEL.groundRush.aglBandM;
    // Ground rush: the low band multiplies the smear, because near the deck the
    // same airspeed sweeps far more angular content past the eye.
    const rush =
      agl < band ? SPEED_FEEL.groundRush.boost * (1 - agl / band) * (strength > 0 ? 1 : 0) : 0;
    speedLines.setFeel({
      strength,
      time: speedTimeRef.current,
      rush,
      haze: strength > 0 && flight.boosting ? SPEED_FEEL.heatHaze.strength : 0,
      smearUv: SPEED_FEEL.smear.maxUv,
      lines: SPEED_FEEL.streaks.lines,
      streakGain: SPEED_FEEL.streaks.gain,
      scroll: SPEED_FEEL.streaks.scrollHz,
      r0: SPEED_FEEL.radius.r0,
      r1: SPEED_FEEL.radius.r1,
      speedFrac,
      aglM: agl,
    });
  });
  // A tier drop or a flag flip must not leave the last armed frame's strength
  // sitting in the uniform.
  useEffect(() => {
    if (!speedOn) speedLines.clearFeel();
  }, [speedOn, speedLines]);
  // Drive the balance from runtime.sun.frac on a discrete cadence (never per
  // frame; runtime.sun is only published in satellite by FlyScene's day cycle).
  useEffect(() => {
    if (!sat || !runtime) return;
    const g = SKY.grade;
    const apply = () => {
      const frac = runtime.sun?.frac ?? 1;
      let bal;
      if (frac >= g.goldenFrac) {
        const t = (frac - g.goldenFrac) / (1 - g.goldenFrac); // golden→noon
        bal = [
          lerp(g.warm[0], g.neutral[0], t),
          lerp(g.warm[1], g.neutral[1], t),
          lerp(g.warm[2], g.neutral[2], t),
        ];
      } else {
        const t = frac / g.goldenFrac; // night→golden
        bal = [
          lerp(g.cool[0], g.warm[0], t),
          lerp(g.cool[1], g.warm[1], t),
          lerp(g.cool[2], g.warm[2], t),
        ];
      }
      const atmosphere = satelliteVisualsOn('atmosphere') ? resolveSatelliteAtmosphere(runtime.sun, runtime.weather?.wx) : null;
      // R25 C: Enhanced moves the exposure PRE-curve (the aerial pass), so the
      // grade keeps only the tint. Classic: the R19 balance, unchanged.
      if (atmosphere) bal = r25On(R25_SKY, 'exposure') ? atmosphere.balanceTint : atmosphere.balance;
      whiteBalance.setBalance(bal[0], bal[1], bal[2]);
      // Round 16: the night bloom rides this SAME 5s cadence — no new timer,
      // no new state, and it reads the frac that was just resolved.
      bloomFracRef.current = frac;
      if (bloomRef.current) {
        applyBloom(bloomRef.current, frac);
        if (atmosphere) { bloomRef.current.intensity = atmosphere.bloomIntensity; bloomRef.current.luminanceMaterial.threshold = atmosphere.bloomThreshold; }
      }
      if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
        (window.__flyStats ??= {}).gradeBalance = bal.map((v) => +v.toFixed(3));
        window.__flyStats.gradeFrac = +frac.toFixed(3);
      }
    };
    apply();
    const id = setInterval(apply, 5000);
    return () => clearInterval(id);
    // `visuals` (R25): a profile toggle re-applies at once instead of waiting
    // out the 5 s cadence with the exposure counted twice.
  }, [sat, runtime, whiteBalance, visuals]);

  // ---- ROUND 22 (D "DEPTH"): N8AO ---------------------------------------
  // Satellite + HIGH tier only. Construction allocates six render targets and
  // compiles four fullscreen programs, so it is a DISCRETE transition behind
  // React state — never a per-frame decision (the __flySatShadow precedent).
  // `depthSubOn` folds the constant, the `__flyDepthPin` fleet pin and the
  // `__flyDepthArm` un-pinner; `aoPinNonce` exists so the dev handle can force
  // a re-evaluation the moment a harness writes the arm global.
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const [aoNonce, setAoNonce] = useState(0);
  const [aoPass, setAoPass] = useState(null);
  const aoRef = useRef(null);
  useEffect(() => {
    runtime.aoPass = aoPass;
    return () => { if (runtime.aoPass === aoPass) runtime.aoPass = null; };
  }, [runtime, aoPass]);
  // NOTE the absent tier term: creation is gated on style + flag only. The
  // CHAIN membership is tier-gated inside buildPassList, so at medium/low the
  // pass costs nothing but its materials stay alive and its programs stay
  // refcounted — the prewarm.js "a retained warm pass is what keeps a program
  // refcounted" finding, applied to a pass the warm cannot reach.
  const aoWanted = sat && depthSubOn('n8ao') && aoNonce >= 0 && !isMobileGraphicsClass();
  useEffect(() => {
    if (!aoWanted) {
      if (aoRef.current) {
        disposeN8AOPass(aoRef.current);
        aoRef.current = null;
        setAoPass(null);
      }
      return;
    }
    if (aoRef.current) return;
    let live = true;
    const size = gl.getDrawingBufferSize(new Vector2());
    const p = createN8AOPass({ gl, scene, camera, cfg: DEPTH_PASS.n8ao, size });
    aoRef.current = p;
    setAoPass(p);
    if (DEPTH_PASS.n8ao.selfWarm) {
      warmN8AOPass(gl, p).catch(() => {
        // a missed warm is a stutter, never a broken frame
      });
    }
    return () => {
      live = false;
      void live;
    };
  }, [aoWanted, gl, scene, camera, aoNonce]);
  // Unmount teardown — the effect above only disposes on a WANT transition.
  useEffect(
    () => () => {
      if (aoRef.current) {
        disposeN8AOPass(aoRef.current);
        aoRef.current = null;
      }
    },
    []
  );
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development' || typeof window === 'undefined') return;
    window.__flyN8AO = {
      // The A/B legs. `arm` writes the global depth-pass override and bumps the
      // nonce so this component re-resolves on the very next commit.
      set: (v) => {
        if (v == null) delete window.__flyDepthArm;
        else window.__flyDepthArm = v ? 1 : 0;
        setAoNonce((n) => n + 1);
      },
      // Re-resolve without touching the master arm — E's per-feature legs and
      // scripts/r22-d-capture.js write __flyDepthSub directly and then ask this
      // component to re-read it.
      refresh: () => setAoNonce((n) => n + 1),
      get: () => ({ ...getN8AOState(), wanted: !!aoRef.current }),
      probes: (o) => setN8AOProbes(aoRef.current, o),
      pass: () => aoRef.current,
    };
    return () => {
      if (window.__flyN8AO) delete window.__flyN8AO;
    };
  }, []);

  // ROUND 21 (S2): the child list, keyed on the DISCRETE inputs only. Every
  // value the chain reads is either one of these five or a module constant, so
  // a re-render that changes none of them (a DPR state step, a store selector
  // tick, a parent re-render) reuses this exact array — and FlyEffectComposer's
  // pass-list diff then does nothing at all. `runtime` is deliberately NOT a
  // dependency: it is a stable mutable handle, never a render input.
  const children = useMemo(
    () =>
      buildPassList(mapStyle, qualityTier, {
        toneName,
        r25Aerial,
        speedMount: speedMountPin,
        setBloom,
        setDof,
        speedLines,
        aerial,
        whiteBalance,
        hdrGrade,
        filmGrade,
        smaa,
        n8ao: aoPass,
        clouds,
        overlay,
        owLight,
        owAerial,
        owTone,
        owTaa,
      }).map((p) => p.el()),
    [
      mapStyle,
      qualityTier,
      toneName,
      r25Aerial,
      speedMountPin,
      setBloom,
      setDof,
      speedLines,
      aerial,
      whiteBalance,
      hdrGrade,
      filmGrade,
      smaa,
      aoPass,
      clouds,
      overlay,
      owLight,
      owAerial,
      owTone,
      owTaa,
    ]
  );

  return (
    <FlyEffectComposer multisampling={0}>{children}</FlyEffectComposer>
  );
})
