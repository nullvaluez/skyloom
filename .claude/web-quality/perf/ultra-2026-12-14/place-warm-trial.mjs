// Rejected experiment, confined to the audit. Let the browser prepare the place-name filter pipelines while the opaque
// boot surface is already up. These samples never participate in HUD layout,
// capture input, gate readiness, or survive the start of the reveal.
export function warmPlaceFilters(host) {
  if (!host || !host.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const animations = [];
  // The moving fractional translation, narrow and wide glyph runs and
  // changing kernel widths matter. A fixed blur behind an opaque sibling
  // can be culled before it ever exercises the browser's raster path.
  for (const name of ['Paris', 'Saint-Denis', 'Le Bourget Airport', 'Aéroport de Paris-Charles de Gaulle']) {
    const group = document.createElement('div');
    group.style.cssText = 'position:relative;display:flex;align-items:center;flex-direction:column;left:50%;transform:translateX(-50%);width:max-content';
    host.appendChild(group);
    const text = document.createElement('span');
    text.className = 'calm-place-name';
    text.textContent = name;
    text.style.cssText = 'font:italic 900 clamp(17px,1.05vw,21px)/1.1 var(--flight-font,sans-serif);white-space:nowrap;' +
      'color:var(--flight-white,white);letter-spacing:-.022em;padding-inline-end:.1em;text-shadow:0 1px 4px #051528b0,0 3px 15px #05152880';
    group.appendChild(text);
    animations.push(text.animate([
      { opacity: 0, letterSpacing: '.42em', filter: 'blur(3px)' },
      { opacity: 1, letterSpacing: '-.022em' },
    ], { duration: 900, delay: animations.length * 90, easing:'cubic-bezier(.16,1,.3,1)', iterations: 4 }));
  }
  const clear = () => {
    for (const animation of animations) animation.cancel();
    host.replaceChildren();
  };
  animations.at(-1).onfinish = clear;
  return clear;
}
