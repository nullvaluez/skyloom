// Discrete first-flight actions, sampled from the live simulation by ExplorerGuide.
const lessons = new WeakSet();
export function startLesson(runtime) {
  lessons.add(runtime);
  return () => { lessons.delete(runtime); };
}
export const lessonActive = runtime => lessons.has(runtime);

export function newPilot(prefs, storage) {
  if (prefs.tutorial !== 'new') return false;
  try {
    const saved = storage ?? globalThis.window?.localStorage;
    return !['fly-first-flight-v1', 'fly-last-setup-v1', 'fly-aircraft', 'fly-f35-view'].some(key => saved?.getItem(key));
  } catch {
    return false;
  }
}

const lessonKey = 'skyloom-lesson-v1';
export function savedLesson() {
  try {
    const value = window.localStorage.getItem(lessonKey);
    if (['bank','climb','lock','atlas'].includes(value)) return value;
  } catch { /* Private storage unavailable. */ }
  return null;
}

export function createFirstFlight() {
  let step = savedLesson() ?? 'bank';
  let progress = 0, started = false;
  function remember(next) {
    step = next;
    progress = 0;
    try {
      if (next === 'done') window.localStorage.removeItem(lessonKey);
      else window.localStorage.setItem(lessonKey, next);
    } catch { /* The in-memory lesson still works. */ }
  }
  let altitude, epoch, crash, previousLock;
  let quietSince = null;
  let openedAtlas = false;
  const advance = next => {
    const completed = step;
    remember(next);
    return completed;
  };
  return {
    get progress() { return progress; },
    get step() { return step; },
    skip() {
      if (step === 'done') return null;
      remember('done');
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
      if (step === 'bank') {
        if (!started) { remember('bank'); started = true; }
        progress = Math.abs(s.bank) * 180 / Math.PI;
      }
      if (step === 'bank' && Math.abs(s.bank) >= Math.PI / 9) {
        altitude = s.altitude;
        return advance('climb');
      }
      if (step === 'climb') {
        altitude ??= s.altitude;
        progress = Math.max(0, s.altitude - altitude);
        if (progress >= 150) {
          previousLock = s.lock;
          return advance('lock');
        }
      } else if (step === 'lock') {
        const acquired = s.lock && s.lock !== previousLock && (s.eligibleLock || s.lock === s.nearest);
        previousLock = s.lock;
        if (acquired) return advance('done');
        if (s.nearest) quietSince = null;
        else {
          quietSince ??= s.now;
          if (s.now - quietSince >= 4000) remember('atlas');
        }
      }
      return null;
    },
  };
}
