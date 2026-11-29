'use client';

import { useEffect, type RefObject } from 'react';
import { useMotion } from '@/lib/motion';

/**
 * Copy that rises in once as its block arrives. Only "armed" after hydration and only when
 * motion is on, so server HTML, reduced motion and failed scripts all show the copy as-is.
 */
export function useReveal(ref: RefObject<HTMLElement | null>, threshold = 0.25): void {
  const { ready, enabled } = useMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || !ready || !enabled || !('IntersectionObserver' in window)) return;
    el.dataset.reveal = 'armed';
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        el.dataset.reveal = 'in';
        io.disconnect();
      },
      { threshold },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      delete el.dataset.reveal;
    };
  }, [ref, ready, enabled, threshold]);
}
