'use client';

import './launch-screen.css';

// Existing in-game capture. Keep the route fallback independent of Three.js.
const PHOTO = '/adventures/yosemite-valley.webp';

export function LoadingPhoto({ src = PHOTO }) {
  return <div className="loading-photo" aria-hidden="true" style={{ backgroundImage: `url("${src}")` }} />;
}

export function LoadingScene({ children }) {
  return (
    <div className="loading-scene">
      <LoadingPhoto />
      <div className="loading-copy">{children}</div>
      <p className="loading-credit">
        Yosemite Valley in Skyloom · © Esri, Maxar, Earthstar Geographics · Terrain © Esri · Flight data © adsb.lol
        <br />© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium
      </p>
    </div>
  );
}

export function LaunchScreen() {
  return (
    <div className="launch-screen" data-testid="launch-screen">
      <link rel="preload" as="image" href={PHOTO} fetchPriority="high" />
      <LoadingScene>
        <div className="loading-name" aria-label="Skyloom">Sky<span>loom</span></div>
        <p className="loading-caption" role="status">Preparing your flight…</p>
      </LoadingScene>
    </div>
  );
}
