/** Presentation budgets. Geographic identities and simulation never depend on these. */
// SHIP PASS FRAME (FR-6): draws / triangles / texture and geometry bytes are
// verdict thresholds from the one budget table (lib/fly/tier-budgets.js).
import { BUDGET_TABLE, budgetBytes } from './tier-budgets';
const budget = (id) => ({ ...budgetBytes(id), draws: BUDGET_TABLE[id].draws, triangles: BUDGET_TABLE[id].triangles });
import { REFERENCE_HIGH } from './fly-constants.js';
import { pinned } from './fly-pins.js';

// Match the desktop 67709352 High pass during comparisons. The normal
// preset and the adaptive ladder, including the phone profiles, stay intact.
export const referenceHigh = pinned(REFERENCE_HIGH, '__flyReferenceHighOverride').enabled;
const profiles = {
  ultra: { name:'ultra', targetFps:60, cloudSteps:96, cloudScale:.5, maxCloudPixels:2073600, shadowSize:2048, cascades:3, shadowRangeM:3000, reflection:[1024,512], materialSize:1024, ...budget('ultra') },
  // The prior lower-profile gates bound textures/draws/triangles, but reported
  // attached geometry separately. Do not invent a new historical geometry cap.
  high: { name:'high', targetFps:60, cloudSteps:64, cloudScale:.375, maxCloudPixels:746496, shadowSize:1024, cascades:2, shadowRangeM:1800, reflection:[640,384], materialSize:512, ...budget('high') },
  medium: { name:'medium', targetFps:60, cloudSteps:32, cloudScale:.3, maxCloudPixels:360000, shadowSize:1024, cascades:1, shadowRangeM:600, reflection:[384,256], materialSize:256, ...budget('medium') },
  phone: { name:'phone', targetFps:60, cloudSteps:32, cloudScale:.3, maxCloudPixels:144000, shadowSize:1024, cascades:1, shadowRangeM:500, reflection:null, materialSize:256, ...budget('phone') },
  low: { name:'low', targetFps:60, cloudSteps:24, cloudScale:.2, maxCloudPixels:120000, shadowSize:512, cascades:0, shadowRangeM:0, reflection:null, materialSize:128, ...budget('low') },
};
if (referenceHigh) Object.assign(profiles.high, {
  cloudSteps:72, cloudScale:.4, maxCloudPixels:1105920, reflection:[768,512],
});
profiles.phone.cloudLightSamples=2;
profiles.low.cloudLightSamples=2;
// A phone at Low renders Low's work but is held to the phone's budget row.
profiles.phoneLow = { ...profiles.low, name:'phone-low', maxCloudPixels:64000, ...budget('phone') };
// Every governor rung must reduce real GPU work. Previously High 0→1 and
// Phone 0→1→2 returned the SAME object and spent entire cooldowns doing nothing.
profiles.highBalanced = { ...profiles.high, name:'high-balanced', cloudSteps:48, cloudScale:.32, maxCloudPixels:512000 };
// Ultra is the desktop default, so its first rung must shed real cost while
// keeping the three cascades (a cascade drop recompiles every lit program and
// DEVICE_TIERS.ladderOrder would otherwise spend render scale first). It
// keeps Ultra's shadows, materials and reflection at half the cloud cost.
profiles.ultraBalanced = { ...profiles.ultra, name:'ultra-balanced', cloudSteps:72, cloudScale:.4, maxCloudPixels:1105920 };
profiles.phoneBalanced = { ...profiles.phone, name:'phone-balanced', cloudSteps:28, cloudScale:.27, maxCloudPixels:112000 };
profiles.phoneEconomy = { ...profiles.phone, name:'phone-economy', cloudSteps:24, cloudScale:.24, maxCloudPixels:88000 };
// Keep the mobile lighting shader and material variant stable while shedding
// atmospheric cost. Removing the final cascade changes every lit program;
// a smaller depth target retains contact/shadow cues without that transition.
profiles.phoneLean = { ...profiles.phoneEconomy, name:'phone-lean', cloudSteps:24, cloudScale:.2, maxCloudPixels:64000, shadowSize:512 };
// The post/cloud tier belongs to the nominal budget. Its choice is
// independent of the number of already-compiled shadow lights we retain.
export const CINEMA_PROFILES = Object.freeze(Object.fromEntries(Object.entries(profiles).map(([k,v])=>[
  k,Object.freeze({...v,effectsTier:v.cascades>=2?'high':v.cascades===1?'medium':'low'})
])));

// A cascade count is compiled into every lit world material. Automatic
// changes can resize the depth targets and fit their coverage in place.
const adaptiveProfiles = [null, new WeakMap(), new WeakMap(), new WeakMap()];
export function stabilizeAdaptiveShadows(profile, preset, phone = false) {
  const ceiling = CINEMA_PROFILES[preset]?.cascades ?? 0;
  // Non-Low phones start with one cascade, including on a High preset.
  // The governor changes qualityTier only; an explicit or startup Low
  // changes the preset too and therefore never allocates a shadow rig.
  const cascades = phone ? Math.min(1, ceiling) : ceiling;
  if (cascades <= profile.cascades) return profile;
  const cache = adaptiveProfiles[cascades];
  let result = cache.get(profile);
  if (!result) {
    const shadowPaused = profile.cascades === 0;
    // Even with the extra lights, the lower rung stays within its nominal
    // depth texel budget. At Low keep valid tiny samplers and stop the passes.
    const shadowSize = shadowPaused ? 64
      : 256 * Math.floor(profile.shadowSize * Math.sqrt(profile.cascades / cascades) / 256);
    result = Object.freeze({ ...profile, cascades, shadowSize, shadowPaused,
      shadowRangeM: shadowPaused ? 160 : profile.shadowRangeM });
    cache.set(profile, result);
  }
  return result;
}

/** Desired preset is a ceiling. All expensive systems consume the SAME effective profile. */
// scaleDemotes (TRUE EARTH, DEVICE_TIERS.ladderOrder): when false, render
// scale no longer demotes the profile. Each demotion drops a shadow cascade and
// recompiles every lit material, so the governor sequences them explicitly
// after render scale is spent. true = the rule as it has always been.
export function resolveCinemaProfile({preset='high', tier='high', scale=1, phone=false,effectLevel=0,scaleDemotes=true}={}) {
  if(tier==='low'||(scaleDemotes&&scale<.8))return phone?CINEMA_PROFILES.phoneLow:CINEMA_PROFILES.low;
  if(effectLevel>=3)return phone?CINEMA_PROFILES.phoneLean:CINEMA_PROFILES.low;
  if(phone){
    if(effectLevel>=2)return CINEMA_PROFILES.phoneEconomy;
    return tier==='medium'||effectLevel>=1 ? CINEMA_PROFILES.phoneBalanced : CINEMA_PROFILES.phone;
  }
  if(tier==='medium'||(scaleDemotes&&scale<.9))return CINEMA_PROFILES.medium;
  if(preset==='ultra')return effectLevel===0?CINEMA_PROFILES.ultra:effectLevel===1?CINEMA_PROFILES.ultraBalanced:CINEMA_PROFILES.highBalanced;
  if(effectLevel>=2)return CINEMA_PROFILES.medium;
  return effectLevel>=1?CINEMA_PROFILES.highBalanced:CINEMA_PROFILES.high;
}
