'use client';

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PHOTO } from '@/lib/fly/fly-constants';
import { attributionsFor } from '@/lib/fly/tile-sources';
import { registerRuntimeActions } from '@/lib/fly/runtime-bus';
import { useFlyStore } from '@/stores/fly-store';
import { adventurePhotoFrame } from '@/lib/fly/adventure-photo';
import { encounterPhotoFrame } from '@/lib/fly/encounter-photo';
import { saveMemoryPhoto } from '@/lib/fly/encounter-photo';
import { keptAt } from '@/lib/fly/exploration.mjs';
import { useExplorationStore } from '@/stores/exploration-store';
import { Matrix4, Vector2 } from 'three';
import { holdGovernor } from '@/lib/fly/frame-api';
import { track } from '@/lib/fly/analytics';
import { getComposer } from '@/lib/fly/step-safe';
import { FINISH_FLIGHT_ON } from '@/lib/fly/finish-line';
import { creditLine } from '@/lib/fly/finish/flight/credit-line';
import { lightBlock, lightFeature, lightTouch } from '@/lib/fly/ship-light';
import { glPhotoLimits, photoExportPlan, photoHiresActive, photoTileMatrix } from '@/lib/fly/photo-hires';
import { beat } from '@/lib/fly/finish/pace/beat';

/**
 * Round 17 — the shutter.
 *
 * WHY THIS IS A useFrame SUBSCRIBER AND NOT A CLICK HANDLER
 * ---------------------------------------------------------
 * Two facts about this canvas decide the whole design:
 *
 *  1. `FlyCanvas` does NOT set `preserveDrawingBuffer`. The WebGL drawing
 *     buffer is therefore valid only until the frame is composited — any read
 *     from a later task (a click handler, a promise continuation, a timeout)
 *     gets a cleared/undefined buffer.
 *  2. `Effects` mounts an EffectComposer, which takes over rendering at
 *     useFrame priority 1 with R3F's auto-render disabled. So the graded
 *     image (bloom → grade → ACES) only exists AFTER that pass. A naive
 *     `gl.render(scene, camera)` would re-render the raw scene and export an
 *     UNGRADED frame that looks nothing like what the player is seeing.
 *
 * Both are satisfied by one thing: read the canvas from a useFrame subscriber
 * at a HIGHER priority than the composer (PHOTO.capturePriority = 100), in
 * the same rAF task, immediately after the composer has drawn.
 *
 * The read itself is `ctx.drawImage(gl.domElement, …)` onto a one-shot 2D
 * canvas — a synchronous pixel copy, unlike `toBlob`'s "snapshot now, encode
 * in parallel" contract, which is correct per spec but leaves the moment of
 * capture to the engine. Once the pixels are in a 2D canvas they are ours,
 * and the watermark + PNG encode can take as long as they like.
 *
 * The attribution is BAKED IN because the exported file leaves the app: Esri's
 * terms follow the pixels, not the page. It comes from the same
 * ATTRIBUTIONS_BY_STYLE table AttributionBar renders — one source of truth.
 */
