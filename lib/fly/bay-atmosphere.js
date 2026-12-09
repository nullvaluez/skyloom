// The solar disc, the reflected sky, the light on a wing and the air in front
// of a building all sample the same medium. These settings apply only to the
// opt-in Enhanced sky. Distances in the integrator are kilometres.
const unit = x => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => { const t = unit((x-a)/(b-a)); return t*t*(3-2*t); };

export function bayAtmosphereGrade(grade, enabled) {
  if (!enabled) return grade;
  // Forward scattering by large aerosol particles gives the low sun a tight
  // aureole. Energy stays in the normalized Mie phase function. Increasing
  // brightness at every azimuth would obscure the city outside the sun path.
  return { ...grade, mieG: .926, turbidity: 1.36, ozone: 1.12 };
}

export function baySkySaturation(authored, sunY, fog, overcast) {
  const day = smooth(-.07,.10,sunY);
  const clear = (1-unit(fog))*(1-.8*unit(overcast));
  const low = 1-smooth(.12,.48,sunY);
  return authored + day*clear*(.95-.20*low-authored);
}

export function bayBoundaryVisibility(env) {
  if (!env || !env.sunDir) return 1;
  const day = smooth(-.055,.12,env.sunDir[1]);
  const clear = (1-unit(env.fog||0))*(1-unit(env.overcast||0));
  // LOOK_ATMOS adds .20/km *in addition* to the physically integrated air.
  // In fine weather that hid mid-distance geometry and its cloud shadows.
  // Keep its outer horizon handoff and give observed fog its full density.
  return 1-.72*day*clear;
}
