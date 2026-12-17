'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowBigUp, ArrowUpRight, ChevronDown, CircleParking, Gauge, Navigation,
  PlaneLanding, PlaneTakeoff, RotateCcw, SlidersHorizontal, X,
} from 'lucide-react';
import { useFlyStore } from '@/stores/fly-store';
import { airportChoices } from '@/lib/fly/ops-labels.mjs';
import { airportById, airportEligible, airportFrame, airportPoint } from '@/lib/fly/operations-airports';
import { explorerPreferences } from '@/lib/fly/explorer-preferences.mjs';
import { runwayPath } from '@/lib/fly/ops/runway-model';
import './runway-deck.css';

const knots = v => Math.round(v * 1.94384);
const feet = v => Math.max(0, Math.round(v * 3.28084));
const clamp = v => Math.min(1, Math.max(-1, v));
const airportName = a => a.ident || a.id.split(':')[0];
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

function phaseCue(o, f, path, { touch, lined, pullKey, flare, parking }) {
  const r = o.runway, p = o.profile;
  const pull = touch ? (pullKey === 'S' ? 'Stick up' : 'Stick down') : 'Hold ' + pullKey;
  const steer = touch ? 'Steer with the stick' : 'Steer with A / D';
  if (o.phase === 'crashed') return ['Try again', o.reason, 'warning'];
  if (o.phase === 'completed') return ['Flight complete', o.summary.assisted ? 'Assisted practice' : 'Unassisted flight', 'good'];
  if (o.routeWarning) return ['Off pavement', 'Steer back to the taxi line', 'warning'];
  if (o.phase === 'takeoffRoll') {
    if (r.brake > .15) return ['Braking', 'Keep the nose straight'];
    if (o.throttle <= .55) return ['Power low', 'Add power to resume takeoff', 'warning'];
    if (f.speed >= p.rotate) return ['Rotate now', pull + ' to lift off', 'go'];
    return ['Takeoff roll', steer + '  ·  Rotate at ' + knots(p.rotate) + ' kt'];
  }
  if (o.phase === 'parked' || o.phase === 'taxiOut') {
    if (lined) return ['Ready for takeoff', o.parkingBrake ? 'Begin takeoff to release the brakes' : 'Apply takeoff power'];
    return ['Taxi out', o.parkingBrake ? 'Select taxi to leave the stand' : 'Follow the gold line'];
  }
  if (o.phase === 'approach') {
    if (path.distance < -800 || (path.distance < -350 && path.height > 16)) return ['Go around', 'Too far down the runway', 'warning'];
    if (Math.abs(path.headingError) > .35) return ['Intercept', path.headingError > 0 ? 'Turn right to line up' : 'Turn left to line up'];
    if (flare) return ['Flare now', r.flare > .55 ? 'Hold the nose up gently' : (o.throttle > .04 ? 'Idle power  ·  ' : '') + pull, 'go'];
    if (path.height < 18 && path.distance < 200) return ['Threshold', 'Idle power  ·  Get ready to flare', 'go'];
    if (f.speed > p.approach * 1.14) return ['Too fast', 'Reduce power to slow down', 'warning'];
    if (f.speed < p.approach * .87) return ['Too slow', 'Increase power', 'warning'];
    if (o.guidance && Math.abs(path.lateral) > Math.max(4, path.distance * .014))
      return ['Line up', path.lateral > 0 ? 'Ease left' : 'Ease right'];
    if (o.guidance && Math.abs(path.vertical) > Math.max(3, path.distance * .006))
      return path.vertical > 0 ? ['Above path', 'Lower the nose slightly'] : ['Below path', 'Raise the nose slightly'];
    return ['On final', o.guidance ? 'Keep the diamond centred' : 'Hold ' + knots(p.approach) + ' kt to the threshold'];
  }
  if (o.phase === 'landingRoll' || o.phase === 'taxiIn') {
    if (f.speed < .5) return ['Stopped', !parking ? 'Release the brakes' : o.airport.authored === false ? 'Park to finish' : 'Taxi to the stand or finish here'];
    if (o.phase === 'taxiIn') return ['Taxi in', 'Park at the end of the gold line'];
    const brake = r.brake > .2 ? (r.reverse ? 'Braking with reverse' : 'Braking') : touch ? 'Hold brakes to slow' : 'Hold Space to brake';
    return [o.lastTouchdown.quality + ' touchdown', brake, 'good'];
  }
  if (o.approachRequested) {
    const a=o.airport, frame=airportFrame(a);
    const along=o.reverse?frame.length-(a.thresholdB||0)+3000:(a.thresholdA||0)-3000;
    const aim=airportPoint(a,along), dx=aim.x-f.pos.x,dz=aim.z-f.pos.z;
    const range=Math.hypot(dx,dz)/frame.k;
    const heading=range<850?frame.heading+(o.reverse?Math.PI:0):Math.atan2(dx,-dz);
    const deg=Math.round(heading*180/Math.PI+360)%360 || 360;
    const turn=Math.atan2(Math.sin(heading-f.heading),Math.cos(heading-f.heading));
    const cue=Math.abs(turn)<.09?'Hold':turn<0?'Left to':'Right to';
    return ['Inbound',cue+' '+String(deg).padStart(3,'0')+'° · '+(range<850?'Turn onto final':(range/1000).toFixed(1)+' km to final')];
  }
  if (r.climb > 0 || (o.lowSpeed && f.agl < 95 && o.vy > 0)) return ['Climbing', 'Ease off the stick', 'good'];
  return ['In flight', touch ? 'Steer with the stick' : 'Pitch W / S  ·  Steer A / D'];
}

