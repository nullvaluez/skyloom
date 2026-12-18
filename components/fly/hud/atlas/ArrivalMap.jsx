'use client';

import { useEffect, useRef } from 'react';
import { loadCoastlines } from '@/lib/fly/atlas/coastlines';
import { ATLAS_MAP } from './atlas-tokens';
import { readReducedMotion } from '@/lib/fly/immersive';

// Position the Atlas coastline around the actual destination. The camera can
// cross the date line, so unwrap each polyline about that longitude.
export function ArrivalMap({ lat, lon }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    let active = true;
    const draw = lines => {
      if (!active) return;
      const w = canvas.width = Math.max(1, canvas.clientWidth);
      const h = canvas.height = Math.max(1, canvas.clientHeight);
      const scale = Math.max(w, h) / 65;
      ctx.fillStyle = ATLAS_MAP.ocean;
      ctx.fillRect(0, 0, w, h);
      ctx.translate(w / 2, h / 2);
      ctx.strokeStyle = ATLAS_MAP.graticule;
      ctx.beginPath();
      for (let n = -35; n <= 35; n += 5) {
        ctx.moveTo(n * scale, -h); ctx.lineTo(n * scale, h);
        ctx.moveTo(-w, n * scale); ctx.lineTo(w, n * scale);
      }
      ctx.stroke();
      ctx.strokeStyle = ATLAS_MAP.coast;
      ctx.beginPath();
      for (const line of lines) {
        let prev;
        for (let i = 0; i < line.length; i += 2) {
          const dx = ((line[i] - lon + 540) % 360) - 180;
          const x = dx * scale, y = (lat - line[i + 1]) * scale;
          if (i === 0 || Math.abs(dx - prev) > 180) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
          prev = dx;
        }
      }
      ctx.stroke();
      ctx.fillStyle = '#ffd283';
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, 2 * Math.PI); ctx.fill();
      ctx.strokeStyle = ctx.fillStyle;
      ctx.beginPath(); ctx.arc(0, 0, 14, 0, 2 * Math.PI); ctx.stroke();
    };
    const lines = loadCoastlines();
    const redraw = () => lines.then(draw);
    redraw();
    window.addEventListener('resize', redraw);
    const move = !readReducedMotion() && canvas.animate(
      [{ transform:'scale(1)' }, { transform:'scale(1.75)' }],
      { duration:3200, easing:'ease-out', fill:'forwards' },
    );
    return () => {
      active = false;
      window.removeEventListener('resize', redraw);
      if (move) move.cancel();
    };
  }, [lat, lon]);
  return <canvas ref={ref} aria-hidden="true" className="arrival-map" />;
}
