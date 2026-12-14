// Loaded only by the local comparison server and the Playwright test.
// Feed the real traffic worker with repeatable, moving contacts. Keep all
// fixture saves separate from the player's origin (the server uses its own port).
(() => {
  const params = new URLSearchParams(location.search);
  const automatic = !params.has('measure');
  const weather = params.get('weatherReview');
  const city = params.has('cityReview') || !!weather;
  const west = params.get('cityReview')?.startsWith('west');
  const hillside = params.get('cityReview')?.startsWith('hills');
  window.__flySunOverride = Date.UTC(2026, 8, 17, 16, 20);
  window.__flyWeatherOverride = 'baseline';
  localStorage.setItem('fly-controls-seen', '1');
  localStorage.setItem('fly-sound-on', '0');
  localStorage.setItem('fly-f35-view', 'outside');
  localStorage.setItem('fly-quality-tier', (city && !weather && !params.get('cityReview').endsWith('-high')) || matchMedia('(pointer: coarse)').matches ? 'medium' : 'high');
  localStorage.setItem('fly-explorer-preferences-v1', JSON.stringify({ version: 1, settings: { tutorial: 'done' } }));
  const site = { id: 'poi:inspect-review', kind: 'city', region: 'California', name: 'San Francisco Bay',
    lat: 37.771, lon: -122.362, altM: 1280, headingDeg: 305 };
  if (city) Object.assign(site, west
    ? {lat:37.7930,lon:-122.3927,altM:1179.576,headingDeg:273}
    : {lat:37.7956,lon:-122.4039,altM:746.76,headingDeg:179});
  if (hillside) Object.assign(site,{lat:37.7315,lon:-122.4194,altM:438.912,headingDeg:185});
  if (weather) {
    // Same heading, altitude and speed as the Midtown report. Lock the sky
    // clock and replay the 15:15 UTC weather response in both builds.
    Object.assign(site, {id:'poi:manhattan-weather',name:'Manhattan',region:'New York',
      lat:40.743,lon:-74.002,altM:728.472,headingDeg:55});
    window.__flySunOverride = Date.UTC(2026,11,14,15,15);
    window.__flyWeatherOverride = {cloudCoverPct:weather==='clear'?0:100,visM:weather==='fog'?1200:23900,
      windMps:7.68,windDirDeg:156,precip:'none',precipMm:0,tempC:17.9};
    if (!automatic) window.__flyGovPin = 'hold';
  }
  // hex, call, type, tail, ahead, right, above, speed, route, category
  const flights = [
    ['a01c01', 'UAL438', 'B789', 'N38955', 1750, -260, 165, 326, 'KLAX', 'KSEA', 'A5'],
    ['a01c02', 'SWA821', 'B738', 'N8520Q', 3280, 920, -100, 314, 'KSAN', 'KPDX', 'A3'],
    ['a01c03', 'DAL219', 'A321', 'N302DN', 4790, -1410, 390, 347, 'KSFO', 'KJFK', 'A3'],
    ['a01c04', 'N781PT', 'C172', 'N781PT', 9900, 3100, 60, 110, null, null, 'A1'],
    ['a01c05', 'BAW285', 'B744', 'G-BNLY', 14600, 1800, 1230, 380, 'EGLL', 'KSFO', 'A5'],
  ];
  const start = performance.now();
  let epoch, origin;
  const traffic = () => {
    if (city) return [];
    const sim = window.__fly;
    if (!sim?.flight || window.__flyStore?.getState().screen !== 'flight' || window.__flyBoot?.pct !== 100 || sim.worldLoading) return [];
    if (!origin) {
      const g = sim.engine.worldToGeo(sim.flight.pos);
      origin = { lat: g.y, lon: g.x, altM: sim.flight.pos.y, heading: sim.flight.heading };
      epoch = performance.now();
    }
    const time = (performance.now() - epoch) / 1000;
    const a = origin.heading, s = Math.sin(a), c = Math.cos(a);
    return flights.map(([hex, flight, t, r, ahead, right, up, gs, , , category], i) => {
      const along = ahead + time * gs / 1.943844;
      const baro_rate = [240, 0, -540, 0, 180][i];
      const alt = Math.round((origin.altM + up) * 3.28084 + baro_rate * time / 60);
      return { hex, flight, r, t, category, type: 'adsb_icao', baro_rate, alt_geom: alt, alt_baro: alt,
        gs, track: (a * 180 / Math.PI + 360) % 360, seen: 0, seen_pos: 0,
        lat: origin.lat + (along*c - right*s) / 111320,
        lon: origin.lon + (along*s + right*c) / (111320 * Math.cos(origin.lat * Math.PI / 180)) };
    });
  };
  const real = window.fetch.bind(window);
  window.fetch = async (url, options) => {
    const u = new URL(url.url || url, location.href);
    if (u.origin !== location.origin || !u.pathname.startsWith('/api/aircraft')) return real(url, options);
    if (u.pathname === '/api/aircraft') return Response.json({ ac: traffic(), now: Date.now(), source: 'Review traffic' });
    const f = flights.find(([hex]) => u.pathname.includes('/' + hex + '/'));
    await new Promise(done => setTimeout(done, 700));
    if (u.pathname.endsWith('/route')) return Response.json({ origin: f?.[8], destination: f?.[9] });
    if (u.pathname.endsWith('/photo')) {
      // A successful late image only in the timing test. Local test image,
      // never passed off as a planespotter photograph in the playable demo.
      const hit = !automatic && f === flights[1];
      return Response.json({ photos: hit ? [{ thumbnail: { src: '/og/skyloom.jpg' }, photographer: 'Test fixture' }] : [] });
    }
    return Response.json(f ? { found: true, source: 'Sample record', registration: f[3], typeCode: f[2] } : { found: false });
  };
  let launched = false;
  const tick = setInterval(() => {
    const sim = window.__fly, store = window.__flyStore?.getState();
    if (performance.now() - start > 180000) clearInterval(tick);
    if (!sim?.launchSetup || !store) return;
    if (!launched) {
      launched = !!sim.launchSetup({ flightMode: 'free', aircraftId: weather ? 'flying-wing' : 'f35', dest: site });
      return;
    }
    if (city) {
      if (store.screen !== 'flight' || sim.worldLoading || window.__flyBoot?.pct !== 100) return;
      clearInterval(tick);
      const hold = () => {
        const distance = window.reviewDistance || 0;
        const bearing = site.headingDeg * Math.PI / 180;
        sim.flight.pos.copy(sim.engine.geoToWorld(site.lon+Math.sin(bearing)*distance/88000,
          site.lat+Math.cos(bearing)*distance/111320,site.altM));
        sim.flight.heading = site.headingDeg * Math.PI / 180;
        sim.flight.pitch = sim.flight.bank = 0;
        sim.flight.speed = (weather ? 421 : west ? 405 : hillside ? 400 : 537) / 1.943844;
        if (!automatic) requestAnimationFrame(hold);
      };
      hold();
      window.inspectReady = true;
      return;
    }
    if (!sim.traffic?.items?.some(t => t.hex === flights[0][0] && t.fix1) || sim.worldLoading) return;
    clearInterval(tick);
    window.inspectReady = true;
    if (automatic) setTimeout(() => {
      const now = window.__flyStore.getState();
      if (now.screen === 'flight' && !now.inspectHex && !window.__fly.escort) now.setInspectHex(flights[0][0]);
    }, 2300);
  }, 150);
})();
