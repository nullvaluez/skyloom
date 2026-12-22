'use client';

import dynamic from 'next/dynamic';
import { useEffect, useSyncExternalStore } from 'react';
import { FAST_START_ON, FAST_START_ACTIVE } from '@/lib/fly/launch-pass';
import { isPhoneClass } from '@/lib/fly/device-class';
import { useTitleShellStore } from '@/stores/title-shell-store';
import { TitleShell } from '@/components/title/TitleShell';
import { prepareSceneryWorkers } from '@/lib/fly/worker-cache-guard';
import { prepareGpuInfo } from '@/lib/fly/gpu-info-prewarm';
import { LaunchScreen } from '@/components/LaunchScreen';
import { JET_DEMO, installJetWeather } from '@/lib/fly/jet-demo';

// Deep links already have a destination and must not wait at a menu.
function showShell() {
  if (JET_DEMO || !FAST_START_ON || window.__flyTitleBypass) return false;
  const query = new URLSearchParams(location.search);
  return !['fly', 'at', 'watch', 'journey', 'captureTitle'].some(key => query.has(key));
}
const subscribe = () => () => {};
const server = () => null;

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
    if (JET_DEMO) installJetWeather(window);
    // Download in parallel where supported. Evaluation still waits for both
    // the worker guard and the device policy input.
    return import(/* webpackPreload: true */ '@/components/fly/FlyMode').then((mod) => mod.FlyMode);
  },
  {
    ssr: false,
    loading: () => showShell() ? null : <LaunchScreen />,
  }
);

function Engine() {
  const requested = useTitleShellStore(s => s.engine !== 'idle');
  const waiting = useTitleShellStore(s => !!s.intent);
  useEffect(() => {
    if (requested) return;
    const start = () => useTitleShellStore.setState({ engine: 'loading' });
    if (waiting) return start();
    if (isPhoneClass() && !FAST_START_ACTIVE.phoneLive) return;
    if (!FAST_START_ACTIVE.idleImportDesktop) return start();
    if (window.requestIdleCallback) {
      const id = requestIdleCallback(start, { timeout: 350 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(start, 0);
    return () => clearTimeout(id);
  }, [requested, waiting]);
  return requested ? <FlyMode onClose={restart} /> : null;
}

function restart() {
  window.location.reload();
}

export default function Home() {
  const shell = useSyncExternalStore(subscribe, showShell, server);
  if (shell === null) return <LaunchScreen />;
  return shell ? <TitleShell><Engine /></TitleShell> : <FlyMode onClose={restart} />;
}
