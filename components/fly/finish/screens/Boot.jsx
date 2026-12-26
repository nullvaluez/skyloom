'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { fallProgress, fallReady, fallTo, falling } from '@/lib/fly/finish/arrival/client';
import { EARTH_CREDIT, attributionsFor } from '@/lib/fly/tile-sources';
import { MapSources } from '@/components/MapSources';
import { BOOT } from '@/lib/fly/fly-constants';
import { FINISH_ARRIVAL_ON } from '@/lib/fly/finish-line';
import { flightSurfaceReady } from '@/lib/fly/world-readiness';
import { useBootGate } from '@/components/fly/hud/BootScreen';
import { BootReady, BootStatus, LoadingChoices } from '@/components/fly/hud/LoadingStatus';
import { useFlyStore } from '@/stores/fly-store';
import { Line } from './Line';
import './ui.css';
import './title.css';

/**
 * Loading, before the first picture of the world. On the title the words are there already and only the line
 * grows; a flight that starts straight away (a link, a bypass) gets the same line under its own words.
 */
/** The fall stands before the game's own canvas and all that lies in it; words of a load stand before the fall. */
const over = (yes, words) => (yes ? createPortal(words, document.body) : words);

const STUCK_MS = 20000;
/** Nothing at all has moved on for so long: false, 'hold' (there is no ground yet to fly over) or true. */
function useStuck(runtime, done) {
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    if (done) return undefined;
    let was = '', since = 0;
    const timer = setInterval(() => {
      const now = performance.now(), at = [window.__flyBoot?.pct, runtime.worldReadiness?.progress, runtime.engine?.downloading].join();
      if (at !== was) { was = at; since = now; }
      setStuck(now - since > STUCK_MS && (flightSurfaceReady(runtime) || 'hold'));
    }, 500);
    return () => clearInterval(timer);
  }, [runtime, done]);
  return stuck;
}

/** The two ways out of a load that stands still, in the words of the menu. */
function WaysOut({ hold, retry, reduced }) {
  return (
    <span className="sk-ways" role="status">
      {hold ? <button type="button" className="sk-plain" onClick={() => window.location.assign('/')}>Back to the title</button> : <button type="button" className="sk-plain" onClick={reduced}>Go in now, the rest follows</button>}
      <button type="button" className="sk-plain" onClick={retry}>Try again</button>
    </span>
  );
}

export function Boot({ runtime, children }) {
  const { stage, pct, caption, help, compact, revealing, retry, reduced, prepareLabel, rasterHost } = useBootGate(runtime);
  const root = useRef(null);
  useEffect(() => { fallProgress(pct / 100); }, [pct]);
  useEffect(() => { if (revealing) fallReady(runtime); }, [revealing, runtime]);
  const falls = falling();
  const place = useFlyStore((s) => s.spawn?.dest?.name), dest = useFlyStore((s) => s.spawn?.dest);
  useEffect(() => { fallTo(dest); }, [dest]); // where the world really loads: a link to an airport or a journey starts from another place
  const stuck = useStuck(runtime, !FINISH_ARRIVAL_ON || !stage || revealing);
  const choices = FINISH_ARRIVAL_ON ? stuck && <WaysOut hold={stuck === 'hold'} retry={retry} reduced={reduced} /> : help && <LoadingChoices hold={help === 'hold'} retry={retry} reduced={reduced} />;
  const words = <span role="status" data-testid="boot-caption">{caption}</span>;
  return (
    <>
      {prepareLabel && <div ref={rasterHost} className="absolute" aria-hidden="true" inert data-place-raster="" />}
      {stage && over(falls && !compact,
        <div ref={root} data-sk="" className="sk-boot" data-testid="boot-screen" data-stage={stage} data-compact={compact ? '1' : undefined} data-falls={falls ? '' : undefined} style={{ transitionDuration: `${BOOT.revealMs}ms` }}>
          {!compact && <>
            {falls && <div className="sk-shade" aria-hidden="true" />}
            <h1 className="sk-brand">Skyloom</h1>
            <section className="sk-title-place"><h2 className="sk-name" style={{ '--size': 148 }}>{place ?? (falls ? '' : 'Taking off')}</h2></section>
            <div className="sk-title-choices">{!falls && <div className="sk-title-fly"><span className="sk-choice" data-on=""><b>{caption}</b></span></div>}{choices}</div>
            <span className="sr-only">{words}</span>
            {!falls && <Line root={root} grow={Math.min(1, pct / 100)} />}
            {falls && <div className="sk-credit sk-low-credit"><MapSources sources={attributionsFor('satellite')} summary={EARTH_CREDIT} /></div>}
          </>}
        </div>
      )}
      <BootReady value={revealing || !stage}>
        <BootStatus value={compact && !revealing && stage ? { pct, caption: words, help: choices } : null}>{children}</BootStatus>
      </BootReady>
    </>
  );
}
