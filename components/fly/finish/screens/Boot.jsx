'use client';
import { useRef } from 'react';
import { BOOT } from '@/lib/fly/fly-constants';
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
export function Boot({ runtime, children }) {
  const { stage, pct, caption, help, compact, revealing, retry, reduced, prepareLabel, rasterHost } = useBootGate(runtime);
  const root = useRef(null);
  const place = useFlyStore((s) => s.spawn?.dest?.name);
  const choices = help && <LoadingChoices hold={help === 'hold'} retry={retry} reduced={reduced} />;
  const words = <span role="status" data-testid="boot-caption">{caption}</span>;
  return (
    <>
      {prepareLabel && <div ref={rasterHost} className="absolute" aria-hidden="true" inert data-place-raster="" />}
      {stage && (
        <div ref={root} data-sk="" className="sk-boot" data-testid="boot-screen" data-stage={stage} data-compact={compact ? '1' : undefined} style={{ transitionDuration: `${BOOT.revealMs}ms` }}>
          {!compact && <>
            <h1 className="sk-brand">Skyloom</h1>
            <section className="sk-title-place"><h2 className="sk-name" style={{ '--size': 148 }}>{place ?? 'Taking off'}</h2></section>
            <div className="sk-title-choices"><div className="sk-title-fly"><span className="sk-choice" data-on=""><b>{caption}</b></span></div>{choices}</div>
            <span className="sr-only">{words}</span>
            <Line root={root} grow={Math.min(1, pct / 100)} />
          </>}
        </div>
      )}
      <BootReady value={revealing || !stage}>
        <BootStatus value={compact && !revealing && stage ? { pct, caption: words, help: choices } : null}>{children}</BootStatus>
      </BootReady>
    </>
  );
}
