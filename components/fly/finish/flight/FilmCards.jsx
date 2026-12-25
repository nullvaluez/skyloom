'use client';
import { useEffect, useRef } from 'react';

/** The words of the short film over the running picture: the very cards that go into the file (film-words.js). */
export function FilmCards({ replay }) {
  const root = useRef(null);
  useEffect(() => {
    const { current: box } = root;
    let raf = 0;
    let words = null;
    let px = 0;
    let ready = false;
    let over = 0; // ms, when the film was over
    const lay = (scale) => {
      px = scale;
      const u = scale / devicePixelRatio;
      const left = innerWidth / 2 - 960 * u;
      box.replaceChildren(document.createElement('i'), ...words.press(scale).map((canvas, i) => {
        const { x, y } = words.cards[i];
        Object.assign(canvas.style, { width: `${canvas.width / devicePixelRatio}px`, transform: `translate(${Math.round((left + x * u) * devicePixelRatio) / devicePixelRatio}px, ${Math.round(y * u * devicePixelRatio) / devicePixelRatio}px)` });
        return canvas;
      }));
      box.setAttribute('aria-label', words.text);
      box.removeAttribute('aria-hidden');
    };
    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      const { words: next, t } = replay;
      if (next !== words) {
        words = next;
        ready = false;
        box.replaceChildren();
        box.setAttribute('aria-hidden', 'true');
        words?.ready.then(() => { if (words === next) { ready = true; px = 0; } });
      }
      if (!ready) return;
      const scale = (Math.min(innerHeight, (innerWidth * 9) / 16) / 1080) * devicePixelRatio;
      if (scale !== px) lay(scale);
      const [dark, ...cards] = box.children;
      const show = (el, a) => { if (el.style.opacity !== a) el.style.opacity = a; };
      // The file ends in the dark. On the screen the last picture comes back and waits for the player.
      over = replay.ended && !replay.clip.busy ? over || now : 0;
      const back = over ? Math.min(1, Math.max(0, (now - over - 600) / 1600)) : 0;
      show(dark, (words.dark(t) * (1 - back * back * (3 - 2 * back))).toFixed(3));
      cards.forEach((el, i) => show(el, words.alpha(words.cards[i], t).toFixed(3)));
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [replay]);
  return <div ref={root} className="film-cards" role="img" aria-hidden="true" />;
}
