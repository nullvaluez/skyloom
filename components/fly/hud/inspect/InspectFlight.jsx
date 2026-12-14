'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Camera, ChevronLeft, ChevronRight, ChevronDown, Move3d, X, Zap } from 'lucide-react';
import { useFlyStore } from '@/stores/fly-store';
import { getBestSilhouette, AIRCRAFT_SILHOUETTES } from '@/lib/aircraft-silhouettes';
import { Sparkline } from './card-bits';
import './inspect-flight.css';

const count = n => Math.round(n).toLocaleString('en-US');
const nm = n => n < 10 ? n.toFixed(1) : count(n);
const close = () => useFlyStore.getState().setInspectHex(null);

// Keep the rail and navigation mounted: keyboard focus, pointer position and
// the touch target stay put while the per-contact samples and retries reset.
export function InspectFrame({ runtime, hex, cycle, children }) {
  const gesture = useRef(null);
  const dock = useRef(null);
  useLayoutEffect(() => {
    // After a fast model drag Chrome can send a complete tap without
    // synthesizing a click. Own a clean one-finger button tap at touchend.
    // Cancel the compatibility click there so one tap still means one action.
    const panel = dock.current;
    const root = panel.closest('[data-fly-root]');
    root?.setAttribute('data-inspecting', '');
    let tap;
    function start(e) {
      const button = e.target.closest('button:enabled');
      tap = button && e.touches.length === 1
        ? { button, x:e.touches[0].clientX, y:e.touches[0].clientY, t:e.timeStamp } : null;
    }
    function check(e) {
      const p = e.changedTouches[0];
      if (tap && (!p || Math.hypot(p.clientX-tap.x, p.clientY-tap.y)>10)) tap = null;
    }
    function end(e) {
      check(e);
      const press = tap;
      tap = null;
      if (!press || !e.cancelable || e.touches.length || e.timeStamp-press.t>650 ||
          !panel.contains(press.button) || press.button !== e.target.closest('button')) return;
      e.preventDefault();
      press.button.click();
    }
    function cancel() { tap = null; }
    panel.addEventListener('touchstart', start, { passive:true });
    panel.addEventListener('touchmove', check, { passive:true });
    panel.addEventListener('touchcancel', cancel);
    panel.addEventListener('touchend', end, { passive:false });
    return () => {
      root?.removeAttribute('data-inspecting');
      panel.removeEventListener('touchstart', start);
      panel.removeEventListener('touchmove', check);
      panel.removeEventListener('touchcancel', cancel);
      panel.removeEventListener('touchend', end);
    };
  }, []);
  useLayoutEffect(() => {
    // The provider strip wraps differently with map source, safe area and
    // orientation. Reserve its actual footprint, including on a narrow phone.
    const credit = document.querySelector('[data-zone="attribution"] > div');
    if (!credit) return;
    const fit = () => {
      const space = Math.ceil(innerHeight - credit.getBoundingClientRect().top);
      dock.current?.style.setProperty('--credit', Math.max(0, space) + 'px');
    };
    const observer = new ResizeObserver(fit);
    // ResizeObserver delivers an initial measurement before paint. Reading
    // layout here as well would force the whole HUD to reflow during input.
    observer.observe(credit);
    window.addEventListener('resize',fit);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize',fit);
    };
  }, []);
  const canCycle = runtime.traffic?.items?.some(t => t.hex !== hex && t.meta && t.stale !== 2);
  function begin(e) {
    if (!e.isPrimary || e.pointerType !== 'touch' || !e.target.closest('.qi-flight, .qi-grip')) return;
    gesture.current = [e.clientX, e.clientY];
    e.target.setPointerCapture(e.pointerId);
  }
  function end(e) {
    if (!gesture.current || !e.isPrimary) return;
    const [x,y] = gesture.current;
    gesture.current = null;
    const dx = e.clientX-x, dy = e.clientY-y;
    if (dy > 54 && dy > Math.abs(dx)) close();
    else if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) cycle(runtime, hex, dx < 0 ? 1 : -1);
  }
  return (
    <aside ref={dock} className="qi" data-overlay="inspect" data-testid="inspect-card" aria-label="Aircraft details"
      onPointerDown={begin} onPointerUp={end} onPointerCancel={() => { gesture.current = null; }}>
      <div className="qi-grip" data-testid="inspect-sheet-handle" aria-hidden="true" />
      <nav aria-label="Nearby aircraft">
        {canCycle && <>
          <button type="button" aria-label="Previous nearby aircraft" title="Previous (Q)" onClick={()=>cycle(runtime,hex,-1)}>
            <ChevronLeft /><kbd>Q</kbd>
          </button>
          <button type="button" aria-label="Next nearby aircraft" title="Next (E)" onClick={()=>cycle(runtime,hex,1)}>
            <ChevronRight /><kbd>E</kbd>
          </button>
        </>}
        <button type="button" aria-label="Close aircraft details" title="Back to flight (Esc)" onClick={close}>
          <X /><kbd>Esc</kbd>
        </button>
      </nav>
      {children}
    </aside>
  );
}