// The same scale reads upwards on both sides. Fill shows current speed,
// distance left or height. The amber bug sits at the aircraft's target.
const arc = 'M 5 144 A 115 115 0 0 0 5 8';
function marker(angle, length, key) {
  return <path key={key} transform={'rotate(' + angle + ' -88 76)'} d={'M21 76h-' + length}/>;
}
const ticks = Array.from({ length: 33 }, (_, i) => marker(36.25 - 72.5*i/32, i%4 === 0 ? 10 : 4, i));
function Dial({ side, label, value, unit, fraction, bug, children }) {
  const offset = 1 - Math.max(0, clamp(fraction));
  return <div className={'rwy-dial rwy-' + side}>
    <svg aria-hidden="true" viewBox="-3 0 43 152" fill="none">
      <g stroke="currentColor" strokeWidth="1.4" opacity=".8">{ticks}</g>
      <path d={arc} stroke="currentColor" strokeWidth="3" opacity=".38"/>
      <path className="rwy-sweep" d={arc} stroke="var(--cyan)" strokeWidth="4"
        pathLength="1" strokeDasharray="1" strokeDashoffset={offset}/>
      {bug != null && <path d="M27 76l10 -5v10Z" fill="var(--amber)" transform={'rotate(' + (36.25 - 72.5*bug) + ' -88 76)'}/>}
    </svg>
    <div className="rwy-reading">
      <span>{label}</span>
      <div aria-label={label + ' ' + value + ' ' + unit}><b>{value}</b> {unit}</div>
      <small>{children}</small>
    </div>
  </div>;
}

