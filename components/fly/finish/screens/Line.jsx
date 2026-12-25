'use client';
import { useEffect, useRef } from 'react';

/**
 * The one amber line. It starts at the edge of the glass and ends at the word that has the focus; on a word
 * in a row it lies under it. `grow` 0..1 is a loading share: the line reaches the word at 1.
 * It also moves the focus to whatever the mouse points at, and marks the current choice (data-on).
 */
export function Line({ root, grow = 1, still = false }) {
  const line = useRef(null);
  const share = useRef(grow);
  const place = useRef(() => {});
  useEffect(() => {
    const el = line.current;
    const box = root.current;
    let last = '';
    place.current = () => {
      const at = document.activeElement;
      const nav = box.contains(at) ? at.closest('[data-sk-nav]') : null;
      const choice = nav?.classList.contains('sk-choice') ? nav : null;
      if (choice) for (const c of box.querySelectorAll('.sk-choice[data-on]')) if (c !== choice) c.removeAttribute('data-on');
      choice?.setAttribute('data-on', '');
      const under = nav?.dataset.skNav === 'under' ? nav : null;
      const target = under ?? (nav?.dataset.skNav === 'point' ? nav : box.querySelector('.sk-choice[data-on]'));
      const u = box.clientHeight && parseFloat(getComputedStyle(el).height) / 4;
      if (!target || !u) { el.style.opacity = 0; return; }
      el.style.opacity = 1;
      const r = (target.querySelector('b') ?? target).getBoundingClientRect();
      const x0 = under ? r.left : 0;
      // A choice grows while it takes the focus: measure where its left edge stays, not its width.
      const x1 = under ? r.right : (r.left - 22 * u) * share.current;
      const y = under ? r.bottom - 4 * u : target.getBoundingClientRect().top + target.offsetHeight / 2;
      const t = `translate(${x0.toFixed(1)}px,${(y - 2 * u).toFixed(1)}px) scaleX(${(Math.max(0, x1 - x0) / 1000).toFixed(4)})`;
      if (t === last) return;
      last = t;
      el.style.transform = t;
      if (!el.hasAttribute('data-ready')) requestAnimationFrame(() => el.setAttribute('data-ready', ''));
    };
    const run = () => place.current();
    const point = (e) => {
      if (!e.movementX && !e.movementY) return;
      const nav = e.target.closest?.('[data-sk-nav]');
      if (nav && !nav.disabled && nav !== document.activeElement && box.contains(nav)) nav.focus({ preventScroll: true });
    };
    run();
    box.addEventListener('focusin', run);
    box.addEventListener('pointermove', point);
    window.addEventListener('resize', run);
    document.fonts?.ready.then(run);
    // Late words (a name, a saved flight) move the rows under the line.
    const seen = new MutationObserver(run);
    seen.observe(box, { childList: true, subtree: true, characterData: true });
    return () => {
      seen.disconnect();
      box.removeEventListener('focusin', run);
      box.removeEventListener('pointermove', point);
      window.removeEventListener('resize', run);
    };
  }, [root]);
  useEffect(() => {
    share.current = grow;
    place.current();
  }, [grow]);
  return <div ref={line} className="sk-line" aria-hidden="true" data-grow={grow < 1 ? '' : undefined} data-still={still ? '' : undefined} />;
}
