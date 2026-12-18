'use client';

import { useEffect } from 'react';
import { AVIATION_MOTION_ON } from '@/lib/fly/launch-pass';
import { readReducedMotion } from '@/lib/fly/immersive';

export function SplitFlap({ value, children }) {
  if (!AVIATION_MOTION_ON) return children ?? value;
  return <Result key={value} value={String(value)} />;
}

function Result({ value }) {
  const still = readReducedMotion();
  useEffect(() => {
    if (!still) window.dispatchEvent(new Event('skyloom:flap'));
  }, [still]);
  return (
    <span className="flight-flap" data-still={still || undefined}>
      <span className="sr-only">{value}</span>
      <span aria-hidden="true">
        {[...value].map((glyph, index) => (
          <span key={index} style={{ animationDelay: Math.min(index * 26, 156) + 'ms' }}>{glyph}</span>
        ))}
      </span>
    </span>
  );
}
