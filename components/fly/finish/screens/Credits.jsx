'use client';
import { useRef } from 'react';
import { FLY_ASSETS } from '@/lib/fly/assets';
import { CREDITS_ATTRIBUTIONS } from '@/lib/fly/tile-sources';
import { useScreen } from '@/lib/fly/finish/screens/focus-stack';
import { Key } from './Key';
import './ui.css';
import './credits.css';

/** Who made what. The one screen that is for reading, so it stands on a plain ground. */
export function Credits({ onClose }) {
  const ref = useRef(null);
  useScreen({ id: 'credits', ref, first: '[data-first]', onBack: onClose });
  return (
    <div ref={ref} data-sk="" data-sk-screen="" data-overlay="credits" className="sk-credits" role="dialog" aria-label="Credits and licenses">
      <h2 className="sk-name">Credits</h2>
      <div className="sk-credits-list" tabIndex={0}>
        <section>
          <h3>Imagery, maps and live data</h3>
          <ul>{CREDITS_ATTRIBUTIONS.map((t) => <li key={t.label}><a className="sk-plain" href={t.href} target="_blank" rel="noopener noreferrer">{t.label}</a></li>)}</ul>
        </section>
        <section>
          <h3>Models and type</h3>
          <ul>{FLY_ASSETS.map((a) => (
            <li key={a.file}><a className="sk-plain" href={a.url} target="_blank" rel="noopener noreferrer">{a.name}</a><span>{a.author}, {a.source}, {a.license}{a.modifications && a.modifications !== 'none' ? `. Changed: ${a.modifications}` : ''}</span></li>
          ))}</ul>
        </section>
      </div>
      <div className="sk-hints"><button type="button" className="sk-plain" data-first="" onClick={onClose}><span><Key act="back" /> Back</span></button></div>
    </div>
  );
}
