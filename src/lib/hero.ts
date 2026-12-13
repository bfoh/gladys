import { frameSrc } from './sequences';

/**
 * The opening frame of each version doubles as the poster, so the canvas takes over without a jump.
 * Kept out of Descent.tsx: the page (a server component) preloads these, and importing a value from
 * a 'use client' file gives the server a reference, not the value.
 */
export const HERO_POSTER = {
  landscape: frameSrc('hero-descent', 'd'),
  portrait: frameSrc('hero-descent', 'm'),
} as const;
