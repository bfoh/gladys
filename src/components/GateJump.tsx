'use client';

import { useEffect, useRef } from 'react';
import { loadGsap } from '@/lib/gsap';

// Both durations are also in awards.css.
const CLOSE_MS = 380;
const OPEN_MS = 600;
/** A nearer target than this (in screens) is an ordinary scroll. */
const FAR = 1.5;
/** Never hold the gate shut longer than this waiting for the next picture. */
const MAX_HOLD_MS = 900;

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/** Where a section reads best: its top, or (data-land, 0-1) partway into a held chapter, once its words are up. */
function landing(target: HTMLElement): number {
  const top = target.getBoundingClientRect().top + window.scrollY;
  const land = parseFloat(target.dataset.land ?? '');
  const held = target.offsetHeight - window.innerHeight;
  if (Number.isFinite(land) && target.dataset.mode !== 'still' && held > 0) return Math.round(top + land * held);
  const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
  return Math.max(0, Math.round(top - margin));
}

/** What the browser does for an ordinary in-page link: the address changes and focus moves there. */
function arrive(target: HTMLElement, hash: string): void {
  if (window.location.hash !== hash) window.history.pushState(null, '', hash);
  if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
  target.focus({ preventScroll: true });
}

/** Go there at once. The films follow the scroll with a short glide; finish it now. */
async function land(target: HTMLElement, hash: string): Promise<void> {
  window.scrollTo({ top: landing(target), behavior: 'instant' });
  arrive(target, hash);
  const { ScrollTrigger } = await loadGsap();
  ScrollTrigger.update();
  ScrollTrigger.getAll().forEach((trigger) => trigger.getTween()?.progress(1));
}

async function pictureReady(target: HTMLElement): Promise<void> {
  const img = target.querySelector('img');
  if (!img || img.complete) return;
  img.loading = 'eager';
  await Promise.race([img.decode().catch(() => {}), wait(MAX_HOLD_MS)]);
}

/**
 * In-page links to distant sections. Scrolling there would rush through every film on the way, so
 * the gate closes, the page moves behind it, and it opens on the section: the same two leaves as
 * the opening seal. Near targets scroll. From the keyboard the page is simply there: no gate and no
 * scroll to wait for. Motion off and modified clicks keep the browser's behaviour.
 */
export function GateJump() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const gate = ref.current;
    if (!gate) return;
    const html = document.documentElement;
    let busy = false;
    let dead = false;

    const go = async (target: HTMLElement, hash: string) => {
      busy = true;
      gate.dataset.state = 'closed';
      await wait(CLOSE_MS);
      if (dead) return;
      try {
        await land(target, hash);
        await Promise.all([pictureReady(target), wait(160)]);
      } finally {
        gate.dataset.state = 'opening';
        await wait(OPEN_MS);
        delete gate.dataset.state;
        busy = false;
      }
    };

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href^="#"]');
      const hash = link?.getAttribute('href') ?? '';
      const target = hash.length > 1 ? document.getElementById(hash.slice(1)) : null;
      if (!target || html.dataset.motion !== 'on') return;
      if (busy) {
        event.preventDefault();
        return;
      }
      event.preventDefault();
      // A click made by the Enter key has no click count.
      if (event.detail === 0) {
        void land(target, hash);
        return;
      }
      if (Math.abs(landing(target) - window.scrollY) < window.innerHeight * FAR) {
        // Smooth only here, never for the whole page: a Tab press should arrive at once.
        window.scrollTo({ top: landing(target), behavior: 'smooth' });
        arrive(target, hash);
        return;
      }
      void go(target, hash);
    };
    document.addEventListener('click', onClick);
    return () => {
      dead = true;
      document.removeEventListener('click', onClick);
    };
  }, []);

  return (
    <div ref={ref} className="gate" aria-hidden="true">
      <span className="gate__leaf gate__leaf--l" />
      <span className="gate__leaf gate__leaf--r" />
      <img className="gate__g" src="/brand/optimized/logo-symbol-160.webp" width={160} height={160} alt="" loading="lazy" />
    </div>
  );
}
