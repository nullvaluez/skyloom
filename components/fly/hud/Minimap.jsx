'use client';

import { useEffect, useRef } from 'react';
import { MINIMAP } from '@/lib/fly/fly-constants';
import { mercatorScale } from '@/lib/fly/coords';
import { buildPoiList } from '@/lib/fly/poi-data';
import { useFlyStore } from '@/stores/fly-store';
import { Zone } from '../LayoutRoot';
import { useDeviceLayout } from '@/hooks/use-device-layout';

// Military bases as small hollow triangles on the dial (Atlas round §4.2):
// the in-world letters stay clean white, so the minimap carries the kind.
let militaryPois = null;
function getMilitaryPois() {
  if (!militaryPois) militaryPois = buildPoiList().filter((p) => p.kind === 'military');
  return militaryPois;
}

/**
 * Small north-up situational canvas, redrawn at 5Hz: player wedge at the
 * center, live traffic as tinted dots, faint range rings. Reads the shared
 * runtime only — no React state per tick.
 */
export function Minimap({ runtime }) {
  const { isTouch } = useDeviceLayout();
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const group = canvas.closest('[data-photo-hidden]');
    const root = canvas.closest('[data-fly-root]');
    let ctx = null;
    const size = MINIMAP.sizePx;
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    const draw = () => {
      if (runtime.airportWatch?.active || group?.dataset.photoHidden === '1' || root?.hasAttribute('data-inspecting')
        || root?.hasAttribute('data-touch-panel') || (isTouch && runtime.operations?.runway)) return;
      const { traffic, flight } = runtime;
      if (!flight) return;
      if (!ctx) {
        // The first draw of this small 5 Hz dial blocked returning flights
        // for over ten seconds. Allocate its CPU surface once flight exists.
        ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        canvas.width = size * dpr;
        canvas.height = size * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      const c = size / 2;
      const r = c - 2;

      // dial — faint neon rim, matching the tracer/letter language
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(9, 9, 11, 0.55)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(62, 230, 255, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // range rings
      const pxPerM = r / MINIMAP.rangeM;
      ctx.strokeStyle = 'rgba(228, 228, 231, 0.10)';
      for (let d = MINIMAP.ringStepM; d < MINIMAP.rangeM; d += MINIMAP.ringStepM) {
        ctx.beginPath();
        ctx.arc(c, c, d * pxPerM, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(228, 228, 231, 0.6)';
      ctx.font = '600 9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('N', c, 11);

      if (!traffic) return;
      const k = mercatorScale(flight.latDeg);
      const lockedHex = useFlyStore.getState().lockedHex;

      // traffic dots (clip to the dial); the locked target gets a ring
      ctx.save();
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.clip();

      // military bases in range — hollow red triangles under the traffic
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
      ctx.lineWidth = 1.1;
      for (const poi of getMilitaryPois()) {
        const eastM = (poi.wx - flight.pos.x) / k;
        const northM = -(poi.wz - flight.pos.z) / k;
        if (Math.abs(eastM) > MINIMAP.rangeM || Math.abs(northM) > MINIMAP.rangeM) continue;
        const x = c + eastM * pxPerM;
        const y = c - northM * pxPerM;
        if (x < 0 || x > size || y < 0 || y > size) continue;
        ctx.beginPath();
        ctx.moveTo(x, y - 3.4);
        ctx.lineTo(x - 3, y + 2.4);
        ctx.lineTo(x + 3, y + 2.4);
        ctx.closePath();
        ctx.stroke();
      }
      const pulse = runtime.spicyPulse;
      const pulseLive = pulse && performance.now() < pulse.until;
      for (const it of traffic.items) {
        const eastM = (it.rx - flight.pos.x) / k;
        const northM = -(it.rz - flight.pos.z) / k;
        const x = c + eastM * pxPerM;
        const y = c - northM * pxPerM;
        if (x < 0 || x > size || y < 0 || y > size) continue;
        ctx.globalAlpha = Math.max(0.25, it.opacity);
        ctx.fillStyle = it.meta?.color || '#9ca3af';
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
        if (it.hex === lockedHex) {
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(x, y, 4.5, 0, Math.PI * 2);
          ctx.stroke();
        }
        // SPICY attention ring: expanding red pulse on a fresh rare contact
        if (pulseLive && it.hex === pulse.hex) {
          const u = (performance.now() / 700) % 1;
          ctx.strokeStyle = 'rgba(248, 113, 113, 0.95)';
          ctx.globalAlpha = (1 - u) * 0.9;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(x, y, 3.5 + u * 9, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      // player wedge (heading 0 = north = up)
      const hdg = flight.heading;
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate(hdg);
      ctx.fillStyle = '#fafafa';
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(-4.5, 5);
      ctx.lineTo(0, 2.5);
      ctx.lineTo(4.5, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    draw();
    const id = setInterval(draw, 1000 / MINIMAP.updateHz);
    return () => clearInterval(id);
  }, [runtime, isTouch]);

  // Desktop: bottom-right dial. Touch/phone (max-sm): the bottom corners
  // belong to the joystick + throttle, so the dial moves to the top-right
  // (below the compact stats strip) and shrinks — the fixed-resolution canvas
  // just scales, staying crisp.
  // Round 17: the offsets moved to MOBILE_UI.zones.minimap (identical values);
  // what stays here is the TRANSFORM, which belongs to the dial itself.
  // Landscape phone: 390px of height, so the dial shrinks further and tucks
  // under the compressed strip on the right, opposite the contracts chip.
  return (
    <Zone
      name="minimap"
      className="origin-bottom-right max-sm:origin-top-right max-sm:scale-[0.62] phone-land:origin-top-right phone-land:scale-50"
    >
      <canvas
        ref={canvasRef}
        style={{ width: MINIMAP.sizePx, height: MINIMAP.sizePx }}
        className={isTouch ? 'pointer-events-none rounded-full' : 'pointer-events-auto cursor-pointer rounded-full'}
        onClick={isTouch ? undefined : () => useFlyStore.getState().setAtlasOpen(true)}
        title={isTouch ? 'Nearby aircraft' : 'Open the Atlas (M)'}
        role={isTouch ? 'img' : 'button'}
        aria-label={isTouch ? 'Nearby aircraft minimap' : 'Open the Atlas'}
      />
    </Zone>
  );
}
