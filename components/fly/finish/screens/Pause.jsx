'use client';
import { useMemo, useRef, useState } from 'react';
import { CopyLink } from '@/components/fly/hud/CopyLink';
import { useFlyStore } from '@/stores/fly-store';
import { useScreen } from '@/lib/fly/finish/screens/focus-stack';
import { hudModel } from '@/lib/fly/finish/screens/hud-model';
import { thousands } from '@/lib/fly/finish/screens/hud-layout';
import { placeAt } from '@/lib/fly/finish/screens/place';
import { useWordInk } from '@/lib/fly/finish/screens/word-ink';
import { getShownConditions, formatHour } from '@/lib/fly/player-conditions';
import { Key } from './Key';
import { Line } from './Line';
import { Settings } from './Settings';
import './ui.css';
import './pause.css';

/** The local clock: the player's hour if one is set, else the time zone of the place. */
function clock(place, lon) {
  if (useFlyStore.getState().conditionsHour != null) return formatHour(getShownConditions().hour);
  return new Date(Date.now() + (place.tz ?? Math.round(lon / 15)) * 3600e3).toISOString().slice(11, 16);
}

/** The pause: where you are, and what you can do. The camera has swung round to the aircraft (stage-camera.js). */
export function Pause({ runtime, onExit }) {
  const root = useRef(null);
  const [settings, setSettings] = useState(false);
  const { place, facts, link } = useMemo(() => {
    const g = runtime.geo ?? { x: 0, y: 0, z: 0 };
    const where = placeAt(g.y, g.x);
    const ft = Math.round(hudModel(runtime).ft / 10) * 10;
    return { place: where, facts: { ft: thousands(ft), time: clock(where, g.x) }, link: { kind: 'at', lat: g.y, lon: g.x, altFt: Math.min(45000, Math.max(500, ft)) } };
  }, [runtime]);
  const store = useFlyStore.getState();
  const resume = () => runtime.titleCam?.leave ? runtime.titleCam.leave(() => store.setPhase('flying')) : store.setPhase('flying');
  const to = (then) => () => { store.setPhase('flying'); then(); };
  const choices = [
    ['Resume', 'pause-resume', resume],
    ['Map', 'pause-map', to(() => store.setAtlasOpen(true))],
    ...(runtime.sleigh?.path.here ? [['Jump to Santa', 'pause-santa', to(() => setTimeout(() => runtime.sleigh?.jump(), 350))]] : []), // AIRCRAFT
    ['Hangar', 'pause-hangar', to(() => store.setHangarOpen(true))],
    ['Photo', 'pause-photo', to(() => store.setCameraMode('photo'))],
    ['Journal', 'pause-logbook', to(() => store.setLogbookOpen(true))],
    ['Settings', 'pause-settings', () => setSettings(true)],
    ['Leave flight', 'pause-exit-title', onExit],
  ];
  useWordInk(root);
  useScreen({ id: 'pause', ref: root, onBack: resume, onStart: resume, onKey: (key) => key === 'm' && (choices[1][2](), true) });
  return (
    <div ref={root} data-sk="" data-sk-screen="" data-overlay="pause" className="sk-pause" role="dialog" aria-modal="true" aria-label="Paused" tabIndex={-1}>
      <h2 className="sk-name sk-pause-name" style={{ '--size': place.name.length > 18 ? 80 : 104 }}>{place.name}</h2>
      <p className="sk-facts sk-pause-facts"><span>Paused</span><span><span className="sk-run">{facts.ft}</span> feet</span><span className="sk-run">{facts.time}</span></p>
      <nav className="sk-choices sk-pause-choices" aria-label="Pause">
        {choices.map(([label, id, act], i) => (
          <button key={id} type="button" className="sk-choice" data-sk-nav="" data-on={i ? undefined : ''} data-testid={id} aria-expanded={id === 'pause-settings' ? settings : undefined}
            onClick={act}><b>{label}</b></button>
        ))}
      </nav>
      {settings && <Settings runtime={runtime} onClose={() => setSettings(false)} extra={<CopyLink link={() => link} testid="pause-copy-link" label="Copy a link to this place" />} />}
      {!settings && <div className="sk-hints sk-pause-hints"><span><Key act="accept" /> Choose</span><span><Key act="resume" /> Resume</span></div>}
      <Line root={root} />
    </div>
  );
}
