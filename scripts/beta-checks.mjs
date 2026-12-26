import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import paths from './beta-paths.cjs';
const groups={
  source:['verify-import-integrity.mjs','verify-true-earth-flags.mjs','verify-finish-line.mjs','verify-r25-front-door.mjs','verify-attribution.mjs','verify-provider-adapters.mjs'],
  gameplay:['verify-production-flight.mjs','verify-jet-motion.mjs','verify-jet-demo.mjs','verify-fleet-fidelity.mjs','verify-aircraft-effects.mjs','verify-water-wake.mjs','verify-water-physics.mjs','verify-airport-audio.mjs','verify-runway-catalog.mjs','verify-scenic-controls.mjs',
    'verify-first-flight.mjs','verify-laptop-controls.mjs','verify-f35-handling.mjs','verify-flight-feel.mjs','verify-explorer.mjs','verify-flight-operations.mjs','verify-operations-disclosure.mjs','verify-adventures.mjs','verify-adventure-runtime.mjs','verify-adventure-photo.mjs','verify-adventure-hud.mjs','verify-adventure-guidance.mjs','verify-adventure-flight.mjs','verify-adventure-activities.mjs','verify-scenic-flights.mjs','verify-encounters.mjs','verify-encounter-runtime.mjs','verify-mobile-actions-node.mjs','verify-classify.mjs','verify-warbirds.mjs','verify-ops-golden.mjs','verify-title-cinema.mjs'],
  world:['verify-twilight.mjs','verify-sun-azimuth.mjs','verify-load-guard.mjs','verify-device-tiers.mjs','verify-true-scale.mjs','verify-conditions.mjs','verify-player-surface.mjs','verify-cloud-calm.mjs','verify-raster-retry.mjs','verify-scenery-color.mjs','verify-world-detail.mjs','verify-scenery-depth.mjs','verify-paris-facades.mjs','verify-world-facade-response.mjs','verify-landmark-fidelity.mjs','verify-scenery-flight.mjs','verify-canopy-view.mjs','verify-terrain-forest.mjs','verify-building-approach.mjs','verify-parcel-gap.mjs','verify-relief-backfill.mjs','verify-true-areas.cjs','verify-horizon-fill-data.mjs','verify-horizon-fill-carpet.mjs','verify-horizon-fill-stream.mjs','verify-distant-city.mjs','verify-one-reveal.mjs','verify-flight-cpu.mjs','verify-frame-loop.mjs','verify-stream-pace.mjs','verify-wild-forest.mjs','verify-wild-cover.mjs','verify-vendor-three-tile.mjs'],
  shaders:['verify-imagery-fallback.mjs','verify-standin-lighting.mjs','verify-critical-terrain-prewarm.mjs','verify-selected-prewarm.mjs','verify-f35-cockpit.mjs','verify-composer-preflight.mjs','verify-graphics-governor.mjs','verify-graphics-repair.mjs','verify-hdr-guard.mjs','verify-phys-sky.mjs','verify-look-grade.mjs','verify-look-tier.mjs','verify-look-layers.mjs','verify-living-ground.mjs','verify-ground-lighting.mjs','verify-city-night.mjs','verify-road-light-filter.mjs','verify-night-ground-gpu.mjs','verify-terrain-dfg.mjs','verify-water-wake-gpu.mjs','verify-wild-air.mjs','verify-wild-mood.mjs','verify-wild-city.mjs','verify-wild-terrain.mjs','verify-sky-hold.mjs','verify-finish-textures.mjs'],
};
// Each finish-line area adds scripts/finish/verify-<area>*.mjs; nobody edits this list for it.
groups.finish=readdirSync(new URL('./finish/',import.meta.url)).filter(f=>/^verify-.*\.mjs$/.test(f)).map(f=>`finish/${f}`);
const group=process.argv[2]||'all';
if(group!=='all'&&!groups[group])throw Error('Unknown check group');
const files=group==='all'?Object.values(groups).flat():groups[group];
const { evidence } = paths;
mkdirSync(`${evidence}/finish`,{recursive:true});
const rows=[];
for(const file of files){const started=Date.now();const r=spawnSync(process.execPath,[`scripts/${file}`],{encoding:'utf8',timeout:180000,env:{...process.env,NODE_NO_WARNINGS:'1',...(file==='verify-true-areas.cjs'?{FLY_TILE_FIXTURE:'1'}:{})}});const output=(r.stdout||'')+(r.stderr||'');writeFileSync(`${evidence}/${file}.log`,output);const ok=r.status===0&&!r.error;rows.push({file,ok,ms:Date.now()-started,error:r.error?.message});console.log(`${ok?'PASS':'FAIL'} ${file}`);if(!ok)console.error(output.slice(-5000));}
writeFileSync(`${evidence}/${group}.json`,JSON.stringify({at:new Date().toISOString(),venue:'local automated checks; no human/device acceptance implied',rows},null,2));
if(rows.some(r=>!r.ok))process.exitCode=1;
