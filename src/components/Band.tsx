'use client';

import { useRef } from 'react';
import { useReveal } from '@/lib/useReveal';

/**
 * A ribbon of the gate's scrollwork where two sections meet, drawn by scripts/build-ornament.mjs.
 * It opens from its centre.
 */
export function Band() {
  const ref = useRef<HTMLDivElement>(null);
  useReveal(ref, 0.6);
  return (
    <div ref={ref} className="band" aria-hidden="true">
      <span />
    </div>
  );
}