function Portrait({ runtime, track }) {
  const ref = useRef(null);
  const pose = useRef({ yaw: 0, pitch: 0 });
  const pointer = useRef(null);
  const painted = useRef(0);
  const [ready, setReady] = useState(false);
  const hex = track.hex;
  const silhouette = AIRCRAFT_SILHOUETTES[getBestSilhouette(track.meta,track.meta.iconType)] ?? AIRCRAFT_SILHOUETTES.unknown;
  function paint(image, version = 0) {
    const canvas = ref.current;
    if (!canvas || version < painted.current) return;
    painted.current = version;
    if (canvas.width !== image.width) {
      canvas.width = image.width;
      canvas.height = image.height;
    }
    canvas.getContext('2d').putImageData(image, 0, 0);
    setReady(true);
  }
  useLayoutEffect(() => {
    runtime.inspectModel?.request(track, paint);
  }, [runtime, track]);
  function turn(yaw, pitch) {
    const version = (pose.current.version || 0) + 1;
    pose.current = { yaw, pitch: Math.max(-.85, Math.min(.85,pitch)), version };
    runtime.inspectModel?.request(track, image => paint(image, version), pose.current.yaw, pose.current.pitch);
  }
  function start(e) {
    if (!e.isPrimary || e.button !== 0) return;
    pointer.current = { id:e.pointerId, x:e.clientX, y:e.clientY, ...pose.current };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e) {
    const p = pointer.current;
    if (e.pointerId !== p?.id) return;
    turn(p.yaw + (e.clientX-p.x)*.013, p.pitch + (e.clientY-p.y)*.008);
  }
  function key(e) {
    const delta = { ArrowLeft:-.25, ArrowRight:.25 }[e.key];
    if (!delta && e.key !== 'Home') return;
    e.preventDefault();
    e.stopPropagation();
    turn(delta ? pose.current.yaw + delta : 0, 0);
  }
  return (
    <div className="qi-portrait" data-testid="inspect-turntable" data-ready={ready ? hex : undefined}
      onPointerDown={start} onPointerMove={move} onLostPointerCapture={()=>{pointer.current=null;}}
      onDoubleClick={()=>turn(0,0)} onKeyDown={key} tabIndex={0} role="group"
      aria-label="Aircraft model. Drag or use arrow keys to rotate. Double tap or press Home to reset.">
      {!ready && <svg viewBox={silhouette.viewBox} aria-hidden="true">
        {silhouette.paths.map((p,i)=><path key={i} d={p.d} fill="currentColor" />)}
      </svg>}
      <canvas ref={ref} aria-hidden="true" />
      {ready && <span><Move3d size={16}/> Drag to rotate</span>}
    </div>
  );
}