function Instruments({ o, f, path, lined }) {
  const p = o.profile;
  const final = o.phase === 'approach';
  const rolling = lined || o.phase === 'takeoffRoll';
  const strip = rolling || o.phase === 'landingRoll';
  const target = final ? p.approach : rolling ? p.rotate : !strip && o.grounded ? p.taxiSpeed : null;
  const scale = target ? target * 1.28 : strip ? p.approach * 1.15 : f.cfg.speeds.cruise;
  const heading = String(Math.round(f.heading*180/Math.PI + 360)%360 || 360).padStart(3,'0') + '°';
  const height = feet(final ? path.height : f.agl - p.clearance);
  const rate = Math.round(o.vy * 196.85);
  const length = airportFrame(o.airport).length;
  const remaining = Math.max(0, path.remaining);
  const waypoint = o.grounded && !strip ? o.guidanceTarget(f) : null;
  const taxiDistance = waypoint && Math.hypot(waypoint.x-f.pos.x,waypoint.z-f.pos.z) * Math.cos(f.latDeg*Math.PI/180);
  return <>
    <Dial side="speed" label="Airspeed" value={knots(f.speed)} unit="kt" fraction={f.speed/scale} bug={target && target/scale}>
      {target ? <em>{rolling ? 'Rotate' : final ? 'Target' : 'Taxi'} {knots(target)}</em> : <>HDG {heading}</>}
    </Dial>
    {strip ? <Dial side="height" label="Runway left" value={number.format(remaining)} unit="m" fraction={remaining/length}>
      <svg className="rwy-strip" viewBox="0 0 100 12" aria-hidden="true">
        <path d="M1 1H99V11H1Z" stroke="currentColor" fill="none"/>
        <path d="M13 6H87" stroke="currentColor" strokeDasharray="5 3"/>
        <path d="M4 6H10M90 6H96" stroke="currentColor" strokeWidth="6" strokeDasharray="1 1"/>
        <path d="M-4 0L4 6 -4 12Z" fill="var(--cyan)" transform={'translate('+(4+92*Math.max(0,clamp(1-remaining/length)))+' 0)'}/>
      </svg>
    </Dial> : waypoint ? <Dial side="height" label="Next turn" value={number.format(taxiDistance)} unit="m" fraction={taxiDistance/500}>
      HDG {heading}
    </Dial> : <Dial side="height" label={final ? 'Height' : 'Above ground'} value={number.format(height)} unit="ft" fraction={height/(final ? 600 : 1800)}>
      {rate < -5 ? '↓ ' : rate > 5 ? '↑ ' : ''}{number.format(Math.abs(rate))} ft/min
    </Dial>}
  </>;
}

function Course({ path, guidance }) {
  const x = 40 - clamp(path.lateral/Math.max(13, path.distance*.05))*32;
  const y = 20 + clamp(path.vertical/Math.max(7, path.distance*.028))*15;
  return <div className="rwy-course">
    {guidance && <svg viewBox="0 0 80 40" role="img" aria-label="Fly towards the diamond">
      <path fill="none" stroke="currentColor" opacity=".6" d="M3 20H77 M40 2V38"/>
      {[10,20,30,50,60,70].map(x => <circle key={x} cx={x} cy="20" r="1.5" fill="currentColor"/>)}
      <circle cx="40" cy="20" r="7" fill="none" stroke="currentColor" strokeWidth="1.5"/>
      <path d="M0 -5L5 0 0 5 -5 0Z" transform={'translate('+x+' '+y+')'} fill="var(--amber)" stroke="#473113"/>
    </svg>}
    {path.distance > 0 ? (path.distance/1000).toFixed(2)+' km to threshold' : Math.round(-path.distance)+' m past threshold'}
  </div>;
}

function Settings({ runtime, close }) {
  const o = runtime.operations;
  // Browsing the list must not silently end the current approach.
  const [destination, choose] = useState(o.destination);
  const choices = useMemo(() => airportChoices(o.profile.id, { include: o.destination })
    .filter(a => airportEligible(a, o.profile.id)), [o.profile.id, o.destination]);
  const run = fn => () => { fn(); close(); };
  const arrive = fn => run(() => { o.selectDestination(destination); fn(); });
  return <section className="rwy-setup" id="runway-setup" data-testid="runway-setup" aria-label="Flight setup">
    <header>Flight setup<button aria-label="Close flight setup" onClick={close}><X size={18}/></button></header>
    {!o.grounded && <>
      <label>Destination
        <select id="arrival-airport" value={destination} onChange={e => choose(e.target.value)}>
          {choices.map(a =>
            <option key={a.id} value={a.id}>{airportName(a)} · {a.name}</option>)}
        </select>
      </label>
      <div>
        <button onClick={arrive(() => o.guideApproach(runtime.flight, runtime.weather?.wx))}>Guide approach</button>
        <button onClick={arrive(() => runtime.retryApproach())}>Practice landing</button>
      </div>
      {o.phase === 'approach' && destination === o.airport.id &&
        <button onClick={run(() => { o.setApproachRunway(!o.reverse); runtime.retryApproach(); })}>
          <RotateCcw size={16}/>Practice runway {o.reverse ? o.airport.runway : o.airport.reciprocal}
        </button>}
      <small>Practice starts 3 km out and counts as assisted.</small>
    </>}
    <div>
      <button aria-pressed={o.guidance} onClick={() => o.toggleGuidance()}>Guidance {o.guidance ? 'on' : 'off'}</button>
      <button onClick={run(() => useFlyStore.getState().setHangarOpen(true))}>Return to hangar</button>
    </div>
  </section>;
}

