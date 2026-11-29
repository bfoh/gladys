'use client';

import { useEffect, useRef } from 'react';
import { SEAL_STORAGE_KEY } from '@/lib/boot';
import { EASE, loadGsap, wave } from '@/lib/gsap';
import { onHeroProgress } from '@/lib/scene';


const LETTERS = 'GLADYS'.split('');
/** Per-letter delays in ms; the gaps shrink (70, 52, 39…) so the name rises as a wave. */
const LETTER_WAVE = wave(LETTERS.length, 70).map((s) => `${Math.round(s)}ms`);
/** The intro (CSS, from first paint) takes this long; the gate never opens before it ends. */
const INTRO_MS = 1500;
/** Never hold the page longer than this waiting for the opening frames. */
const MAX_WAIT_MS = 3800;

/**
 * 00 · The Seal.
 * Ivory. The gold G is uncovered by a sweep that follows its curl, GLADYS rises letter by
 * letter, and the counter reports the opening shot's frames as they actually load. When both
 * are done, the ivory splits down the centre and opens like a gate onto the first chapter.
 * The reveal is CSS, so it starts at first paint; this component only runs the exit.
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
      try {
        sessionStorage.setItem(SEAL_STORAGE_KEY, '1');
      } catch {
        /* the seal may show again next visit */
      }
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
          .to(q('.seal__mark'), { opacity: 0, y: -24, duration: 0.5, ease: EASE.ui }, 0)
          .add(announce, 0.3)
          .to(q('.seal__half--l'), { xPercent: -101, duration: 1.05, ease: EASE.mask }, 0.25)
          .to(q('.seal__half--r'), { xPercent: 101, duration: 1.05, ease: EASE.mask }, 0.25)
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
      else timers.push(window.setTimeout(check, 80));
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
        <span className="seal__g">
          <img src="/brand/optimized/logo-symbol-320.webp" width={320} height={320} alt="" decoding="sync" />
        </span>
        <span className="seal__name">
          {LETTERS.map((l, i) => (
            <span className="seal__letter" key={i} style={{ ['--d' as string]: LETTER_WAVE[i] }}>
              <span>{l}</span>
            </span>
          ))}
        </span>
        <span className="seal__sub">Memorial Lodge</span>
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
