'use client';

import { useEffect, useRef } from 'react';
import { EASE, loadGsap, wave } from '@/lib/gsap';
import {
  LOGO_DE,
  LOGO_G,
  LOGO_G_PENS,
  LOGO_GLADYS,
  LOGO_GLADYS_BAND,
  LOGO_TAGLINE,
  LOGO_TAGLINE_BOX,
  LOGO_VIEW_BOX,
} from '@/lib/logoMark';
import { onHeroProgress } from '@/lib/scene';

/** Per-letter delays in ms; the gaps shrink (70, 52, 39…) so the name rises as a wave. */
const LETTER_WAVE = wave(LOGO_GLADYS.length, 70).map((s) => `${Math.round(s)}ms`);
/** The logo (CSS, from first paint) is complete after this long; the gate never opens before. */
const INTRO_MS = 1650;
/** Never hold the page longer than this waiting for the opening frames. */
const MAX_WAIT_MS = 4600;

/**
 * 00 · The Seal: the logo draws itself before the site appears.
 * The logo is inline vector in the server HTML, so it needs no download and paints with the
 * first frame, ahead of everything else on the page (the seal is the first thing in <body>).
 * Ivory. A pen draws the gold G (its curl, then the crossbar), DE rises, GLADYS rises letter
 * by letter, and MEMORIAL LODGE opens from the centre. Only once the logo is complete, and the
 * opening shot's frames have loaded (a meter shows real progress if they are still coming),
 * does the logo lift and the ivory split down the centre like a gate onto the first chapter.
 * The drawing is CSS, so it starts at first paint; this component only runs the exit.
 * If scripts never run, a CSS failsafe removes the seal after 6 seconds.
 */
export function Seal() {
  const ref = useRef<HTMLDivElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);
  const meterRef = useRef<HTMLSpanElement>(null);
  const skipRef = useRef<() => void>(() => {});

  useEffect(() => {
    const html = document.documentElement;
    const root = ref.current;
    if (!root || html.dataset.seal !== 'on') return;
    root.dataset.js = 'true';
    const previousOverflow = html.style.overflow;
    html.style.overflow = 'hidden';

    let dead = false;
    let exiting = false;
    const timers: number[] = [];
    let loaded = 0;

    const unsubscribe = onHeroProgress((fraction) => {
      loaded = fraction;
      if (countRef.current) countRef.current.textContent = String(Math.round(fraction * 100)).padStart(3, '0');
      if (meterRef.current) meterRef.current.style.transform = `scaleX(${fraction})`;
    });

    const finish = () => {
      html.style.overflow = previousOverflow;
      html.dataset.seal = 'done';
      unsubscribe();
    };

    const open = async (fast: boolean) => {
      if (exiting || dead) return;
      exiting = true;
      const announce = () => {
        html.dataset.seal = 'opening';
        html.dataset.arrival = 'true';
        window.dispatchEvent(new Event('dg:seal-opening'));
      };
      try {
        const { gsap } = await loadGsap();
        if (dead) return;
        const q = gsap.utils.selector(root);
        const tl = gsap
          .timeline({ onComplete: finish })
          .to(q('.seal__mark'), { opacity: 0, y: -24, duration: 0.35, ease: EASE.ui }, 0)
          .add(announce, 0.2)
          .to(q('.seal__half--l'), { xPercent: -101, duration: 0.85, ease: EASE.mask }, 0.15)
          .to(q('.seal__half--r'), { xPercent: 101, duration: 0.85, ease: EASE.mask }, 0.15)
          .set(root, { display: 'none' });
        if (fast) tl.timeScale(1.8);
      } catch {
        announce();
        finish();
      }
    };
    skipRef.current = () => void open(true);

    const start = performance.now();
    const introLeft = Math.max(0, INTRO_MS - start);
    const check = () => {
      if (dead || exiting) return;
      const elapsed = performance.now() - start;
      if (loaded >= 1 || elapsed > MAX_WAIT_MS) void open(false);
      else {
        // The logo is complete but the opening frames are still coming: show the real progress.
        root.dataset.waiting = 'true';
        timers.push(window.setTimeout(check, 80));
      }
    };
    timers.push(window.setTimeout(check, introLeft));

    // Unmounting (or React's development double-run) releases the page but leaves the
    // seal state alone; a fresh run picks it up, and the CSS failsafe covers the rest.
    return () => {
      dead = true;
      timers.forEach((t) => window.clearTimeout(t));
      unsubscribe();
      html.style.overflow = previousOverflow;
    };
  }, []);

  return (
    <div ref={ref} className="seal">
      <div className="seal__half seal__half--l" />
      <div className="seal__half seal__half--r" />
      <div className="seal__mark" aria-hidden="true">
        <svg className="seal__logo" viewBox={LOGO_VIEW_BOX} focusable="false">
          <defs>
            {/* Masks the size of the whole drawing, so a wide pen is never cut at its edges. */}
            <mask id="seal-pen-curve" maskUnits="userSpaceOnUse" x="0" y="0" width="1300" height="1300">
              <path className="seal__pen" d={LOGO_G_PENS.curve} pathLength={1} />
            </mask>
            <mask id="seal-pen-bar" maskUnits="userSpaceOnUse" x="0" y="0" width="1300" height="1300">
              <path className="seal__pen seal__pen--bar" d={LOGO_G_PENS.bar} pathLength={1} />
            </mask>
            <clipPath id="seal-band">
              <rect {...LOGO_GLADYS_BAND} />
            </clipPath>
            <mask id="seal-tagline" maskUnits="userSpaceOnUse" x="0" y="0" width="1300" height="1300">
              <rect className="seal__wipe" {...LOGO_TAGLINE_BOX} />
            </mask>
          </defs>
          <path className="seal__g" d={LOGO_G.curve} mask="url(#seal-pen-curve)" />
          <path className="seal__g" d={LOGO_G.bar} mask="url(#seal-pen-bar)" />
          <path className="seal__de" d={LOGO_DE} />
          <g clipPath="url(#seal-band)">
            {LOGO_GLADYS.map((d, i) => (
              <path key={i} className="seal__w" d={d} style={{ ['--d' as string]: LETTER_WAVE[i] }} />
            ))}
          </g>
          <path className="seal__tag" d={LOGO_TAGLINE} mask="url(#seal-tagline)" />
        </svg>
        <span className="seal__meter">
          <span className="seal__count" ref={countRef}>
            000
          </span>
          <span className="seal__track">
            <span className="seal__fill" ref={meterRef} />
          </span>
          <span className="seal__what">Opening film</span>
        </span>
      </div>
      <button type="button" className="seal__skip" onClick={() => skipRef.current()}>
        Skip intro
      </button>
    </div>
  );
}