function Key({ children }) {
  return <kbd aria-hidden="true">{children}</kbd>;
}

function Hold({ runtime, phase, hot, shortcut, children, name }) {
  const pointer = useRef(null);
  const { input, operations: o } = runtime;
  const pressure = phase ? Number(input.runwayPull === phase) : o.parkingBrake ? 0 : o.runway.brake;
  const hold = () => {
    if (phase) {
      if (phase !== o.phase) return;
      if (phase === 'approach') o.setPowerPreset(0);
      input.setRunwayPull(phase);
    } else input.setBrake(true);
  };
  const release = () => {
    pointer.current = null;
    if (phase) input.setRunwayPull(null);
    else input.setBrake(false);
  };
  useEffect(() => () => {
    if (phase) input.setRunwayPull(null);
    else input.setBrake(false);
  }, [input,phase]);
  const end = e => { if (pointer.current === e.pointerId) release(); };
  return <button aria-label={name} className={'rwy-hold' + (hot ? ' rwy-hot' : '')}
    style={{ '--load': Math.round(pressure*100)+'%' }} data-held={pressure > .2 ? '1' : undefined}
    onPointerDown={e => {
      if (e.button !== 0 || pointer.current !== null) return;
      e.preventDefault();
      pointer.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      hold();
    }}
    onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
    onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) hold(); } }}
    onKeyUp={e => { if (e.key === ' ' || e.key === 'Enter') release(); }}
    onContextMenu={e => e.preventDefault()} onBlur={release}>
    {children}<Key>{shortcut}</Key>
  </button>;
}

function Power({ operations: o }) {
  const value = Math.round(o.throttle*100);
  return <div className="rwy-power">
    <label htmlFor="flight-throttle">
      <span><Gauge size={15}/>Power <b>{value}%</b></span>
      <input id="flight-throttle" aria-label="Throttle" type="range" min="0" max="100" value={value}
        aria-valuetext={value+' percent'} style={{ '--power': value+'%' }} title="Adjust power with + and −"
        onChange={e => { o.setThrottle(Number(e.target.value)/100); }}
        onPointerUp={e => e.currentTarget.blur()}/>
    </label>
    <button onClick={() => o.setPowerPreset(0)}>Idle<Key>1</Key></button>
  </div>;
}