export function PhotoCapture({runtime}) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  // { resolve, reject, t0 } — set by the action, drained by the frame below.
  const pendingRef = useRef(null);
  // SHIP PASS LIGHT (PHOTO_HIRES): the governor hold, released a few frames
  // after the supersampled frame (its long delta lands in the NEXT frame).
  const holdRef = useRef(null);
  useEffect(() => () => { holdRef.current?.release(); holdRef.current = null; }, []);

  useEffect(() => {
    // `options.scale` (SHIP PASS LIGHT, PHOTO_HIRES): 'auto' or a number asks
    // for a supersampled export; absent (the lounge, harnesses) or with the
    // flag off, the drawing buffer exactly as before.
    const capturePhoto = (options) =>
      new Promise((resolve, reject) => {
        // A second request while one is in flight simply replaces it: the
        // shutter is idempotent within a frame, and the old promise would
        // otherwise dangle forever.
        pendingRef.current?.reject?.(new Error('superseded'));
        let settled=false;
        const timeout=setTimeout(()=>{settled=true;reject(new Error('Photo timed out. Resume the scene and try again.'));},15000);
        pendingRef.current = { get settled(){return settled;}, resolve:value=>{clearTimeout(timeout);settled=true;resolve(value);}, reject:error=>{clearTimeout(timeout);settled=true;reject(error);}, t0: performance.now(), scale: options?.scale, canvas: options?.canvas, picked: () => clearTimeout(timeout) };
      });
    registerRuntimeActions({ capturePhoto });
    return () => {
      // The bus nulls handles on FlyScene's cleanup; ours is separate, so
      // clear the in-flight request explicitly or a caller hangs.
      pendingRef.current?.reject?.(new Error('photo capture unmounted'));
      pendingRef.current = null;
      registerRuntimeActions({ capturePhoto: null });
    };
  }, []);

  useFrame(() => beat.canvas(() => {
    const hold = holdRef.current;
    if (hold && --hold.frames <= 0) { hold.release(); holdRef.current = null; }
    const req = pendingRef.current;
    if (!req) return;
    pendingRef.current = null;
    if(req.settled)return;

    try {
      const src = gl.domElement;
      let w = src.width;
      let h = src.height;
      if (!w || !h) throw new Error('canvas has no drawing buffer');

      // --- SAME TASK, immediately after the composer pass -----------------
      // SHIP PASS LIGHT (PHOTO_HIRES): a supersampled frame when asked for
      // and allowed; otherwise (and always with the flag off) the drawing
      // buffer exactly as before.
      const fly = useFlyStore.getState();
      const hires = req.scale !== undefined && photoHiresActive({ tier: fly.qualityTier, preset: fly.qualityPreset })
        ? photoExportPlan({ bufW: w, bufH: h, request: req.scale, budget: lightFeature('PHOTO_HIRES', { tier: fly.qualityTier, preset: fly.qualityPreset }).budget, limits: glPhotoLimits(gl), touch: lightTouch() })
        : null;
      let out;
      if (req.canvas) { // FINISH_SCREENS has taken the picture itself (finish/screens/photo.js)
        out = req.canvas;
        w = out.width;
        h = out.height;
      } else if (hires && hires.scale > 1) {
        // The 15 s timeout guards a scene that never draws the request; this
        // frame has it now, and a slow GPU's long supersampled frame must not
        // reject a photo that is about to land.
        req.picked();
        holdRef.current?.release();
        const block = lightBlock('PHOTO_HIRES');
        holdRef.current = { release: holdGovernor('photo-hires'), frames: Math.max(1, block.releaseFrames ?? 3) };
        out = renderHires(gl, camera, hires, block);
        w = out.width;
        h = out.height;
      } else {
        out = document.createElement('canvas');
        out.width = w;
        out.height = h;
        out.getContext('2d').drawImage(src, 0, 0);
      }
      const ctx = out.getContext('2d');
      const observationCapture=!!runtime?.airportWatch?.active||runtime?.escort?.source==='airport';
      const adventureFrame=adventurePhotoFrame(runtime,useFlyStore.getState().warpEpoch);
      const encounterFrame=encounterPhotoFrame(runtime,useFlyStore.getState().warpEpoch);
      const geo=runtime?.geo;
      const dest=runtime.flightPlanDest;
      const nearby=dest&&geo&&Math.abs(dest.lat-geo.y)<.2&&Math.abs(dest.lon-geo.x)<.2;
      const memory=Number.isFinite(geo?.x)&&Number.isFinite(geo?.y)?{id:`photo:${Date.now()}:${Math.random().toString(36).slice(2,8)}`,...keptAt(runtime),at:Date.now(),name:nearby?dest.name:`${geo.y.toFixed(2)}°, ${geo.x.toFixed(2)}°`}:null;
      // From here on the pixels are in a 2D canvas — the WebGL buffer may go.

      const mapStyle = useFlyStore.getState().mapStyle;
      if (FINISH_FLIGHT_ON) { const line = creditLine(w, h); ctx.drawImage(line, 0, h - line.height); } // FINISH LINE
      else drawWatermark(ctx, w, h, mapStyle);

      const filename = photoFilename();
      out.toBlob((blob) => {
        if(req.settled)return;
        try {
        const ms = Math.round(performance.now() - req.t0);
        if (!blob) {
          req.reject(new Error('PNG encode failed'));
          return;
        }
        if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
          const stats = (window.__flyStats ??= {});
          stats.photo = {
            captures: (stats.photo?.captures ?? 0) + 1,
            watermark: true,
            ms,
            w,
            h,
            bytes: blob.size,
            style: mapStyle,
            ...(hires ? { hires: { scale: hires.scale, tiles: hires.tiles, renderMs: out.hiresMs } } : {}),
          };
        }
        // Analytics (RELEASE's sanitizer decides what, if anything, leaves).
        track('photo_taken');
        if(!observationCapture)runtime?.adventures?.photo(adventureFrame,blob);
        if(!observationCapture)runtime?.encounters?.photo(encounterFrame,blob);
        if(memory&&!observationCapture){useExplorationStore.getState().record('photo',memory);saveMemoryPhoto(blob).then(thumbnail=>{if(thumbnail)useExplorationStore.getState().attachThumbnail(memory.id,thumbnail);}).catch(()=>{});}
        req.resolve({ blob, filename, width: w, height: h, ms });
        } catch(error) { req.reject(error instanceof Error?error:new Error(String(error))); }
      }, 'image/png');
    } catch (err) {
      req.reject(err instanceof Error ? err : new Error(String(err)));
    }
  }), PHOTO.capturePriority);

  return null;
}

