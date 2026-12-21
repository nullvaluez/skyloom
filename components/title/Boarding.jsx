import { passBarcode, passFlightNo } from '@/lib/fly/title-tour';
import { FLEET_PRESENTATION } from '@/lib/fly/fleet-aircraft.mjs';

// Transparent renders of the in-game fleet. No canvas or GLB in the startup bundle.
export function AircraftArt({ id }) {
  const slug = FLEET_PRESENTATION[id]?.slug ?? 'vector';
  return <div className="boarding-aircraft" aria-hidden="true"
    style={{ backgroundImage: `url("/boarding/${slug}.webp")` }} />;
}

export function PassHeader({ seed }) {
  const bars = passBarcode(seed, 110);
  return (
    <div className="boarding-header">
      <span>Boarding pass</span>
      <span>{passFlightNo(seed)}</span>
      <svg viewBox="0 0 110 20" preserveAspectRatio="none" aria-hidden="true">
        {bars.map(b => <rect key={b.x} x={b.x} width={b.w} height="20" fill="currentColor" />)}
      </svg>
    </div>
  );
}

export function LoadingPass({ aircraftId, seed, children }) {
  return (
    <div className="boarding-wait">
      <AircraftArt id={aircraftId} />
      <div className="boarding-ticket loading-copy">
        <PassHeader seed={seed} />
        {children}
      </div>
    </div>
  );
}

export function PreparingFlight() {
  return (
    <div className="loading-status">
      <p className="loading-caption" role="status">Preparing your flight…</p>
      <progress aria-label="Preparing your flight" />
    </div>
  );
}
