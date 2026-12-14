'use client';

import { useRef } from 'react';
import { useReveal } from '@/lib/useReveal';

/**
 * A band of the gate's own ornament where two sections meet, drawn by scripts/build-ornament.mjs.
 * `points` stands on a section's top edge; `scroll` is a ribbon between two grounds. It opens from its centre.
 */
export function Band({ kind }: { kind: 'points' | 'scroll' }) {
  const ref = useRef<HTMLDivElement>(null);
  useReveal(ref, 0.6);
  return (
    <div ref={ref} className={`band band--${kind}`} aria-hidden="true">
      <span />
    </div>
  );
}