function Actions({ runtime, phase, retry }) {
  const { operations: o, flight: f } = runtime;
  const { taxi, lined, roll, final, flare, landed, parking, ended, pullKey } = phase;
  const p = o.profile, r = o.runway;
  const destination = airportById(o.destination) || o.airport;
  if (ended) return <>
    <button className="rwy-primary" onClick={retry}><RotateCcw size={16}/>Retry approach</button>
    <button onClick={() => runtime.beginDeparture(p.id,o.airport.id,'runway')}>Depart again</button>
    <button onClick={() => useFlyStore.getState().setHangarOpen(true)}>Hangar</button>
  </>;
  return <>
    {taxi && (lined ?
      <button className="rwy-primary" onClick={() => o.startTakeoff(f)}><PlaneTakeoff size={18}/>Begin takeoff<Key>3</Key></button> : <>
        <button className="rwy-primary" onClick={() => o.startTaxi()}>Taxi<Key>2</Key></button>
        <button onClick={() => runtime.lineUpRunway()}>Line up on runway</button>
      </>)}
    {roll && (o.throttle <= .55 ?
      <button className="rwy-primary" onClick={() => o.startTakeoff(f)}>Takeoff power<Key>3</Key></button> :
      <Hold phase="takeoffRoll" runtime={runtime} name="Hold to rotate" hot={f.speed >= p.rotate} shortcut={pullKey}>
        <ArrowBigUp size={18}/>Hold to rotate
      </Hold>)}
    {final && <>
      {flare ? <Hold phase="approach" runtime={runtime} name="Hold to flare" hot shortcut={pullKey}>
        <PlaneLanding size={18}/>Hold to flare
      </Hold> : <button onClick={() => o.setApproachPower(f)}><PlaneLanding size={18}/>Approach power</button>}
      <button onClick={() => o.goAround(f)}><ArrowUpRight size={18}/>Go around</button>
    </>}
    {o.phase === 'airborne' && <>
      {o.approachRequested ? <button onClick={() => o.selectDestination(o.destination)}>End guidance</button> :
        <button onClick={() => o.guideApproach(f,runtime.weather?.wx)}><Navigation size={15}/>Guide to {airportName(destination)}</button>}
      <button className="rwy-primary" onClick={retry}><PlaneLanding size={18}/>Practice landing</button>
    </>}
    {landed && o.phase === 'taxiIn' && <button onClick={() => o.startTaxi()}>Taxi to stand<Key>2</Key></button>}
    {parking && o.airport.authored !== false && <button className="rwy-primary" onClick={() => o.finishRollout(f)}>Finish here</button>}
    {o.phase === 'landingRoll' && f.speed >= 9 && !p.fixedGear &&
      <button aria-pressed={r.reverse} onClick={() => runtime.input.press('r')}>Reverse<Key>R</Key></button>}
    {o.grounded && !parking && <Hold runtime={runtime} name="Hold brakes" shortcut="Space" hot={landed && f.speed > .5}>
      <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" stroke="currentColor" strokeWidth="1.6" fill="none">
        <circle cx="10" cy="10" r="6"/><path d="M4 3Q-2 10 4 17 M16 3Q22 10 16 17 M10 6V11 M10 12V14"/>
      </svg>Hold brakes
    </Hold>}
    {o.grounded && !roll && (!landed || parking) &&
      <button className="rwy-park" aria-pressed={o.parkingBrake} title="Toggle parking brake"
        aria-label={'Parking brake '+(o.parkingBrake?'on':'off')} onClick={() => o.toggleBrake()}>
        <CircleParking size={19}/>{parking && 'Park'}<Key>B</Key>
      </button>}
  </>;
}

function Debrief({ o, title, next }) {
  const score = o.runway.score;
  return <section className="rwy-debrief" role={o.phase === 'crashed' ? 'alert' : 'status'}>
    <small>{airportName(o.airport)} &nbsp; / &nbsp; Runway {o.runwayName}</small>
    <strong>{title}</strong>
    <p>{score && o.phase === 'completed' ? score.quality+' touchdown  ·  ' : ''}{next}</p>
    {score && <div>
      <span><b>{score.sink.toFixed(1)} m/s</b>Sink rate</span>
      <span><b>{Math.abs(score.crossM).toFixed(1)} m</b>Off centre</span>
      <span><b>{Math.round(score.alongM)} m</b>Past threshold</span>
    </div>}
  </section>;
}

