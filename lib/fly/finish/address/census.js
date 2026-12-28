/**
 * Where no open register has a house, the geocoder of the US Census knows its block: no key, and only after somebody has pressed the words that say where his address goes. Its answer
 * comes as a script (the service lets no page read it otherwise), so it runs in a frame of its own that can reach nothing of the game, and only numbers and a line of text come out.
 */
const HOST = 'https://geocoding.geo.census.gov';
export const CENSUS = { host: 'geocoding.geo.census.gov', patience: 15000 };

/** line: the address in one line. Returns [{ lat, lon, line }], the best first; throws when nobody answers. */
export function askCensus(line, { patience = CENSUS.patience } = {}) {
  return new Promise((resolve, reject) => {
    const id = Math.random().toString(36).slice(2), frame = document.createElement('iframe'), url = `${HOST}/geocoder/locations/onelineaddress?address=${encodeURIComponent(line)}&benchmark=Public_AR_Current&format=jsonp&callback=heard`;
    const end = (f, v) => { clearTimeout(timer); window.removeEventListener('message', hear); frame.remove(); f(v); }, timer = setTimeout(() => end(reject, new Error('the Census does not answer')), patience);
    const hear = (e) => {
      if (e.source !== frame.contentWindow || e.data?.id !== id) return; if (!Array.isArray(e.data.list)) return end(reject, new Error('the Census does not answer'));
      end(resolve, e.data.list.slice(0, 4).map((m) => ({ lat: Number(m[0]), lon: Number(m[1]), line: String(m[2] ?? '').slice(0, 120) })).filter((m) => Math.abs(m.lat) <= 85 && Math.abs(m.lon) <= 180 && (m.lat || m.lon)));
    };
    window.addEventListener('message', hear);
    Object.assign(frame, { hidden: true, title: 'US Census', referrerPolicy: 'no-referrer' }); frame.setAttribute('sandbox', 'allow-scripts'); frame.style.display = 'none';
    frame.srcdoc = `<meta name="referrer" content="no-referrer"><script>const tell=(list)=>parent.postMessage({id:'${id}',list},'*');function heard(d){try{tell(d.result.addressMatches.map((m)=>[m.coordinates.y,m.coordinates.x,m.matchedAddress]))}catch{tell(null)}}</script><script src="${url.replace(/&/g, '&amp;')}" onerror="tell(null)"></script>`;
    document.body.append(frame);
  });
}
