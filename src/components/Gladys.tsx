'use client';

import { useRef } from 'react';
import { property } from '@/lib/property';
import { useReveal } from '@/lib/useReveal';

/**
 * The woman the lodge is named after, in one sentence from her family: nothing is added to it.
 * A lamp is left on above it. It lights first, and the words come up in its light.
 */
export function Gladys() {
  const ref = useRef<HTMLElement>(null);
  useReveal(ref, 0.35);
  const { history } = property;
  if (!history) return null;
  return (
    <section id="gladys" className="gladys" ref={ref} aria-labelledby="gladys-title">
      <div className="gladys__inner">
        <svg className="gladys__lamp" viewBox="-150 -170 300 300" aria-hidden="true">
          <defs>
            <radialGradient id="gladys-glow">
              <stop offset="0" stopColor="#ffd9a0" stopOpacity="0.75" />
              <stop offset="0.22" stopColor="#f0a93c" stopOpacity="0.34" />
              <stop offset="0.55" stopColor="#f0a93c" stopOpacity="0.1" />
              <stop offset="1" stopColor="#f0a93c" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="gladys-egg" cx="0.5" cy="0.62" r="0.62">
              <stop offset="0" stopColor="#ffe3a3" />
              <stop offset="0.5" stopColor="#f6b64c" />
              <stop offset="1" stopColor="#c9822a" />
            </radialGradient>
          </defs>
          <g className="gladys__light">
            <circle className="gladys__glow" cy="-22" r="148" fill="url(#gladys-glow)" />
          </g>
          <path d="M-9 -5h18l-2 6h-14z" fill="#b99a66" />
          <path d="M0 -44C9.500 -44 16 -29 16 -20C16 -10 9.500 -5 0 -5S-16 -10 -16 -20C-16 -29 -9.500 -44 0 -44Z" fill="url(#gladys-egg)" />
        </svg>
        <h2 id="gladys-title" className="gladys__title">
          Gladys
        </h2>
        <p className="display gladys__lead">{history}</p>
      </div>
    </section>
  );
}
