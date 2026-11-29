'use client';

import { useEffect } from 'react';
import { DESKTOP_MOTION_QUERY, useMotion } from '@/lib/motion';
import { getRibbon, onRibbon, setRibbon, type RibbonKey } from '@/lib/ribbonBus';
import type { RibbonScene } from '@/lib/ribbonScene';

/**
 * Owns the page's single WebGL canvas.
 *
 * Elements marked [data-ribbon-slot] each hold a static gold G. When motion
 * is on, the device is desktop-class and WebGL works, one canvas is created
 * after the page is idle and parked inside whichever slot is on screen. It
 * draws a frame only when that slot's scroll progress changes or it resizes.
 * Any failure (no WebGL, lost context, import error) leaves the static G.
 */
export function RibbonLayer() {
  const { ready, enabled } = useMotion();

  useEffect(() => {
    if (!ready || !enabled) return;
    const desktop = window.matchMedia(DESKTOP_MOTION_QUERY);
    let cancelled = false;
    let booting = false;
    let teardown: (() => void) | null = null;
    let idleHandle = 0;

    const boot = async () => {
      if (cancelled || booting || teardown || !desktop.matches) return;
      booting = true;
      try {
        const { createRibbonScene } = await import('@/lib/ribbonScene');
        if (cancelled || teardown || !desktop.matches) return;
        teardown = mount(createRibbonScene);
      } catch {
        /* static G stays */
      } finally {
        booting = false;
      }
    };

    const schedule = () => {
      const w = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number };
      if (w.requestIdleCallback) idleHandle = w.requestIdleCallback(() => void boot(), { timeout: 2500 });
      else idleHandle = window.setTimeout(() => void boot(), 800);
    };
    const stop = () => {
      teardown?.();
      teardown = null;
    };
    const onChange = () => {
      if (desktop.matches) schedule();
      else stop();
    };

    if (document.readyState === 'complete') schedule();
    else window.addEventListener('load', schedule, { once: true });
    desktop.addEventListener('change', onChange);

    return () => {
      cancelled = true;
      window.removeEventListener('load', schedule);
      desktop.removeEventListener('change', onChange);
      const w = window as Window & { cancelIdleCallback?: (id: number) => void };
      if (w.cancelIdleCallback) w.cancelIdleCallback(idleHandle);
      window.clearTimeout(idleHandle);
      stop();
    };
  }, [ready, enabled]);

  return null;
}

function mount(createRibbonScene: (canvas: HTMLCanvasElement) => RibbonScene): () => void {
  const slots = Array.from(document.querySelectorAll<HTMLElement>('[data-ribbon-slot]'));
  if (slots.length === 0) return () => {};

  const canvas = document.createElement('canvas');
  canvas.className = 'ribbon-canvas';
  canvas.setAttribute('aria-hidden', 'true');

  let scene: RibbonScene;
  try {
    scene = createRibbonScene(canvas);
  } catch {
    return () => {};
  }

  let active: HTMLElement | null = null;
  let frame = 0;
  let dead = false;
  const visible = new Set<Element>();

  const draw = () => {
    frame = 0;
    if (!active || dead) return;
    const state = getRibbon(active.dataset.ribbonSlot as RibbonKey);
    scene.resize(active.clientWidth, active.clientHeight);
    scene.render(state.reveal, state.turn);
  };
  const request = () => {
    if (!frame && active && !dead) frame = window.requestAnimationFrame(draw);
  };

  const resizeObserver = new ResizeObserver(request);

  const deactivate = () => {
    if (!active) return;
    resizeObserver.unobserve(active);
    delete active.dataset.ribbonLive;
    canvas.remove();
    active = null;
  };
  const activate = (slot: HTMLElement) => {
    if (active === slot) return;
    deactivate();
    active = slot;
    slot.appendChild(canvas);
    slot.dataset.ribbonLive = 'true';
    resizeObserver.observe(slot);
    request();
  };

  const intersection = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      const next = slots.find((slot) => visible.has(slot));
      if (next) activate(next);
      else deactivate();
    },
    { rootMargin: '20% 0px' },
  );
  slots.forEach((slot) => intersection.observe(slot));

  const unsubscribe = onRibbon((key) => {
    if (active?.dataset.ribbonSlot === key) request();
  });

  // The enquiry ribbon resolves as its slot rises through the viewport.
  let killEnquiry: (() => void) | null = null;
  const enquirySlot = slots.find((slot) => slot.dataset.ribbonSlot === 'enquiry');
  if (enquirySlot) {
    void Promise.all([import('gsap'), import('gsap/ScrollTrigger')])
      .then(([{ gsap }, { ScrollTrigger }]) => {
        if (dead) return;
        gsap.registerPlugin(ScrollTrigger);
        const state = { reveal: 0, turn: 0.3 };
        const tween = gsap.to(state, {
          reveal: 1,
          turn: 0,
          ease: 'power1.out',
          onUpdate: () => setRibbon('enquiry', { reveal: state.reveal, turn: state.turn }),
          scrollTrigger: { trigger: enquirySlot, start: 'top 88%', end: 'center 52%', scrub: 0.6 },
        });
        killEnquiry = () => {
          tween.scrollTrigger?.kill();
          tween.kill();
        };
      })
      .catch(() => setRibbon('enquiry', { reveal: 1, turn: 0 }));
  }

  const destroy = () => {
    if (dead) return;
    dead = true;
    if (frame) window.cancelAnimationFrame(frame);
    intersection.disconnect();
    resizeObserver.disconnect();
    unsubscribe();
    killEnquiry?.();
    deactivate();
    canvas.removeEventListener('webglcontextlost', onLost);
    scene.dispose();
    setRibbon('enquiry', { reveal: 0, turn: 0 });
  };
  function onLost(event: Event) {
    event.preventDefault();
    destroy(); // static G returns
  }
  canvas.addEventListener('webglcontextlost', onLost);

  return destroy;
}
