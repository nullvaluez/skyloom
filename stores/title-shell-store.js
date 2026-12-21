'use client';

import { create } from 'zustand';

// A held key can repeat even after the engine consumes the pending intent.
// Reopen confirmation only on a failed launch or a return to the title.
export const useTitleShellStore = create((set, get) => ({
  engine: 'idle',
  intent: null,
  passState: 'idle',
  liveVisible: false,
  watchRequested: false,
  commit(kind, id = null) {
    if (get().passState !== 'idle' || !['continue', 'fly', 'mode'].includes(kind)) return false;
    set({ intent: { kind, id }, passState: 'boarding' });
    return true;
  },
  takeIntent() {
    const { engine, intent } = get();
    if (engine !== 'ready' || !intent) return null;
    set({ intent: null, passState: 'torn' });
    return intent;
  },
  resetPass() {
    set({ intent: null, passState: 'idle' });
  },
}));
