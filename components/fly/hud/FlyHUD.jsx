'use client';
import { InputController } from '@/lib/fly/input-controller';
import { satelliteVisualsOn } from '@/lib/fly/satellite-visuals';
import { cinematicEarthOn } from '@/lib/fly/cinematic-earth';
import { cinemaOn } from '@/lib/fly/cinema-policy';
import { CinemaReviewDock } from './CinemaReviewDock';
import { CinemaBars, EscortHud } from './EscortHud';
import { FlightInstruments } from './FlightInstruments';
import { cockpitRebuild, pilotSeatSelected } from '@/lib/fly/pilot-seat';
import { livingWorldOn } from '@/lib/fly/living-world';
import { CALM, CALM_CFG } from './calm-hud';
import { CalmHud } from './CalmHud';
import { ultraPaths } from '@/lib/fly/ultra-cpu';


import { useEffect, useRef } from 'react';
import { MPS_TO_KT, M_TO_FT, RAD2DEG } from '@/lib/fly/coords';
import { usePassportStore } from '@/stores/passport-store';
import { useFlyStore } from '@/stores/fly-store';
import { useDeviceLayout } from '@/hooks/use-device-layout';

// LIVING WORLD (FLIGHT_INSTRUMENTS): a page-load decision, like every flag of
// the pass. Off renders exactly the previous HUD (no instruments element, no
// strip attribute); on adds the instruments and lets the Enhanced strip yield
// to them (flight-instruments.css).
const INSTRUMENTS = livingWorldOn('FLIGHT_INSTRUMENTS');
// PLAY PASS (CALM_HUD): with the flag on the instruments are one of three HUD
// modes (CalmHud.jsx). Off, every branch below is the line it always was.
const CLEAN_PLACE_MS = (CALM_CFG.cleanPlaceSec ?? 6) * 1000;

// Keep the accessible strip live without replacing unchanged text nodes.
function updateText(ref, value) {
  const text = String(value);
  if (ref.current && ref.current.textContent !== text) ref.current.textContent = text;
}

/**
 * Flight readouts. DOM text updated at 10Hz from the shared runtime via
 * refs — no React state per tick, no work inside the frame loop.
 */
