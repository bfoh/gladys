'use client';

import { useEffect, useState } from 'react';
import { DESKTOP_MOTION_QUERY, useMotion } from '@/lib/motion';

/**
 * How the scroll chapters behave on this device, right now.
 * - "still":  motion off, data saver on, or before hydration. Posters, normal flow, nothing pinned.
 * - "pass":   phones and touch tablets with motion on. Each film plays as its section passes
 *             through the screen, using the lighter phone frame set. Only the hero sticks.
 * - "cinema": desktop with a fine pointer and motion on. Chapters pin (CSS sticky) and scroll scrubs the film.
 */
export type SceneMode = 'still' | 'pass' | 'cinema';

function saveData(): boolean {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return Boolean(c?.saveData) || ['slow-2g', '2g'].includes(c?.effectiveType ?? '');
}

/** Null until the client has worked out the mode; render that as "still". */
export function useSceneMode(): SceneMode | null {
  const { ready, enabled } = useMotion();
  const [mode, setMode] = useState<SceneMode | null>(null);

  useEffect(() => {
    if (!ready) return;
    const desktop = window.matchMedia(DESKTOP_MOTION_QUERY);
    const compute = () => setMode(!enabled || saveData() ? 'still' : desktop.matches ? 'cinema' : 'pass');
    compute();
    desktop.addEventListener('change', compute);
    return () => desktop.removeEventListener('change', compute);
  }, [ready, enabled]);

  return mode;
}

let refreshFrame = 0;
/** Coalesce ScrollTrigger refreshes from several chapters into one per frame. */
export function requestScrollRefresh(): void {
  if (refreshFrame) return;
  refreshFrame = requestAnimationFrame(async () => {
    refreshFrame = 0;
    const { ScrollTrigger } = await import('gsap/ScrollTrigger');
    ScrollTrigger.refresh();
  });
}

/** Opening-shot loading progress, shared between the hero (which loads) and the preloader (which reports it). */
type Listener = (fraction: number) => void;
const heroListeners = new Set<Listener>();
let heroFraction = 0;
export function reportHeroProgress(fraction: number): void {
  heroFraction = Math.max(heroFraction, Math.min(1, fraction));
  heroListeners.forEach((fn) => fn(heroFraction));
}
export function onHeroProgress(fn: Listener): () => void {
  heroListeners.add(fn);
  fn(heroFraction);
  return () => {
    heroListeners.delete(fn);
  };
}

/**
 * The opening seal (first visit in a session, motion on) covers the page until the
 * opening shot has loaded. Chapters that animate in on arrival wait for it to open.
 */
export function whenSealOpens(fn: () => void): () => void {
  const html = document.documentElement;
  if (html.dataset.seal !== 'on') {
    fn();
    return () => {};
  }
  const handler = () => fn();
  window.addEventListener('dg:seal-opening', handler, { once: true });
  return () => window.removeEventListener('dg:seal-opening', handler);
}

/** Header height in px when compact (what overlaps a pinned stage). */
export function headerOffset(): number {
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h-compact'));
  return Number.isFinite(v) ? v : 64;
}

/** Fired by the rooms' enquire links; detail is a value from `roomChoices` (a room, or one of its rates). */
export const SELECT_ROOM_EVENT = 'dg:select-room';

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
