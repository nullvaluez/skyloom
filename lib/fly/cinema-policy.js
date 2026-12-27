import { useFlyStore } from '../../stores/fly-store';
import { isMobileGraphicsClass } from './device-class';
import { resolveCinemaProfile, stabilizeAdaptiveShadows } from './cinema-profile';
import { ladderOrderOn } from './device-tiers';
import { benchmarkStart } from './device-policy';

// Enhanced uses the shared HDR environment. Classic and the explicit review
// control retain the prior renderer; hardware budgets still follow the preset.
export const CINEMA_SHIPPING = true;
// Asked some hundred times a picture, and the browser makes the text of the address anew for each: once a picture is enough.
let searchAt=-1,searchText='';
function search(){
  const at=globalThis.document?.timeline?.currentTime??null;
  if(at===null)return window.location.search;
  if(at!==searchAt){searchAt=at;searchText=window.location.search;}
  return searchText;
}
let lastArtSearch=null,artReview=false;
/** Matched review control; ordinary Enhanced flights always use the art pass. */
export function cinemaArtOn(){
  if(typeof window==='undefined')return true;
  if(lastArtSearch!==search()){lastArtSearch=search();artReview=new URLSearchParams(lastArtSearch).get('graphicsReview')==='1';}
  if(process.env.NODE_ENV==='development'||artReview)return window.__flyCinemaArt!==0;
  return true;
}
let lastSearch=null,reviewLook=null;
export function cinemaOn(state=useFlyStore.getState()) {
  if(state.mapStyle!=='satellite'||state.visuals!=='enhanced')return false;
  if(typeof window==='undefined')return CINEMA_SHIPPING;
  if(lastSearch!==search()){
    lastSearch=search();
    const params=new URLSearchParams(lastSearch);
    reviewLook=params.get('graphicsReview')==='1'?params.get('earthLook'):null;
  }
  if(reviewLook==='current')return false;
  if(reviewLook==='cinematic')return true;
  return CINEMA_SHIPPING;
}
let effectiveScale=1;
let effectLevel=0;
// SHIP PASS FRAME (FR-9, PACE_ADAPT): Battery saver's floor under the
// governor's effect level ("30 fps plus the phone-lean profile"). 0 = none,
// which is the only value it takes with PACE_ADAPT off.
let effectFloor=0;
const effectListeners=new Set();
export const subscribeCinemaEffects=(listener)=>{effectListeners.add(listener);return()=>effectListeners.delete(listener);};
export const getCinemaEffectLevel=()=>Math.max(effectLevel,effectFloor);
export function setCinemaEffectLevel(value){
  const next=Math.max(0,Math.min(3,value));if(next===effectLevel)return;
  const before=getCinemaEffectLevel();
  effectLevel=next;if(getCinemaEffectLevel()!==before)for(const listener of effectListeners)listener();
}
export function setCinemaEffectFloor(value){
  const next=Math.max(0,Math.min(3,value|0));if(next===effectFloor)return;
  const before=getCinemaEffectLevel();
  effectFloor=next;if(getCinemaEffectLevel()!==before)for(const listener of effectListeners)listener();
}
export function setCinemaRenderScale(value){effectiveScale=Number.isFinite(value)?value:1;}
export function cinemaRenderScale(){return effectiveScale;}
export function cinemaProfile(tier=useFlyStore.getState().qualityTier) {
  // SHIP PASS FRAME (FR-10, DEVICE_POLICY): a tablet whose benchmark passes
  // takes the desktop medium/high effects profile with the touch UI.
  const phone=isMobileGraphicsClass()&&!benchmarkStart()?.tabletDesktopEffects;
  const preset=useFlyStore.getState().qualityPreset,ordered=ladderOrderOn();
  const profile=resolveCinemaProfile({preset,tier,scale:effectiveScale,phone,effectLevel:getCinemaEffectLevel(),scaleDemotes:!ordered});
  return ordered ? stabilizeAdaptiveShadows(profile,preset,phone) : profile;
}