function Stage({ runtime, track, type, title, photoSrc, photo }) {
  const [show, setShow] = useState(false);
  const [failed, setFailed] = useState(false);
  const available = photoSrc && !failed;
  return (
    <div className="qi-stage">
      <div className="qi-code" aria-hidden="true">{type?.slice(0,4)}</div>
      <Portrait runtime={runtime} track={track}/>
      {available && show && <div className="qi-image">
        <Image src={photoSrc} alt={title} fill unoptimized onError={()=>setFailed(true)} />
        <a href={photo.link || 'https://www.planespotters.net'} target="_blank" rel="noreferrer" data-testid="inspect-photo-credit">
          {photo.photographer ? photo.photographer + ' / ' : ''}Planespotters.net
        </a>
      </div>}
      {available && <button type="button" className="qi-photo" onClick={()=>setShow(!show)} aria-pressed={show}>
        {show ? <><Move3d size={16}/> Model</> : <><Camera size={16}/> Photo</>}
      </button>}
    </div>
  );
}

function Itinerary({ route, loading }) {
  if (!route?.origin && !route?.destination) return (
    <div className="qi-route qi-none" data-testid="inspect-route-unknown">{loading ? 'Finding route…' : 'No filed route'}</div>
  );
  const pct = route.progressPercent;
  const end = ap => <div><b>{ap?.iata || ap?.icao || '—'}</b><span>{ap?.city || ap?.name}</span></div>;
  return (
    <div className="qi-route" data-testid="inspect-route">
      {end(route.origin)}
      <div className="qi-line">
        <div>{pct != null && <>
          <i style={{width:pct+'%'}}/>
          <svg viewBox="0 0 24 24" style={{left:pct+'%'}} aria-hidden="true">
            <path fill="currentColor" d="M23 12q0-1-3-1.5l-6-.5L8 2H6l3 8.2-6 .6L1 8H0l.6 4L0 16h1l2-2.8 6 .6L6 22h2l6-8 6-.5q3-.5 3-1.5Z"/>
          </svg>
        </>}</div>
        <span>{route.timeRemaining ? route.timeRemaining + ' left' : pct != null ? Math.round(pct) + '% flown' : ''}</span>
      </div>
      {end(route.destination)}
    </div>
  );
}

function Instruments({ live, samples, frozen }) {
  if (!live) return <div className="qi-none">{frozen ? 'Signal frozen' : 'Waiting for a position'}</div>;
  const { rel, closingKt, distNm } = live;
  const height = rel?.relAltM * 3.28084;
  const sub = Math.abs(height)<300 ? 'level' : count(Math.abs(height))+' ft '+(height>0?'above':'below');
  return <>
    <div className="qi-data" data-testid="inspect-telemetry">
      <div>Altitude<output>{count(live.altFt)} <small>ft</small></output></div>
      <div>Speed<output>{live.gsKt} <small>kt</small></output></div>
      <div>Heading<output>{String(live.hdg % 360).padStart(3,'0')}°</output></div>
      <div>Range<output>{nm(distNm)} <small>nm</small></output></div>
    </div>
    {rel && <div className="qi-relative" data-testid="inspect-bearing">
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="9" fill="none" stroke="currentColor" opacity=".48"/>
        <path d="M10 3 14 15 10 12 6 15Z" fill="currentColor" transform={'rotate('+rel.offDeg+' 10 10)'}/>
      </svg>
      <span>{rel.clock} o’clock, {sub}</span>
      <span>{frozen ? 'Signal frozen' : Math.abs(closingKt)>15 ? (closingKt>0?'Closing ':'Opening ')+count(Math.abs(closingKt))+' kt' : ''}</span>
    </div>}
    <div className="qi-climb"><Sparkline samples={samples} width={44} height={16}/>
      {Math.abs(live.vsFpm)<50 ? 'Level' : (live.vsFpm>0 ? 'Climbing ' : 'Descending ')+count(Math.abs(live.vsFpm))+' ft/min'}
    </div>
  </>;
}

