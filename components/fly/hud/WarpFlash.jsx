'use client';
/* eslint-disable react-hooks/set-state-in-effect -- A warp epoch is an external simulation event; its effect starts the overlay animation and subscribes to readiness. */

import { useEffect, useRef, useState } from 'react';
import { ARRIVAL_GATE, WARP } from '@/lib/fly/fly-constants';
import { createArrival } from '@/lib/fly/cloud-arrival';
import { CLOUD_ARRIVAL_ON } from '@/lib/fly/launch-pass';
import { LoadingScene } from '@/components/LaunchScreen';
import { Impatient, Passage } from '@/components/fly/finish/screens/Passage';
import { FINISH_SCREENS_ON } from '@/lib/fly/finish-line';
import { LoadingChoices } from './LoadingStatus';
import { arrivalOn, arrivalTerms, markReveal } from '@/lib/fly/settle';
import { useFlyStore } from '@/stores/fly-store';
import { beyondTheFence, flightSurfaceReady, worldReadiness, retryWorldContent } from '@/lib/fly/world-readiness';
import { viewOf } from '@/lib/fly/finish/pace/arrivals';
import { holdCapMs } from '@/lib/fly/load-guard';
import { LIVING_EARTH } from '@/lib/fly/living-earth';
// ONE REVEAL (FLY_HORIZON_FILL.md second round, stream L): the final-picture gate.
import { oneRevealOn, ONE_REVEAL_ACTIVE } from '@/lib/fly/one-reveal';
import { releaseArrival, makeHoldClock, missingTerms, progressSig, revealTerms, stepHold, warpDecision, TERM_CAPTIONS } from '@/lib/fly/one-reveal-gate';
import { noteHold, publishOneReveal, revealArea, setRevealCovered } from '@/lib/fly/one-reveal-state';
import { REVEAL_DEPS, termsRecord } from '@/lib/fly/one-reveal-deps';

import { geometryReady, colourFraction } from '@/lib/fly/cloud-arrival';
import { isPhoneClass } from '@/lib/fly/device-class';
import { PHOTO_LIGHT_ON } from '@/lib/fly/photo-flags';
import { ArrivalMap } from './atlas/ArrivalMap';
import { DESTINATIONS } from '@/lib/fly/destinations';
import { stillFor } from '@/lib/fly/stills-manifest.mjs';
const REVEAL_GATE = oneRevealOn('gate');
const CLOUD = CLOUD_ARRIVAL_ON && REVEAL_GATE && !PHOTO_LIGHT_ON;

// On the title the window shade owns every stage warp's transition (the tour,
// a hangar pick), so the overlay keeps its readiness hold and bookkeeping but
// draws nothing while the title is up.

/**
 * Warp arrival treatment, keyed on fly-store.warpEpoch.
 *
 * Local warps (target warp / short hop): the original 900ms white flash +
 * ring + "WARP" stamp. Pure DOM/CSS — nothing per-frame.
 *
 * Far warps (round 6, warpKind 'far'): streak → hold → reveal. The hold
 * keeps an ink overlay up while the destination streams in, polling world
 * readiness at 4Hz (toy chunk counts via runtime.toyStats, tile downloads
 * via runtime.engine.downloading in the raster styles), bounded by
 * WARP.far.holdMinMs/holdMaxMs so a slow network can never trap the
 * player. The destination name and progress share the static boot cover.
 */
