// Probe the raster backend independently of compositor animations. Different
// kernel sizes can select different browser pipelines for one CSS filter.
export function warmPlaceFilters(host) {
  if (!host || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const radii=[.04,.10,.22,.44,.69,.9,1.15,1.45,1.74,2.05,2.5,2.95];
  const row=document.createElement('div');
  row.style.cssText='position:absolute;left:50%;top:10px;translate:-50% 0;display:flex;align-items:center;flex-direction:column;gap:8px';
  const text=document.createElement('span');
  text.style.cssText='font:italic 900 17px/1.1 var(--flight-font,sans-serif);white-space:nowrap;color:#f5faff;opacity:.83;' +
    'text-shadow:0 1px 4px #051528b0,0 3px 15px #05152880';
  row.appendChild(text);
  host.appendChild(row);
  let frame=0,tick=0;
  function next() {
    const i=tick++%radii.length;
    text.textContent=tick<=radii.length?'Saint-Denis':'Le Bourget Airport';
    text.style.letterSpacing=(radii[i]*.15-.022)+'em';
    text.style.filter='blur('+radii[i]+'px)';
    if(tick<radii.length*2)frame=requestAnimationFrame(next);
    else frame=requestAnimationFrame(()=>row.remove());
  }
  frame=requestAnimationFrame(next);
  return ()=>{cancelAnimationFrame(frame);row.remove()};
}
