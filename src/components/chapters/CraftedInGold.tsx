'use client';

import { useEffect, useRef } from 'react';
import { EASE, loadGsap } from '@/lib/gsap';
import { requestScrollRefresh, useSceneMode } from '@/lib/scene';
import { useReveal } from '@/lib/useReveal';
import { LoopFilm } from '../LoopFilm';
import { Line } from '../ScrollFilm';

/**
 * 05 · Crafted in gold. A slow macro of the amber egg lamp, looping, beside the line.
 * With motion, the film's frame opens from a smaller clip as it rises up the screen and the
 * picture settles from a push-in (scrubbed), finishing before the next chapter starts.
 */
export function CraftedInGold() {
  const ref = useRef<HTMLElement>(null);
  const mode = useSceneMode();
  useReveal(ref);

  useEffect(() => {
    const root = ref.current;
    if (!root || !mode || mode === 'still') return;
    let dead = false;
    let cleanup = () => {};
    void loadGsap().then(({ gsap }) => {
      if (dead) return;
      const film = root.querySelector<HTMLElement>('.gold__film');
      if (!film) return;
      const picture = film.querySelectorAll<HTMLElement>('.film__poster, .film__video');
      const ctx = gsap.context(() => {
        gsap
          .timeline({
            defaults: { ease: 'none' },
            // Done by the time the section's foot reaches the bottom of the screen, when 06 starts.
            scrollTrigger: { trigger: root, start: 'top bottom', end: 'bottom bottom', scrub: mode === 'cinema' ? 0.6 : 0.3 },
          })
          .fromTo(film, { clipPath: 'inset(14% 10% 14% 10%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: EASE.mask }, 0)
          .fromTo(picture, { scale: 1.24 }, { scale: 1, ease: 'power2.out' }, 0);
      }, root);
      requestScrollRefresh();
      cleanup = () => ctx.revert();
    });
    return () => {
      dead = true;
      cleanup();
    };
  }, [mode]);

  return (
    <section ref={ref} id="details" className="gold" aria-labelledby="gold-title">
      <div className="gold__grid">
        <LoopFilm
          className="gold__film"
          label="the lamp film"
          alt="Close up of an amber egg-shaped lamp on a grey gatepost, its glass catching the light."
          sizes="(min-width: 1024px) 58vw, 100vw"
          desktop={{ src: '/media/loops/lamp-macro.mp4', poster: '/media/loops/lamp-macro.webp', width: 1280, height: 720 }}
        />
        <div className="gold__copy">
          <p className="eyebrow">05 · The details</p>
          <h2 id="gold-title" className="gold__title">
            <Line>Crafted</Line>
            <Line>in gold.</Line>
          </h2>
          <p className="gold__text">
            Amber lamps crown the gateposts. Gold ornament climbs the dark gate. The small things you notice first.
          </p>
        </div>
      </div>
    </section>
  );
}
