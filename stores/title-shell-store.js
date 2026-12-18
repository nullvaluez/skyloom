'use client';

import { create } from 'zustand';

// One confirmation can be waiting when the engine arrives. Only the flight
// side consumes it, including when React replays a mount effect.
export const useTitleShellStore = create((set, get) => ({
  engine: 'idle',
  intent: null,
  passState: 'idle',
  liveVisible: false,
  commit(kind, id = null) {
    if (get().intent || !['continue', 'fly', 'mode'].includes(kind)) return false;
    set({ intent: { kind, id }, passState: 'boarding' });
    return true;
  },
  takeIntent() {
    const { engine, intent } = get();
    if (engine !== 'ready' || !intent) return null;
    set({ intent: null, passState: 'torn' });
    return intent;
  },
}));
