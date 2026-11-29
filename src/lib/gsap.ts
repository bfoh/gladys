import type { gsap as GSAP } from 'gsap';
import type { ScrollTrigger as ST } from 'gsap/ScrollTrigger';

type Loaded = { gsap: typeof GSAP; ScrollTrigger: typeof ST };
let loading: Promise<Loaded> | null = null;

/** GSAP and ScrollTrigger, loaded on demand and registered once. */
export function loadGsap(): Promise<Loaded> {
  if (!loading) {
    loading = Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([{ gsap }, { ScrollTrigger }]) => {
      gsap.registerPlugin(ScrollTrigger);
      ScrollTrigger.config({ ignoreMobileResize: true });
      return { gsap, ScrollTrigger };
    });
  }
  return loading;
}

/** The motion vocabulary: arrivals, masks and wipes, small UI. */
export const EASE = { arrive: 'expo.out', mask: 'power4.inOut', ui: 'power2.out' } as const;

/**
 * Start offsets for a group that arrives as a wave: each gap is `decay` times the one before,
 * so the group reads as one gesture rather than a metronome. wave(4, 0.04) → [0, 0.04, 0.07, 0.0925].
 */
export function wave(count: number, firstGap: number, decay = 0.75): number[] {
  const out: number[] = [];
  let at = 0;
  let gap = firstGap;
  for (let i = 0; i < count; i += 1) {
    out.push(at);
    at += gap;
    gap *= decay;
  }
  return out;
}
