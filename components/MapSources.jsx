'use client';

import { ChevronUp } from 'lucide-react';

// Native disclosure works on the streamed loading screen before hydration.
export function MapSources({ sources, children, summary = 'Powered by Esri' }) {
  return (
    <details className="map-sources" onKeyDown={event => {
      if (event.key === 'Escape' && event.currentTarget.open) {
        event.stopPropagation();
        event.currentTarget.open = false;
        event.currentTarget.querySelector('summary').focus();
      }
    }}>
      <summary>{summary} <ChevronUp size={13} aria-hidden="true" /></summary>
      <div className="map-source-list">
        {typeof sources === 'string' ? sources : sources?.map(source => (
          <a key={source.label} href={source.href} target="_blank" rel="noopener noreferrer">{source.label}</a>
        ))}
        {children}
      </div>
    </details>
  );
}
