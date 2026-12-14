import { WebGLRenderer } from 'three';
import { DriveScene } from './scene';
import type { Drive, Town } from './shot';

export type Live = { show(p: number): void; dispose(): void };

/** The finest picture asked for, in canvas pixels per CSS pixel, and the steps down when a device cannot keep up. */
const FINE = { light: [1.5, 1.2, 0.95, 0.75], full: [1.75, 1.4, 1.1, 0.85] };
/** A frame slower than this while scrolling counts against the current step. */
const SLOW_MS = 26;

/**
 * The drive, drawn as the page scrolls. Null where the browser has no WebGL or only a software one, which
 * would hold up the scroll: the page then shows the pictures made from this same scene. It draws only when
 * the scroll has moved, and drops its resolution if the device falls behind.
 */
export async function startLive(
  canvas: HTMLCanvasElement,
  town: Town,
  drive: Drive,
  { light, font, onLost }: { light: boolean; font: string; onLost: () => void },
): Promise<Live | null> {
  let renderer: WebGLRenderer;
  try {
    const context = canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: true,
    });
    // Some old Macs hand out a context that is already lost.
    if (!context || context.isContextLost()) return null;
    renderer = new WebGLRenderer({ canvas, context, antialias: true });
  } catch {
    return null;
  }
  let scene: DriveScene;
  try {
    scene = await DriveScene.create(renderer, town, drive, { light, font });
  } catch {
    renderer.dispose();
    return null;
  }
  const steps = light ? FINE.light : FINE.full;
  let step = 0;
  let dead = false;
  let frame = 0;
  let wanted = 0;
  let shown = -1;
  let last = 0;
  let slow = 0;
  let [width, height] = [0, 0];

  const size = () => {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, steps[step]));
    renderer.setSize(width, height, false);
    shown = -1;
  };
  const draw = (now: number) => {
    frame = 0;
    if (dead || !width || wanted === shown) return;
    // Only frames that follow one another say how fast the device is.
    const gap = now - last;
    last = now;
    if (gap < 120) {
      slow = gap > SLOW_MS ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 14 && step < steps.length - 1) {
        step += 1;
        slow = 0;
        size();
      }
    }
    shown = wanted;
    scene.render(shown, width, height);
  };
  const ask = () => {
    if (!frame && !dead) frame = requestAnimationFrame(draw);
  };
  const measure = () => {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (!w || !h || (w === width && h === height)) return;
    [width, height] = [w, h];
    size();
    ask();
  };
  const watch = new ResizeObserver(measure);
  const lost = (event: Event) => {
    event.preventDefault();
    if (!dead) onLost();
  };
  canvas.addEventListener('webglcontextlost', lost);

  const dispose = () => {
    if (dead) return;
    dead = true;
    cancelAnimationFrame(frame);
    watch.disconnect();
    canvas.removeEventListener('webglcontextlost', lost);
    scene.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };

  measure();
  watch.observe(canvas);
  return {
    show(p) {
      wanted = p;
      // Called from inside the scroll's own animation frame: draw there, not a frame late.
      if (frame) return;
      draw(performance.now());
    },
    dispose,
  };
}
