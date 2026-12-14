'use client';

import { useSyncExternalStore } from 'react';

// The URL pin is installed by page.js before the dynamic import. Match the
// default on the server without bringing the flight bundle into this shell.
const subscribe = () => () => {};
const previous = () => globalThis.window?.__flyQuickInspectOverride?.enabled === false;
const server = () => false;

/** Keep the first response useful while the much larger flight bundle loads.
 * No flight/Three imports: this must be available before that bundle is. */
export function LaunchScreen() {
  const legacy = useSyncExternalStore(subscribe, previous, server);
  if (!legacy) return (
    <div className="fixed inset-0 flex flex-col items-center justify-center gap-4 bg-[#0d1b2a] text-[#f5faff]"
      role="status" aria-live="polite" data-testid="launch-screen">
      <div className="text-4xl font-black italic tracking-[-.055em]">Sky<span className="text-[#8addfe]">loom</span></div>
      <div aria-hidden="true" className="h-1 w-32 -skew-x-12 bg-[#284259]">
        <div className="h-full w-1/3 animate-pulse bg-[#ffce62] motion-reduce:animate-none" />
      </div>
      <p className="text-sm text-[#afc3d4]">Preparing your flight…</p>
    </div>
  );
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center gap-4 bg-[#04060f] text-[#eef5ff]" role="status" aria-live="polite" data-testid="launch-screen">
      <div className="text-3xl font-bold uppercase tracking-[0.28em]">Skyloom</div>
      <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#8fa0bf]/30 border-t-[#eef5ff] motion-reduce:animate-none" aria-hidden="true" />
      <p className="text-sm text-[#8fa0bf]">Preparing your flight…</p>
    </div>
  );
}
