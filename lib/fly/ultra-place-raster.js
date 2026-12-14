// Chrome's first raster of the letter-spaced, shadowed blur can synchronously
// block the graphics queue. Exercise it only while the real loading screen
// is already up. Static filters and one long animation can miss whole blur
// ranges when the browser is also preparing the world.
const names = ['Lyon', 'Clichy', 'Saint-Denis', 'Le Bourget Airport', 'Paris Charles de Gaulle'];
// Include the HUD's actual horizontal centre and top inset as well as
// clipped/unclipped shadows. Vary the glyph width independently of the blur.
const offsets = [50, 26, 74, 38];
const mask = 'linear-gradient(transparent,transparent)';

export function preparePlaceRaster(host) {
  if (!host?.animate || !globalThis.CSS?.supports('mask-image', mask) ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  // A zero-alpha mask preserves the loading pixels without allowing the
  // opaque cover to occlude the samples. Never touch the live HUD or font.
  host.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:252px;overflow:hidden;' +
    'pointer-events:none;user-select:none;z-index:2147483646;mask-image:' + mask;
  if (!host.style.maskImage) return;
  const animations = [];
  let frame, tick = 0;
  function clear() {
    cancelAnimationFrame(frame);
    for (const animation of animations) animation.cancel();
    animations.length = 0;
    host.replaceChildren();
    host.removeAttribute('style');
  }
  function paint() {
    if (!host.isConnected || tick >= 144) return clear();
    for (let i = 0; i < animations.length; i++) {
      const a = animations[i];
      if (tick % 24 === 0) a.effect.target.textContent = names[(i + tick / 24) % names.length];
      a.currentTime = 4 + (tick * 13 + i * 71) % 746;
    }
    tick++;
    frame = requestAnimationFrame(paint);
  }
  try {
    for (let i = 0; i < 12; i++) {
      const row = document.createElement('div'), text = document.createElement('span');
      row.style.cssText = 'position:absolute;display:flex;align-items:center;flex-direction:column;translate:-50% 0;' +
        'left:' + offsets[i % 4] + '%;top:' + (i < 8 ? 20 : 95) + 'px';
      text.style.cssText = 'font:italic 900 17px/1.1 var(--flight-font,sans-serif);white-space:nowrap;' +
        'color:#f5faff;letter-spacing:-.022em;padding-inline-end:.1em;text-shadow:0 1px 4px #051528b0,0 3px 15px #05152880';
      row.append(text);
      host.append(row);
      const a = text.animate([{ opacity: 0, letterSpacing: '.42em', filter: 'blur(3px)' }, { opacity: 1 }],
        { duration: 900, easing: 'cubic-bezier(.16,1,.3,1)' });
      animations.push(a);
      a.pause();
    }
    frame = requestAnimationFrame(paint);
    return clear;
  } catch {
    clear();
  }
}
