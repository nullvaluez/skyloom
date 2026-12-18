// Discrete first-flight actions, sampled from the live simulation by ExplorerGuide.
export function newPilot(prefs, storage) {
  if (prefs.tutorial !== 'new') return false;
  try {
    const saved = storage ?? globalThis.window?.localStorage;
    return !['fly-first-flight-v1', 'fly-last-setup-v1', 'fly-aircraft', 'fly-f35-view'].some(key => saved?.getItem(key));
  } catch {
    return false;
  }
}

export function createFirstFlight() {
  let step = 'bank';
  let altitude, epoch, crash, previousLock;
  let quietSince = null;
  let openedAtlas = false;
  const advance = next => {
    const completed = step;
    step = next;
    return completed;
  };
  return {
    get step() { return step; },
    skip() {
      if (step === 'done') return null;
      step = 'done';
      return 'skip';
    },
    sample(s) {
      if (step === 'done') return null;
      if (step === 'atlas' && s.atlasOpen) openedAtlas = true;
      const relocated = s.epoch !== epoch || s.crash !== crash;
      if (relocated) {
        const picked = step === 'atlas' && openedAtlas && epoch !== undefined && epoch !== s.epoch && crash === s.crash;
        epoch = s.epoch;
        crash = s.crash;
        altitude = undefined;
        quietSince = null;
        previousLock = s.lock;
        if (picked) return advance('done');
      }
      if (!s.atlasOpen && s.active) openedAtlas = false;
      if (!s.active) {
        quietSince = null;
        previousLock = s.lock;
        return null;
      }
      if (step === 'bank' && Math.abs(s.bank) > Math.PI / 9) {
        altitude = s.altitude;
        return advance('climb');
      }
      if (step === 'climb') {
        altitude ??= s.altitude;
        if (s.altitude - altitude >= 150) {
          previousLock = s.lock;
          return advance('lock');
        }
      } else if (step === 'lock') {
        const acquired = s.nearest && s.lock === s.nearest && s.lock !== previousLock;
        previousLock = s.lock;
        if (acquired) return advance('done');
        if (s.nearest) quietSince = null;
        else {
          quietSince ??= s.now;
          if (s.now - quietSince >= 4000) step = 'atlas';
        }
      }
      return null;
    },
  };
}
