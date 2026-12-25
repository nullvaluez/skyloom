'use client';
import { useEffect, useState } from 'react';
import { nowOnEarth, wishFor } from '@/lib/fly/finish/game/now';
import './now.css';

const EVERY_MS = 20000; // the minutes left run down
/** What the planet offers this minute, three lines on the title: one click and one is there. here: the place on show. go(placeId). */
export function NowOnEarth({ here, go, onFocus }) {
  const [list, show] = useState([]);
  useEffect(() => {
    const read = () => show(nowOnEarth(read, { but: here }));
    read();
    const id = setInterval(read, EVERY_MS);
    return () => clearInterval(id);
  }, [here]);
  if (!list.length) return null;
  return (
    <nav className="sk-places sk-now" aria-label="Now on Earth" data-testid="title-now">
      <p className="sk-word">Now on Earth</p>
      {list.map((e) => <button type="button" key={e.text} className="sk-word" data-sk-nav="under" onFocus={onFocus} onClick={() => { wishFor(e.start); go(e.placeId); }}>{e.text}</button>)}
    </nav>
  );
}