function WingPair() {
  return <svg width="28" height="24" viewBox="0 0 28 24" aria-hidden="true" fill="currentColor">
    <path id="qi-wing" d="M14 0c1 0 1.3 1.6 1.3 3.4V7l6 4v2l-6-2-.4 5 2.3 1.7v1.5L14 18l-3.2 1.2v-1.5L13 16l-.4-5-6 2v-2l6-4V3.4C12.6 1.6 13 0 14 0Z" transform="translate(4.6 0) rotate(32 14 10)"/>
    <use href="#qi-wing" transform="translate(-6 9) scale(.72)" />
  </svg>;
}

export function InspectFlight({
  runtime, track, title, operator, type, model, reg, rarity, spot,
  live, frozen, samples, route, routeLoading, photo, photoSrc, photoPending,
  facts, factsOpen, toggleFacts, info, infoPending, onEscort, onWarp, warpReady, notice,
}) {
  const watch = runtime.airportWatch?.active;
  const scroll = useRef(null);
  function flipDetails() {
    scroll.current.scrollTop = 0;
    toggleFacts();
  }
  const eta = route?.eta?.toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' });
  const extra = [
    ['ICAO hex', track.hex.toUpperCase(), false, 'inspect-hex'],
    ['Rarity', rarity?.name], ...facts,
    ['Vertical speed', live && count(live.vsFpm)+' ft/min'],
    ['Arrival', eta], ['Distance left', route?.distanceRemainingNm != null && count(route.distanceRemainingNm)+' nm'],
    ['Route progress', route?.progressPercent != null && Math.round(route.progressPercent)+'%'],
  ];
  return <>
    <header className="qi-flight" aria-live="polite">
      <h2 title={title}>{title}</h2>
      <p title={operator}>{operator}</p>
    </header>
    <div className="qi-scroll" data-scroll="" ref={scroll}>
      <Stage runtime={runtime} track={track} type={type} title={title} photoSrc={photoSrc} photo={photo}/>
      <div className="qi-content">
        <div className="qi-type">
          <div data-testid="inspect-model" title={model}>{model}</div>
          {reg && <span data-testid="inspect-reg">{reg}</span>}
        </div>
        <Itinerary route={route} loading={routeLoading}/>
        {!factsOpen && <Instruments live={live} frozen={frozen} samples={samples}/>}
        <button type="button" className="qi-more" onClick={flipDetails} aria-expanded={factsOpen}>
          {factsOpen ? 'Back to flight data' : 'Details'} <ChevronDown size={16}/>
          <span>{spot.isNew ? watch ? 'Watching' : 'New spot' : 'Seen ×'+spot.count}{rarity && ' / '+rarity.name}</span>
        </button>
        {factsOpen && <div className="qi-record">
          <dl>{extra.map(([label,value,wide,id])=><div key={label} data-wide={wide || undefined}>
            <dt>{label}</dt><dd data-testid={id}>{value || '—'}</dd>
          </div>)}</dl>
          <p data-testid="inspect-registry-source">{infoPending ? 'Checking registry…' : info?.found ? 'Registry / '+info.source : 'No public registry record'}</p>
          {!photoSrc && <p data-testid="inspect-photo-state" data-busy={photoPending?'1':'0'}>{photoPending?'Checking photos…':'No photo on file'}</p>}
        </div>}
      </div>
    </div>
    <footer>
      {notice && <p role="alert" data-testid="inspect-action-notice">{notice.msg}</p>}
      <div>
        <button type="button" onClick={onEscort} disabled={frozen} data-testid="inspect-chase"
          title={watch ? 'Reposition into flight (F)' : 'Fly alongside with the cinematic camera (F)'}>
          <WingPair/>{frozen ? 'Signal frozen' : watch ? 'Join nearby' : 'Escort'}<kbd>F</kbd>
        </button>
        <button type="button" onClick={onWarp} disabled={!warpReady} data-testid="inspect-warp"
          title={watch ? 'Track from this viewpoint (G)' : 'Jump in behind this aircraft (G)'}>
          <Zap size={19}/>{!warpReady ? 'Syncing…' : watch ? 'Track camera' : 'Warp'}<kbd>G</kbd>
        </button>
      </div>
    </footer>
  </>;
}
