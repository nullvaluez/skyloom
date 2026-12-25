'use client';

import { LoadingPass, PreparingFlight } from './title/Boarding';
import { MapSources } from './MapSources';
import './launch-screen.css';

// Existing in-game capture. Keep the route fallback independent of Three.js.
const PHOTO = '/adventures/yosemite-valley.webp';

export function LoadingPhoto({ src = PHOTO }) {
  return <div className="loading-photo" aria-hidden="true" style={{ backgroundImage: `url("${src}")` }} />;
}

export function LoadingScene({ children, still, name, backdrop, aircraftId, seed }) {
  return (
    <div className="loading-scene">
      {backdrop ?? <LoadingPhoto src={still?.src[1280]} />}
      <LoadingPass aircraftId={aircraftId} seed={seed ?? name ?? 'skyloom'}>{children}</LoadingPass>
      <div className="loading-credit">
        {backdrop ? 'Natural Earth' : <MapSources>
          {still ? <>{name} · {still.credit}</> : <span className="loading-source">
            Yosemite Valley in Skyloom · © Esri, Maxar, Earthstar Geographics · Terrain © Esri · Flight data © adsb.lol
            <br />© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium
          </span>}
        </MapSources>}
      </div>
    </div>
  );
}

export function LaunchScreen() {
  return (
    <div className="launch-screen" data-testid="launch-screen">
      <link rel="preload" as="image" href={PHOTO} fetchPriority="high" />
      <link rel="preload" as="font" href="/fonts/barlow-condensed-latin-700-normal.woff2" type="font/woff2" crossOrigin="anonymous" />
      <div className="first-words"><b>Skyloom</b></div>
      <LoadingScene>
        <div className="loading-name" aria-label="Skyloom">Sky<span>loom</span></div>
        <PreparingFlight />
      </LoadingScene>
    </div>
  );
}
