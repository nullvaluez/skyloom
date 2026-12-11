'use client';
/**
 * ONE WORLD GROUND mount (FlyScene's OW GROUND block). Mounted only while
 * oneWorld.ground is true. It installs the ground implementation behind
 * lib/fly/ground/index.js and points the terrain engine's DEM source at the
 * ground grid loader (lib/fly/ground/grid-loader.js); unmounting restores both.
 *
 * Layout effect: it runs in the commit that mounts the scene, before the first
 * frame walks the tile tree, so the first terrain tile is already a ground tile.
 */
import { useLayoutEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import { GROUND_GRID_TYPE, groundGridStats, registerGroundGrid, setGroundFine } from '@/lib/fly/ground/grid-loader';
import { groundMaterialStats } from '@/lib/fly/ground/material';
import { groundDetailStats, groundFrame, groundMaskStats, startGround } from '@/lib/fly/ground/runtime';
import { GROUND } from '@/lib/fly/ground/config';
import { SHOWCASE_DEM_TYPE } from '@/lib/fly/showcase-elevation';

export default function GroundLayer({ engine }) {
  useLayoutEffect(() => {
    const stop = startGround();
    const src = engine?.map?.demSource ?? null;
    const prevType = src?.dataType;
    // Where the previous world streamed the finer showcase elevation pack, the
    // ground grid blends the same pack at the same size (never coarser).
    setGroundFine(prevType === SHOWCASE_DEM_TYPE ? { root: GROUND.fine.root, size: src.flyShowcaseSize ?? 1024 } : null);
    if (src) src.dataType = registerGroundGrid();
    let statsKey = false;
    if (typeof window !== 'undefined') {
      try {
        Object.defineProperty((window.__flyStats ??= {}), 'ground', {
          configurable: true,
          enumerable: true,
          get: () => ({
            grid: { ...groundGridStats },
            mask: { ...groundMaskStats },
            detail: { ...groundDetailStats },
            material: { ...groundMaterialStats },
            demType: src?.dataType ?? null,
          }),
        });
        statsKey = true;
      } catch {
        /* diagnostics only */
      }
    }
    return () => {
      stop();
      setGroundFine(null);
      if (src && src.dataType === GROUND_GRID_TYPE) src.dataType = prevType;
      if (statsKey) {
        try {
          delete window.__flyStats.ground;
        } catch {
          /* diagnostics only */
        }
      }
    };
  }, [engine]);
  useFrame((state) => groundFrame(state.clock.elapsedTime));
  return null;
}
