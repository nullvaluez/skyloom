'use client';
import { useEffect, useRef } from 'react';
import { readReducedMotion } from '@/lib/fly/immersive';
import { AboveView } from '@/lib/fly/finish/address/above';
import { housePlace, roofAt, roofsOf } from '@/lib/fly/finish/address/finder';

/** The photograph from above behind the words of the map (EarthMap.jsx). place: of kind 'house'; onPlace(place): somebody has pointed at another roof; viewRef: for the stick. */
export default function Above({ place, onPlace, viewRef }) {
  const canvas = useRef(null), own = useRef(null);
  useEffect(() => {
    const el = canvas.current, v = (own.current = viewRef.current = new AboveView(el, { roofsOf, still: readReducedMotion() }));
    const turn = (e) => { e.preventDefault(); e.stopPropagation(); v.wheel(e.deltaMode ? e.deltaY * 30 : e.deltaY, e.clientX, e.clientY); };
    el.addEventListener('wheel', turn, { passive: false });
    return () => { el.removeEventListener('wheel', turn); v.end(); own.current = viewRef.current = null; };
  }, [viewRef]);
  const { house, wide } = place;
  useEffect(() => { own.current?.show(house, wide); }, [house, wide]);
  const point = (p) => { // what one sees lit is taken at once, the rest of what is known of it comes after
    if (!p) return;
    const taken = (r) => onPlace(housePlace({ ...house, ...r, on: r.ring ? 'roof' : 'point' })); // number and street stay: whoever points corrects the place, not the name
    roofAt(p.lat, p.lon, p.ring ? 0.5 : 4).then(taken, () => taken({ lat: p.lat, lon: p.lon, ring: null, ground: house.ground }));
  };
  return (
    <canvas ref={canvas} className="sk-above" aria-hidden="true" data-testid="address-above"
      onPointerDown={(e) => { if (e.button) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); own.current?.grab(e.clientX, e.clientY); }}
      onPointerMove={(e) => own.current?.move(e.clientX, e.clientY)} onPointerLeave={() => own.current?.leave()} onPointerCancel={() => own.current?.drop()} onPointerUp={() => point(own.current?.drop())} />
  );
}