export function WarpFlash({ runtime }) {
  const warpEpoch = useFlyStore((s) => s.warpEpoch);
  // FINISH_SCREENS: a new place for the hall opens behind its doors; the way to a lounge has the Earth, wherever it begins.
  const titleUp = useFlyStore((s) => (FINISH_SCREENS_ON ? !s.airportWatch && s.screen !== 'flight' : s.screen === 'title'));
  const satellite = useFlyStore(s => s.mapStyle === 'satellite');
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState(null); // 'flash' | 'streak' | 'hold' | 'reveal'
  const [help,setHelp]=useState(null);
  const [revealWait,setRevealWait]=useState(null); // ONE REVEAL: the gate term the hold waits on
  // GATE TO GATE: the kind of the warp on screen ('airport' draws the calm airport card).
  const [shownKind,setShownKind]=useState(null);
  const reducedEntry=useRef(false);
  const runtimeRef = useRef(runtime);
  useEffect(()=>{runtimeRef.current=runtime;},[runtime]);

  useEffect(() => {
    if (warpEpoch === 0) return undefined;
    // A fade callback from the last warp must only hold the old veil.
    if (CLOUD_ARRIVAL_ON) runtimeRef.current.arrival = createArrival(runtimeRef.current);
    const kind = useFlyStore.getState().warpKind;
    if (kind === 'golden') return undefined; // AIRCRAFT: a jump behind golden snow (finish/aircraft/sleigh-rush.js), not behind the curtain
    let cancelled = false;
    const timers = [];
    const t0 = performance.now();
    if(useFlyStore.getState().mapStyle==='satellite'){
      reducedEntry.current=false;setHelp(null);setShownKind(kind);setStage('streak');setProgress(0);
      const rt=runtimeRef.current;rt.worldLoading=true;
      const state = useFlyStore.getState();
      const cloud = CLOUD && state.screen === 'flight' && kind === 'far' && state.visuals === 'enhanced' && !rt.airportWatch?.active;
      if (CLOUD) {
        rt.arrival.veil = 0;
        rt.director?.cancelBeats();
      }
      // LOAD_GUARD: a hard limit on the hold; past it the world is revealed
      // and the remaining detail keeps streaming (null = legacy, uncapped).
      const capMs=holdCapMs('warp');
      let readySince=null,helpSince=t0,revealTimer;
      // ONE REVEAL: the curtain is up; the instrument runs in both arms.
      setRevealCovered(true);publishOneReveal();setRevealWait(null);
      const revealClock=makeHoldClock('warp',t0);
      const poll=setInterval(()=>{
        if(cancelled)return;
        const now=performance.now(),content=worldReadiness(rt,now-t0);
        rt.worldReadiness=content;
        if(now-t0>WARP.flashMs)setStage('hold');
        // ONE REVEAL: gate off, `ready` and the release are HEAD's verbatim
        // (warpDecision; scripts/verify-one-reveal.mjs); gate on, the final
        // picture is the ready test and the cap extends only while something advances.
        const terms=revealTerms(rt,revealArea(rt.flight),REVEAL_DEPS,{nowMs:now}),termsMissing=missingTerms(terms).filter(k=>!beyondTheFence(rt,k,now-t0));
        const revealStep=stepHold(revealClock,{nowMs:now,capMs,baseReady:content.ready,termsReady:!termsMissing.length,sig:progressSig(content,terms),advancing:terms.advancing,missing:REVEAL_GATE?[...content.blocking,...termsMissing]:content.blocking});
        const ready=cloud ? geometryReady(content, terms) : REVEAL_GATE ? revealStep.finalReady : content.ready;
        const fraction = cloud ? .8 * content.progress + .2 * colourFraction(terms) : content.progress;
        const pct = Math.min(99, Math.round(fraction * 100));
        setProgress(previous => Math.max(previous, pct));
        if(REVEAL_GATE)setRevealWait(content.ready&&termsMissing.length?termsMissing[0]:null);
        if(ready){readySince??=now;}else readySince=null;
        if(now-helpSince>=LIVING_EARTH.loadingHelpMs)setHelp(!flightSurfaceReady(rt) ? 'hold' : !content.ready);
        rt.arrivalStats={kind,epoch:warpEpoch,gateArmed:true,holdStartAt:t0,holdCapMs:capMs,terms:content,revealAt:null};
        const {settled,capped}=warpDecision(REVEAL_GATE,{readySinceMs:readySince,nowMs:now,elapsedMs:now-t0,flashMs:WARP.flashMs,capMs,reduced:reducedEntry.current,step:revealStep});
        if((settled||reducedEntry.current||capped)&&flightSurfaceReady(rt)&&(reducedEntry.current||!rt.arrivals?.musts(viewOf(rt),now-t0).length)){
          noteHold({kind:'warp',warpKind:kind,gate:REVEAL_GATE,holdMs:Math.round(now-t0),capMs,ceilingMs:ONE_REVEAL_ACTIVE.revealHold?.ceilingMs?.warp??null,
            released:reducedEntry.current?'explicit-reduced':capped?(REVEAL_GATE?revealStep.reason:'time-cap'):cloud&&termsMissing.length?'geometry':REVEAL_GATE?'final':'content',
            extendedMs:Math.round(revealClock.extendedMs),heldMs:Object.fromEntries(Object.entries(revealClock.held).map(([k,v])=>[k,Math.round(v)])),
            finalAtMs:revealClock.finalAtMs==null?null:Math.round(revealClock.finalAtMs-t0),missingAtReveal:[...content.missing,...termsMissing],terms:termsRecord(terms)});
          releaseArrival(rt, 'warp', terms, REVEAL_DEPS, now, cloud && settled && !reducedEntry.current, isPhoneClass());
          publishOneReveal();setRevealWait(null);
          // ONE REVEAL: a hold run out only by a late final-picture term, with the
          // base world ready, is not a degraded arrival (gate off: always false).
          const lateTermOnly=REVEAL_GATE&&capped&&!reducedEntry.current&&content.ready===true;
          if(reducedEntry.current||(capped&&!lateTermOnly)){
            const reason=reducedEntry.current?'explicit-reduced':'time-cap';
            rt.terrainPrewarm?.bypass(reason);rt.loungeRoom?.bypassWarm?.(reason);rt.prewarm?.bypassWorldProfiles?.(reason);
          }
          clearInterval(poll);rt.worldLoading=false;rt.worldDegraded=reducedEntry.current||(capped&&!lateTermOnly);
          rt.arrivalStats={...rt.arrivalStats,revealAt:now,holdMs:Math.round(now-t0),reason:reducedEntry.current?'explicit-reduced':capped?'time-cap':content.deferred.length?'background-detail':'content'};
          window.__flyWorldStatus={degraded:rt.worldDegraded,capped,missing:content.missing};
          (window.__flyStats??={}).warpGate=rt.arrivalStats;
          markReveal('warp');setStage('reveal');setHelp(null);
          revealTimer=setTimeout(()=>!cancelled&&setStage(null),WARP.far.revealMs);
        }
      },250);
      return () => {
        cancelled=true;clearInterval(poll);clearTimeout(revealTimer);rt.worldLoading=false;setRevealCovered(false);
        if (CLOUD) { rt.arrival.veil=0; rt.arrival.advance=null; }
      };
    }
    const gate = arrivalOn();
    // R22 (B ↔ E CONTRACT): `runtime.arrivalStats` tells a gate WHICH cap is in
    // force for THIS warp before it judges the hold — without it a correct
    // 6500 ms content-held reveal is indistinguishable from a runaway one, and
    // verify-arrival would call the fix a failure. `undefined` (never
    // published, or gateArmed false) = the legacy 3500 ms world.
    const stats = (row) => {
      if (!runtimeRef.current) return;
      runtimeRef.current.arrivalStats = {
        gateArmed: gate,
        kind,
        epoch: warpEpoch,
        holdStartAt: t0,
        revealAt: null,
        reason: null,
        ...row,
      };
    };
    /** The ledger row this warp writes, read by verify-arrival and the soak. */
    const note = (row) => {
      const holdMs = Math.round(performance.now() - t0);
      stats({
        holdCapMs: row.holdMax ?? row.capMs ?? null,
        revealAt: performance.now(),
        holdMs,
        reason: row.reason ?? (row.capped ? 'cap' : 'content'),
        terms: row.terms ?? null,
      });
      if (typeof window === 'undefined') return;
      (window.__flyStats ??= {}).warpGate = {
        kind,
        epoch: warpEpoch,
        gate,
        holdMs,
        ...row,
      };
    };
    if (kind !== 'far') {
      setStage('flash');
      // ROUND 22 (B SETTLE) — LOCAL WARPS GOT NO POLL AT ALL. A 900 ms flash,
      // then whatever the tile tree happened to have. That is fine for a
      // 5 km target hop and wrong for a 90 km one, which is still 'local'.
      //
      // The hold is BOUNDED and CONDITIONAL: it arms only when the camera's
      // resident leaf is more than `localHoldDeficit` zoom levels short of
      // what the LOD math wants (i.e. the ground really is coarse), and it can
      // never exceed localHold.maxMs. With no terraStats (A not merged, toy
      // style, flag off) the deficit is unknowable and this is the R21 flash,
      // to the millisecond.
      const L = ARRIVAL_GATE.localHold;
      const deficitOf = () => {
        const ts = runtimeRef.current?.terraStats;
        if (!ts || !Number.isFinite(ts.camTileZ) || !Number.isFinite(ts.targetZ)) return null;
        return ts.targetZ - ts.camTileZ;
      };
      // W3 FIX (verify-arrival 9b was RED: deficit 3 revealed with a 0 ms
      // hold). TWO defects, both in this branch, both found by E's instrument:
      //
      //  (i)  THE DEFICIT WAS SAMPLED AT WARP DISPATCH. At that instant
      //       `terraStats.camTileZ` is still the leaf under the DEPARTURE
      //       pose — the camera has been teleported but the quadtree has not
      //       re-evaluated and the stats publish at 2 Hz — so the deficit read
      //       ~0 and the hold could never arm. The destination's coarseness
      //       only becomes a fact after the flash, which is exactly where E
      //       measures it (camTileZ before vs after). So the deficit is now
      //       evaluated AT FLASH-END and re-polled, never at dispatch.
      //  (ii) THE HOLD HAD NO OBSERVABLE STAGE. The local branch renders the
      //       flash markup, which carries no `data-testid="warp-hold"` — so a
      //       hold of any length measured 0 ms, because E's trace (and the
      //       player) had nothing to see. The extension now renders a real,
      //       brief veil carrying the testid and `data-stage="hold"`.
      //
      // THE 250 ms CONTRACT: verify-warp-arrival asserts `local warp → plain
      // flash (no hold)` sampled 250 ms after the click, and that gate is
      // FROZEN. The extension begins at WARP.flashMs (900 ms) and the flash
      // stage is left exactly as it was, testid and all — so the common case
      // (deficit <= localHoldDeficit, or no terraStats at all) is the R21
      // 900 ms flash to the millisecond, and the frozen gate never sees a
      // hold because at 250 ms there is none to see.
      const endFlash = () => {
        if (cancelled) return;
        // `gate &&` is load-bearing, not defensive: without it the hold arms
        // with ARRIVAL_GATE disabled, which breaks the block's flag-off
        // byte-identity contract. (Caught by the control arm of
        // scripts/r22-b-localwarp.js holding 1468 ms with the flag off.)
        const d = gate ? deficitOf() : null;
        if (d == null || d <= L.localHoldDeficit) {
          markReveal('warp');
          // `terraSeen` makes the no-hold case SELF-DESCRIBING: a gate that
          // finds holdMs 0 needs to know whether the deficit was genuinely
          // small (feature working) or unknowable because A's terraStats was
          // absent (fleet pin / TERRA off ⇒ the documented legacy path). Those
          // are opposite verdicts and they looked identical before.
          note({
            localHeld: false,
            deficit: d,
            terraSeen: !!runtimeRef.current?.terraStats,
            reason: d == null ? 'no-deficit-signal' : 'flash',
          });
          setStage(null);
          return;
        }
        // Genuinely coarse ground: a bounded veil while it sharpens.
        setStage('localhold');
        stats({ holdCapMs: WARP.flashMs + L.maxMs, deficit: d });
        const poll = setInterval(() => {
          const el = performance.now() - t0;
          const dd = deficitOf();
          const capped = el >= WARP.flashMs + L.maxMs;
          if (!((dd != null && dd <= L.localHoldDeficit) || capped)) return;
          clearInterval(poll);
          if (cancelled) return;
          markReveal('warp');
          note({ localHeld: true, deficit: dd, capped, reason: capped ? 'cap' : 'content' });
          setStage(null);
        }, 120);
        timers.push({ _i: poll });
      };
      stats({ holdCapMs: WARP.flashMs }); // armed; raised if the extension fires
      timers.push(setTimeout(endFlash, WARP.flashMs));
    } else {
      setStage('streak');
      timers.push(setTimeout(() => !cancelled && setStage('hold'), WARP.flashMs));
      // R22 SANCTIONED (plan §5.1): WARP.far.holdMaxMs 3500 → 6500, consumed
      // ONLY through ARRIVAL_GATE.holdMaxMs and only with the flag on. The
      // WARP block itself is untouched, and the TIME CAP ALWAYS WINS — a slow
      // network can never trap the player behind the overlay (the R6 charter).
      const holdMax = gate ? ARRIVAL_GATE.holdMaxMs : WARP.far.holdMaxMs;
      stats({ holdCapMs: holdMax }); // armed, in flight — readable DURING the hold
      const poll = setInterval(() => {
        const el = performance.now() - t0;
        if (el < WARP.far.holdMinMs) return;
        const rt = runtimeRef.current;
        const ts = rt?.toyStats;
        let ready;
        let terms = null;
        if (ts) {
          // TOY is unchanged: its chunk counts ARE a content test already.
          ready =
            ts.ready >= WARP.far.readyChunks ||
            (ts.chunks > 0 && ts.ready / ts.chunks >= WARP.far.readyFrac);
        } else if (gate) {
          // SATELLITE, "hold until sharp" (user decision 2026-08-07). The old
          // test was `engine.downloading < 3` — an INSTANTANEOUS in-flight
          // count with no content in it at all, which is why an FL300 warp to
          // Dublin revealed low-zoom ground: at that moment nothing was
          // downloading because nothing had been ASKED for yet.
          const aglM = Math.max(0, (rt?.geo?.z ?? 0) - (rt?.groundElevVis ?? 0));
          terms = arrivalTerms(rt, aglM);
          ready = terms.ready;
        } else {
          ready = (rt?.engine?.downloading ?? 0) < WARP.far.readyDownloads;
        }
        const capped = el >= holdMax;
        if (ready || capped) {
          clearInterval(poll);
          if (cancelled) return;
          markReveal('warp');
          note({ capped, ready, terms, holdMax });
          setStage('reveal');
          timers.push(setTimeout(() => !cancelled && setStage(null), WARP.far.revealMs));
        }
      }, 250);
      timers.push({ _i: poll });
    }
    return () => {
      cancelled = true;
      for (const t of timers) (t?._i != null ? clearInterval(t._i) : clearTimeout(t));
    };
  }, [warpEpoch]);

  if (!stage || titleUp) return null;

  if (stage === 'flash') {
    return (
      <div key={warpEpoch} className="pointer-events-none absolute inset-0 z-30">
        <style>{`
          @keyframes fly-warp-flash {
            0% { opacity: 1; }
            55% { opacity: 0.55; }
            100% { opacity: 0; }
          }
          @keyframes fly-warp-ring {
            0% { transform: translate(-50%, -50%) scale(0.05); opacity: 0.9; }
            100% { transform: translate(-50%, -50%) scale(3.2); opacity: 0; }
          }
          @keyframes fly-warp-text {
            0% { transform: translate(-50%, -50%) scale(1.6); opacity: 0; letter-spacing: 1.2em; }
            25% { opacity: 1; }
            100% { transform: translate(-50%, -50%) scale(0.9); opacity: 0; letter-spacing: 0.4em; }
          }
        `}</style>
        <div
          className="absolute inset-0"
          style={{
            background: 'radial-gradient(circle at 50% 50%, rgba(255,255,255,0.95) 0%, rgba(199,222,255,0.65) 35%, rgba(120,170,255,0.15) 70%, transparent 100%)',
            animation: `fly-warp-flash ${WARP.flashMs}ms ease-out forwards`,
          }}
        />
        <div
          className="absolute left-1/2 top-1/2 h-64 w-64 rounded-full border-2 border-white/80 phone:h-[min(16rem,60vw)] phone:w-[min(16rem,60vw)]"
          style={{ animation: `fly-warp-ring ${WARP.flashMs}ms cubic-bezier(0.16, 1, 0.3, 1) forwards` }}
        />
        <div
          className="fly-display-lg absolute left-1/2 top-1/2 max-w-[92vw] font-mono font-bold uppercase text-white"
          style={{ animation: `fly-warp-text ${WARP.flashMs}ms ease-out forwards` }}
        >
          Warp
        </div>
      </div>
    );
  }

  // --- local warp: the bounded post-flash veil (R22 W3) -------------------
  // Deliberately NOT the far-warp ink curtain: a short hop that blacked the
  // screen out would be a worse experience than the blur it is hiding. This is
  // the tail of the flash held at a low constant value for at most
  // localHold.maxMs, which is enough to keep a 3-levels-coarse ground off the
  // screen while it sharpens and little enough to read as the flash settling.
  // It carries the warp-hold testid so the hold is MEASURABLE — the 9b defect
  // was as much "no instrument" as "no hold".
  if (stage === 'localhold') {
    return (
      <div
        key={warpEpoch}
        className="pointer-events-none absolute inset-0 z-30"
        data-testid="warp-hold"
        data-stage="hold"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(255,255,255,0.42) 0%, rgba(199,222,255,0.28) 40%, rgba(120,170,255,0.08) 75%, transparent 100%)',
          transition: 'opacity 220ms ease-out',
        }}
      />
    );
  }

  const airport = shownKind === 'airport' ? runtime?.operations?.airport : null;
  const arrival = useFlyStore.getState().arrival;
  const geo = runtime?.geo;
  const stop = CLOUD && geo && DESTINATIONS.find(d => Math.abs(d.lat-geo.y)<.08 && Math.abs(d.lon-geo.x)<.08);
  const destination = airport?.name ?? (FINISH_SCREENS_ON && runtime?.airportWatch?.active ? runtime.airportWatch.airport?.name : null) ?? (CLOUD && stop ? stop.name : arrival?.name);
  const still = stop ? stillFor(stop.id, Math.asin(runtime.sun?.sinEl ?? 0) * 180 / Math.PI) : null;
  const backdrop = CLOUD && !still && geo ? <ArrivalMap lat={geo.y} lon={geo.x} /> : undefined;
  const revealing = stage === 'reveal';
  // FINISH_SCREENS: the curtain is the Earth itself, turning to the place. No card, no percent.
  if (FINISH_SCREENS_ON) {
    return (
      <Passage key={warpEpoch} runtime={runtime} epoch={warpEpoch} stage={stage} name={destination}>
        {help && !revealing && (
          <Impatient held={help === 'hold'} retry={() => { retryWorldContent(runtimeRef.current); setHelp(false); }}
            reduced={() => { reducedEntry.current = true; }} />
        )}
      </Passage>
    );
  }
  const caption = revealing ? 'Arrived' : revealWait ? TERM_CAPTIONS[revealWait]
    : airport ? 'Preparing the field' : 'Loading scenery';

  return (
    <div key={warpEpoch} className="arrival-cover" data-testid="warp-hold" data-stage={stage}
      data-kind={shownKind === 'airport' ? 'airport' : undefined}
      style={{ transitionDuration: WARP.far.revealMs + 'ms' }}>
      <LoadingScene name={destination ?? 'Flight path'} still={still} backdrop={backdrop}
        aircraftId={useFlyStore.getState().aircraftId} seed={stop ? 'here:' + stop.id : destination}>
        <div className="loading-name">{destination ? <><small>Flying to</small>{destination}</> : 'Preparing your flight'}</div>
        <div className="loading-status">
          <div className="loading-caption">
            <span role="status">{airport?.ident && `${airport.ident} · `}{caption}</span>
            {satellite && <span>{revealing ? 100 : progress}%</span>}
          </div>
          <progress aria-label="Scenery loading" max="100" value={satellite ? (revealing ? 100 : progress) : undefined} />
          {help && !revealing && (
            <LoadingChoices hold={help === 'hold'} retry={() => { retryWorldContent(runtimeRef.current); setHelp(false); }}
              reduced={() => { reducedEntry.current = true; }} />
          )}
        </div>
      </LoadingScene>
    </div>
  );
}