export function RunwayDeck({ runtime, touch }) {
  const [settings, setSettings] = useState(false);
  const trigger = useRef(null);
  // A mobile browser may send the click to the *new* button now under
  // the finger when a captured rotation/flare button leaves the DOM.
  const pressed = useRef(null);
  const o = runtime.operations, f = runtime.flight, r = o.runway;
  const path = runwayPath(o,f);
  const final = o.phase === 'approach';
  const taxi = o.phase === 'parked' || o.phase === 'taxiOut';
  const landed = o.phase === 'taxiIn' || o.phase === 'landingRoll';
  const ended = o.phase === 'completed' || o.phase === 'crashed';
  const instruments = !ended && (o.lowSpeed || final || o.grounded);
  const cruise = !ended && !instruments;
  const showSetup = settings && !ended;
  const phase = {
    touch, taxi, final, ended, landed,
    lined: taxi && o.takeoffStatus(f).aligned,
    roll: o.phase === 'takeoffRoll',
    pullKey: explorerPreferences().invertPitch ? 'W' : 'S',
    flare: final && path.height < Math.max(5,o.profile.approach*.104) && path.distance < 175 &&
      path.distance > -800 && Math.abs(path.lateral) < o.profile.length + 40 && Math.abs(path.headingError) <= .35,
    // Keep the brake mounted until capture ends and pressure decays. A
    // replacement button must never inherit a release over the same spot.
    parking: landed && f.speed < .5 && !runtime.input.touchBrake && r.brake < .2,
  };
  const [title,next,status] = phaseCue(o, f, path, phase);
  const close = () => setSettings(false);
  useEffect(() => {
    if (!showSetup) return;
    const dismiss = e => {
      if (!e.target.closest('.rwy-setup,.rwy-ident')) close();
    };
    const escape = e => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
      trigger.current?.focus({ preventScroll: true });
    };
    window.addEventListener('pointerdown', dismiss, true);
    window.addEventListener('keydown', escape, true);
    return () => {
      window.removeEventListener('pointerdown', dismiss, true);
      window.removeEventListener('keydown', escape, true);
    };
  }, [showSetup]);

  return <aside className="rwy-deck" data-touch={touch ? '1' : '0'} data-cruise={cruise ? '1' : '0'} data-status={status}
    data-phase={o.phase} data-overlay="operations"
    aria-label="Flight operations" onPointerDown={e => {
      e.stopPropagation();
      pressed.current = e.target.closest('button');
      // Clicking a shortcut should leave keyboard steering and the other
      // thumb's stick active. Native inputs retain their usual focus.
      if (e.pointerType === 'mouse' && pressed.current) {
        e.preventDefault();
        // Restore flight keys after the native airport picker or Escape.
        if (e.currentTarget.contains(document.activeElement)) document.activeElement.blur();
      }
    }} onPointerMove={e => e.stopPropagation()} onClickCapture={e => {
      const button = e.target.closest('button');
      if (!e.detail || !button) return; // Includes keyboard and assistive activation.
      if (pressed.current !== button) {
        e.stopPropagation();
        e.preventDefault();
      }
      pressed.current = null;
      button.blur();
    }} onKeyDown={e => {
      if (e.target.matches('select,input') || ['Enter',' '].includes(e.key)) e.stopPropagation();
    }}>
    {instruments && <Instruments o={o} f={f} path={path} lined={phase.lined}/>}
    {!ended && <div className="rwy-guide">
      <button className="rwy-ident" ref={trigger} aria-label="Flight setup" title="Flight setup"
        aria-controls={showSetup ? 'runway-setup' : undefined} aria-expanded={showSetup}
        onClick={() => setSettings(!settings)}>
        <span>{airportName(o.airport)}<SlidersHorizontal size={12}/></span>
        <b>{o.runwayName}<ChevronDown size={14}/></b>
      </button>
      {(!cruise || o.approachRequested) && <div className="rwy-call">
        <strong key={title} role="status">{title}</strong>
        <span>{next}</span>
        {o.approachRequested && <small>Cross final at 500 ft above the field</small>}
      </div>}
      {final && <Course path={path} guidance={o.guidance}/>}
    </div>}
    {showSetup && <Settings runtime={runtime} close={close}/>}
    <div className="rwy-console" data-testid={touch ? 'mobile-flight-deck' : 'operations-hud'} data-phase={o.phase} data-ended={ended ? '1' : '0'}>
      {ended && <Debrief o={o} title={title} next={next}/>}
      <div className="rwy-controls">
        {instruments && <Power operations={o}/>}
        <div className="rwy-actions">
          <Actions runtime={runtime} phase={phase} retry={() => { close(); runtime.retryApproach(); }}/>
        </div>
      </div>
    </div>
  </aside>;
}