export function FlyHUD({ runtime }) {
  // Round 8 fix (F5): live tier readout — PerformanceMonitor degrades were
  // invisible outside the pause menu, making "why does it look flat?"
  // undiagnosable mid-flight. Store-subscribed, so it is always current.
  const qualityTier = useFlyStore((s) => s.qualityTier);
  const qualityPreset = useFlyStore((s) => s.qualityPreset);
  const mapStyle = useFlyStore((s) => s.mapStyle);
  const visuals = useFlyStore((s) => s.visuals);
  const cinema = cinematicEarthOn({mapStyle, visuals});
  const newEarth=cinemaOn({mapStyle,visuals});
  const spotting=useFlyStore(s=>s.spotting);
  const quiet = mapStyle === 'satellite' && satelliteVisualsOn('presentation');
  const { isTouch } = useDeviceLayout();
  const hudMode = useFlyStore((s) => s.hudMode);
  const mode = CALM ? hudMode : null;
  const pilotSelected = useFlyStore(pilotSeatSelected);
  const instrumentsUp = !pilotSelected && INSTRUMENTS && (!CALM || mode === 'instruments');
  const modeRef = useRef(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  const placeNameRef = useRef(null);
  const placeDistRef = useRef(null);
  const spdRef = useRef(null);
  const altRef = useRef(null);
  const aglRef = useRef(null);
  const hdgRef = useRef(null);
  const presetRef = useRef(null);
  const poiRef = useRef(null);
  const spotsRef = useRef(null);
  const latRef = useRef(null);
  const lonRef = useRef(null);

  useEffect(() => {
    // CALM: the place line's name and distance live in their own spans (the
    // element's text stays "NAME · 1.6nm W"); a new name eases in.
    const place = { name: null, dist: null, at: -Infinity };
    const group = poiRef.current?.closest('[data-photo-hidden]');
    const id = setInterval(() => {
      const f = runtime.flight;
      if (!f || group?.dataset.photoHidden === '1') return;
      // Live geographic position ("where are we"). runtime.geo is a
      // Vector3(lon, lat, altM) written every 3rd frame by FlyScene; hemisphere
      // letters avoid a stray minus sign reading as "no fix".
      const g = runtime.geo;
      if (g && latRef.current && lonRef.current) {
        updateText(latRef, `${Math.abs(g.y).toFixed(4)}°${g.y >= 0 ? 'N' : 'S'}`);
        updateText(lonRef, `${Math.abs(g.x).toFixed(4)}°${g.x >= 0 ? 'E' : 'W'}`);
      }
      updateText(spdRef, Math.round(f.speed * MPS_TO_KT));
      updateText(altRef, Math.round(f.pos.y * M_TO_FT).toLocaleString());
      updateText(aglRef, Number.isFinite(f.agl) ? Math.round(f.agl * M_TO_FT).toLocaleString() : '—');
      if (hdgRef.current) {
        let deg = Math.round(f.heading * RAD2DEG);
        if (deg < 0) deg += 360;
        updateText(hdgRef, String(deg % 360).padStart(3, '0'));
      }
      if (presetRef.current) {
        const cmd = runtime.input?.read();
        updateText(presetRef, InputController.powerLabel(f, runtime.operations, cmd));
      }
      if (CALM && poiRef.current && placeNameRef.current && placeDistRef.current) {
        const poi = runtime.nearestPoi; // written by PoiLetters at 0.5Hz
        const cut = poi ? poi.indexOf(' · ') : -1;
        const name = poi ? (cut < 0 ? poi : poi.slice(0, cut)) : '';
        const dist = cut < 0 ? '' : poi.slice(cut + 3);
        const now = performance.now();
        if (name !== place.name) {
          place.name = name;
          place.at = now;
          placeNameRef.current.textContent = name;
          if (name && poiRef.current.style.opacity === '1' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
            placeNameRef.current.animate?.([{ opacity: 0, letterSpacing: '0.42em', filter: 'blur(3px)' }, { opacity: 1 }], { duration: 900, easing: 'cubic-bezier(.16,1,.3,1)' });
        }
        if (dist !== place.dist) {
          place.dist = dist;
          placeDistRef.current.textContent = dist;
        }
        const show = !!poi && (modeRef.current !== 'clean' || now - place.at < CLEAN_PLACE_MS);
        poiRef.current.style.opacity = show ? '1' : '0';
      } else if (poiRef.current) {
        const poi = runtime.nearestPoi; // written by PoiLetters at 0.5Hz
        updateText(poiRef, poi ? `${newEarth?'':'◆ '}${poi}` : '');
        poiRef.current.style.opacity = poi ? '1' : '0';
      }
      if (spotsRef.current) {
        // persisted Spotter's Passport — read per tick, never reactive
        updateText(spotsRef, usePassportStore.getState().stats.totalSpotted);
      }
    }, 100);
    return () => clearInterval(id);
  }, [runtime, newEarth]);

  // max-sm: overrides keep desktop pixel-identical while the phone gets a
  // tighter, notch-safe strip (AGL + Spots fold away below 640px).
  //
  // Round 17: every `max-sm:` rule is now MIRRORED by a `phone:` rule rather
  // than replaced. `max-sm:` means "narrow window" and still fires for a
  // narrow desktop; `phone:` means "this is a phone" and is the one that
  // catches LANDSCAPE, where 844px of width sails past the sm breakpoint and
  // the full eight-cell desktop strip used to land on a 390px-tall screen.
  // Landscape squeezes a little further still — height is the scarce axis.
  const cell = 'flex flex-col items-center px-3 max-sm:px-2 phone:px-2 phone-land:px-1.5';
  const label =
    'text-[9px] uppercase tracking-widest text-zinc-400 max-sm:text-[8px] phone:text-[8px]';
  const value =
    'font-mono text-lg leading-6 text-zinc-50 max-sm:text-sm max-sm:leading-5 phone:text-sm phone:leading-5 phone-land:text-[13px]';

  return (
    <>
      <CinemaReviewDock runtime={runtime} />
      {/* steering reference: the cursor's offset from this dot is the command
          (CALM: only in the Instruments mode; the other modes get the fading
          steering cue instead, CalmHud.jsx) */}
      {(!CALM || mode === 'instruments') && <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/60" />}
      {/* LIVING WORLD: tapes, heading scale and the flight-path marker, drawn
          per GL frame (FlightInstruments.jsx). */}
      {instrumentsUp && <FlightInstruments runtime={runtime} />}
      {/* PLAY PASS (CALM_HUD): the dock, the steering cue, calm and the modes. */}
      {CALM && <CalmHud runtime={runtime} mode={mode} isTouch={isTouch} newEarth={newEarth} spotting={spotting} />}

      {/* "Where am I" — nearest airport/city + bearing, video-game style.
          On phones it sits below the notch-safe stats strip. */}
      <div
        ref={poiRef}
        // Round 17: a testid so verify-mobile-layout can prove the toast band
        // does not land on it (it did — caught in a landscape screenshot, not
        // by a gate, which is why the gate now knows about this element).
        data-testid="hud-poi"
        data-deck={pilotSelected && cockpitRebuild() ? '1' : undefined}
        data-cinematic={cinema ? '1' : '0'}
        data-calm={CALM ? mode : undefined}
        className="pointer-events-none absolute left-1/2 top-20 z-10 -translate-x-1/2 font-mono text-xs font-semibold uppercase tracking-[0.2em] text-amber-200/90 transition-opacity duration-500 [text-shadow:0_1px_4px_rgba(0,0,0,0.9)] max-sm:top-[calc(env(safe-area-inset-top)+4.75rem)] phone:top-[calc(env(safe-area-inset-top)+4.75rem)] phone-land:top-[calc(env(safe-area-inset-top)+3.1rem)] phone:w-[92vw] phone:truncate phone:text-center"
      >
        {CALM && (
          <>
            {/* Keep just this changing glyph run on a stable compositor layer.
                The text, inherited shadows, blur keyframes and timing stay live. */}
            <span className="calm-place-name" ref={placeNameRef}
              style={ultraPaths.place && !isTouch ? { willChange: 'filter, opacity, transform' } : undefined} />
            <span className="calm-place-sep"> · </span>
            <span className="calm-place-dist" ref={placeDistRef} />
          </>
        )}
      </div>

      {/* The escort HUD (was the one-line chase chip — testid kept) and the
          cinematic letterbox: the visible payoff of an ESCORT order. */}
      <CinemaBars />
      <EscortHud runtime={runtime} cinematic={cinema} />

      {/* `hud-flat-phone` + a phone opacity bump replace the blur on phones:
          a backdrop-filter over the live GL canvas makes the compositor
          re-read the framebuffer every frame. Desktop keeps blur-sm and
          bg-zinc-950/60 exactly. */}
      {newEarth&&!CALM&&!isTouch&&<button type="button" className="cinema-spotting" aria-pressed={spotting} onClick={()=>useFlyStore.getState().setSpotting(!spotting)}>{spotting?'Spotting · On':'Spotting · Off'}</button>}
      <div data-testid="flight-stats-strip" style={pilotSelected ? {display:'none'} : undefined} data-earth={newEarth?'cinematic':undefined} data-spotting={spotting?'1':'0'} data-cinematic={cinema ? '1' : '0'} data-instruments={instrumentsUp ? '1' : undefined} data-calm={CALM ? mode : undefined} className="hud-flat-phone pointer-events-none absolute left-1/2 top-4 z-10 flex -translate-x-1/2 divide-x divide-zinc-700 rounded-lg bg-zinc-950/60 py-1.5 backdrop-blur-sm max-sm:top-[calc(env(safe-area-inset-top)+0.375rem)] phone:top-[calc(env(safe-area-inset-top)+0.375rem)] phone-land:top-[calc(env(safe-area-inset-top)+0.25rem)] phone:bg-zinc-950/85 phone:py-1">
        <div className={cell}>
          <span className={label}>{isTouch ? 'Speed · kt' : 'SPD KT'}</span>
          <span className={value} ref={spdRef}>—</span>
        </div>
        <div className={cell}>
          <span className={label}>{isTouch ? 'Alt · ft' : 'ALT FT'}</span>
          <span className={value} ref={altRef}>—</span>
        </div>
        {/* AGL folds away on phones — the compact strip keeps SPD/ALT/HDG/THR */}
        <div className={`${cell} max-sm:hidden phone:hidden`}>
          <span className={label}>{isTouch ? 'AGL · ft' : 'AGL FT'}</span>
          <span className={value} ref={aglRef}>—</span>
        </div>
        <div className={cell}>
          <span className={label}>{isTouch ? 'Hdg °' : 'HDG'}</span>
          <span className={value} ref={hdgRef}>—</span>
        </div>
        <div className={cell}>
          <span className={label}>Throttle</span>
          <span className={value} ref={presetRef}>—</span>
        </div>
        {/* LAST cell on purpose: verify-fly.js indexes .font-mono [0..4].
            Hidden on phones (Spots also lives on the inspect card).
            Round 16: the cell is now the logbook's front door — a <button>
            wrapper only; the inner spans (and therefore that .font-mono
            indexing) are untouched. The HUD strip is pointer-events-none, so
            the button re-enables pointers on itself alone. */}
        <button
          type="button"
          onClick={isTouch ? undefined : () => useFlyStore.getState().setLogbookOpen(true)}
          disabled={isTouch}
          tabIndex={isTouch ? -1 : undefined}
          title="Open the pilot logbook (L)"
          aria-label="Open the pilot logbook"
          data-testid="hud-spots-cell"
          className={`${cell} pointer-events-auto transition-colors hover:bg-white/5 max-sm:hidden phone:hidden`}
        >
          <span className={label}>Spots</span>
          <span className={value} ref={spotsRef}>—</span>
        </button>
        {/* Live position — "where are we" (per user). Folds away on the compact
            phone strip; desktop shows lat/lon with N/S · E/W hemispheres. */}
        <div className={`${cell} max-sm:hidden phone:hidden`}>
          <span className={label}>Lat</span>
          <span className={value} ref={latRef}>—</span>
        </div>
        <div className={`${cell} max-sm:hidden phone:hidden`}>
          <span className={label}>Lon</span>
          <span className={value} ref={lonRef}>—</span>
        </div>
      </div>

      {/* Desktop: the full control legend. Touch: the on-screen controls are
          self-explanatory, so drop the mouse/keyboard sentence and keep only
          the tiny live quality-tier chip (out of the way, above attribution). */}
      {CALM && !isTouch ? null : isTouch ? (
        <div className="sr-only">
          <span
            data-testid="hud-quality-tier"
            className="font-mono text-[10px] uppercase tracking-widest text-zinc-500/80"
          >
            Q {qualityPreset === 'ultra' && qualityTier === 'high' ? 'ultra' : qualityTier}
          </span>
        </div>
      ) : (
        <div className="pointer-events-none absolute bottom-8 left-1/2 z-10 -translate-x-1/2 rounded bg-zinc-950/50 px-3 py-1 text-[11px] text-zinc-400">
          {quiet ? 'M Atlas · N Nearby · L Logbook · Esc controls' : 'Steer with the mouse · WASD/arrows · 1/2/3 speed · Shift boost · RMB look · click a plane (or T on a lock) to inspect · F intercept · N nearby · P photo · Esc menu'}
          <span
            data-testid="hud-quality-tier"
            className="ml-2 font-mono text-[10px] uppercase tracking-widest text-zinc-500"
          >
            Q {qualityPreset === 'ultra' && qualityTier === 'high' ? 'ultra' : qualityTier}
          </span>
        </div>
      )}
    </>
  );
}
