'use client';

import { createContext, use } from 'react';

export const BootReady = createContext(false);
export const BootStatus = createContext(null);

// Only this slot needs to render when the percentage changes.
export function TitleLoadingStatus({ destination, progress }) {
  const boot = use(BootStatus);
  if (boot || !destination) return boot;
  return (
    <div className="loading-status">
      <div className="loading-caption">
        <span role="status">Loading {destination}</span>
        <span>{progress}%</span>
      </div>
      <progress aria-label="Destination loading" value={progress} max="100" />
    </div>
  );
}

export function LoadingChoices({ retry, reduced, hold }) {
  return (
    <div className="loading-choices">
      <p role="status">{hold ? 'Flight held until the aircraft and ground are ready.' : 'Scenery is taking longer than usual.'}</p>
      <div>
        <button type="button" onClick={retry}>Retry loading</button>
        {hold ? <button type="button" onClick={() => window.location.assign('/')}>Return to title</button>
          : <button type="button" onClick={reduced}>Continue with reduced detail</button>}
      </div>
    </div>
  );
}
