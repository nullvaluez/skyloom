'use client';
import { useEffect, useState } from 'react';
import { bestPrints, prints, subscribePrints } from '@/lib/fly/finish/spotters/album';
import './given.css';

/** The prints one was handed, in the journal: the best of every place hangs large, the others lie below. */
export function Given() {
  const [all, setAll] = useState(null);
  useEffect(() => {
    let urls = [], gone = false;
    const read = async () => {
      const list = await prints();
      if (gone) return;
      const now = list.map((p) => ({ ...p, url: URL.createObjectURL(p.blob) }));
      urls.forEach((u) => URL.revokeObjectURL(u)); urls = now.map((p) => p.url);
      setAll(now);
    };
    read();
    const leave = subscribePrints(read);
    return () => { gone = true; leave(); urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, []);
  if (!all) return null;
  if (!all.length) return <p className="sk-journal-empty">People with cameras stand above the Mach Loop and Rainbow Canyon. Fly past them low, and their pictures of you hang here.</p>;
  const best = bestPrints(all), rest = all.filter((p) => !best.includes(p)), words = (p) => `${p.stand}, ${p.name}. ${p.word}. ${p.why}`;
  return (
    <>
      <div className="sk-given">{best.map((p) => <figure key={p.id} data-sk-nav="under" tabIndex={0}><img src={p.url} alt={words(p)} width={p.size[0]} height={p.size[1]} loading="lazy" /></figure>)}</div>
      {rest.length > 0 && <div className="sk-given sk-given-rest">{rest.map((p) => <figure key={p.id} data-sk-nav="under" tabIndex={0}><img src={p.url} alt={words(p)} width={p.size[0]} height={p.size[1]} loading="lazy" /></figure>)}</div>}
    </>
  );
}
