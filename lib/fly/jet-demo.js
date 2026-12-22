// Reproduce the Manhattan capture without replacing the player's Continue
// flight. The dedicated URL stays intact so a reload restarts the comparison.
export function jetDemoLink(location, environment = process.env.NODE_ENV) {
  if (environment !== 'development' || !['localhost', '127.0.0.1', '[::1]'].includes(location?.hostname)) return null;
  if (new URLSearchParams(location.search).get('review') !== 'jet-demo') return null;
  return {
    ok: true, kind: 'at', aircraftId: 'f35', jetDemo: true,
    dest: {
      id: 'poi:jet-demo', name: 'Manhattan', region: 'New York', kind: 'city',
      lat: 40.7798, lon: -73.9739, altM: 435, headingDeg: 200,
    },
  };
}

export const JET_DEMO = jetDemoLink(globalThis.window?.location);

export function installJetWeather(win) {
  win.__flySunOverride = Date.UTC(2026, 11, 14, 17, 30);
  win.__flyWeatherOverride = {
    cloudCoverPct: 12, visM: 35000, windMps: 4, windDirDeg: 156,
    precip: 'none', precipMm: 0, tempC: 23,
  };
}

export function launchJetDemo(runtime, link) {
  if (!runtime.launchFreeFlight(link.aircraftId, link.dest)) return false;
  // Normal point launches enforce 450 m AGL. This known shot was captured
  // at 435 m MSL. Keep the arrival trim and the first camera pose together.
  const f = runtime.flight;
  f.pos.y = link.dest.altM;
  f.agl = f.pos.y - f.groundElev;
  f.armWarpTrim(f.pos.y);
  runtime.chaseRig.zoom = 1.15;
  runtime.simHold.add('jet-demo');
  return true;
}
