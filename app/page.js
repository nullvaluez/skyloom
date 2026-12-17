'use client';

import dynamic from 'next/dynamic';
import { installUrlFlags } from '@/lib/fly/fly-pins';
import { prepareSceneryWorkers } from '@/lib/fly/worker-cache-guard';
import { prepareGpuInfo } from '@/lib/fly/gpu-info-prewarm';
import { LaunchScreen } from '@/components/LaunchScreen';

// TRUE EARTH: `?flags=` must become pins before any Fly module reads one, and
// this module evaluates before the lazily imported FlyMode tree.
if (typeof window !== 'undefined') installUrlFlags(window);

// Let the server-rendered cover reach the compositor before a GPU context
// can stall the driver. A hidden page may never receive an animation frame.
function firstPaint() {
  if (document.hidden || performance.getEntriesByName('first-contentful-paint').length) return;
  return new Promise(resolve => {
    const timeout = setTimeout(resolve, 120);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      clearTimeout(timeout);
      resolve();
    }));
  });
}

// Round 9 (fly-only pivot): the game IS the app. FlyMode mounts directly —
// no ui-store gate, no header/sidebar chrome. The dynamic() fallback is a
// lightweight status: FlyMode's own BootScreen takes over the moment the three.js
// bundle lands (window.__flyBoot is the boot progress contract).
const FlyMode = dynamic(
  async () => {
    // Retire a stale shell before it can give terrain workers the traffic API.
    // The usual idle registration happens too late to protect this page load.
    await Promise.all([prepareSceneryWorkers(), firstPaint()]);
    // Keep driver context initialization off the UI thread, and prime the
    // GPU identity before any flight import/render can latch its tier.
    await prepareGpuInfo();
    // Download in parallel where supported. Evaluation still waits for both
    // the worker guard and the device policy input.
    return import(/* webpackPreload: true */ '@/components/fly/FlyMode').then((mod) => mod.FlyMode);
  },
  {
    ssr: false,
    loading: LaunchScreen,
  }
);

export default function Home() {
  return (
    // "Exit" now means a fresh boot — there is no 2D tracker to fall back to.
    <FlyMode onClose={() => window.location.reload()} />
  );
}