/**
 * SHIP PASS LIGHT (PHOTO_HIRES): one frame at the export size, inside this
 * rAF task. The renderer's pixel ratio and the composer's buffers go up for
 * the frame (or, past the GL limits, the frame is drawn in tiles through the
 * camera's view offset), the result is copied into a 2D canvas, and the
 * renderer, the composer and the visible frame are restored before the task
 * ends. A WebGL context loss rejects the photo instead of exporting garbage.
 */
function renderHires(gl, camera, plan, block) {
  const composer = getComposer() ?? (typeof window !== 'undefined' ? window.__flyComposer : null);
  if (!composer) throw new Error('No composer to render the photo.');
  const css = gl.getSize(new Vector2()), pr = gl.getPixelRatio();
  // Tiles narrow the camera's OWN projection in clip space (whatever composed
  // it: TRUE_SCALE, a view offset), and the exact matrices come back after.
  const projection = camera.projectionMatrix.clone(), inverse = camera.projectionMatrixInverse.clone();
  const tile = new Matrix4();
  const settle = Math.max(0, block.settleFrames ?? 1);
  const t0 = performance.now();
  const out = document.createElement('canvas');
  let ctx = null;
  try {
    const n = plan.tiles;
    gl.setPixelRatio((pr * plan.scale) / n);
    composer.setSize(css.x, css.y);
    const tw = gl.domElement.width, th = gl.domElement.height;
    out.width = tw * n;
    out.height = th * n;
    ctx = out.getContext('2d');
    for (let ty = 0; ty < n; ty++) {
      for (let tx = 0; tx < n; tx++) {
        if (n > 1) {
          photoTileMatrix(n, tx, ty, tile);
          camera.projectionMatrix.multiplyMatrices(tile, projection);
          camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        }
        for (let i = 0; i <= settle; i++) composer.render(0);
        if (gl.getContext().isContextLost()) throw new Error('The graphics context was lost while taking the photo.');
        ctx.drawImage(gl.domElement, tx * tw, ty * th);
      }
    }
  } finally {
    camera.projectionMatrix.copy(projection);
    camera.projectionMatrixInverse.copy(inverse);
    gl.setPixelRatio(pr);
    composer.setSize(css.x, css.y);
    // The visible frame: the canvas was resized (and so cleared) above.
    composer.render(0);
  }
  out.hiresMs = Math.round(performance.now() - t0);
  return out;
}

/**
 * `skyloom-photo-<ISO timestamp>.png`, with the colons/dots ISO 8601 insists
 * on folded to dashes — Windows refuses `:` in a filename and Chrome silently
 * rewrites the download, which would make the saved name unpredictable.
 */
function photoFilename() {
  const iso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z').replace(/[:.]/g, '-');
  return `skyloom-photo-${iso}.png`;
}

/** Bottom-left credit plate: SKYLOOM over the active style's data credits. */
function drawWatermark(ctx, w, h, mapStyle) {
  const wm = PHOTO.watermark;
  const list = attributionsFor(mapStyle, useFlyStore.getState().trafficSource);
  const credit = list.map((a) => a.label).join('  ·  ');

  // Scale with the export so a 4K capture doesn't get a 15px credit line and
  // a phone capture doesn't get a banner.
  const s = Math.max(0.65, Math.min(1.6, w / 1600));
  const fontPx = Math.max(wm.minFontPx, Math.round(wm.fontPx * s));
  const brandPx = Math.round(fontPx * 1.15);
  const pad = Math.round(wm.padPx * s);
  const sp = Math.round(wm.scrimPadPx * s);
  const gap = Math.round(wm.lineGapPx * s);

  const monoFont = `${fontPx}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  const brandFont = `600 ${brandPx}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;

  ctx.save();
  ctx.textBaseline = 'top';
  ctx.font = brandFont;
  const brandW = ctx.measureText(wm.brand).width;
  ctx.font = monoFont;
  const creditW = ctx.measureText(credit).width;

  const boxW = Math.min(w - pad * 2, Math.max(brandW, creditW) + sp * 2);
  const boxH = brandPx + gap + fontPx + sp * 2;
  const boxX = pad;
  const boxY = h - pad - boxH;

  ctx.fillStyle = `rgba(4, 6, 13, ${wm.scrimAlpha})`;
  roundRect(ctx, boxX, boxY, boxW, boxH, Math.round(6 * s));
  ctx.fill();

  ctx.font = brandFont;
  ctx.fillStyle = wm.brandColor;
  ctx.fillText(wm.brand, boxX + sp, boxY + sp);
  ctx.font = monoFont;
  ctx.fillStyle = wm.color;
  ctx.fillText(credit, boxX + sp, boxY + sp + brandPx + gap, boxW - sp * 2);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  // Not every browser this ships to has ctx.roundRect (Safari < 16.4).
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
