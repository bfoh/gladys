/**
 * Draws one frame of a WebP image sequence onto a canvas for a given progress (0–1).
 *
 * - Loads the requested frame first, then frames ahead in the direction of travel,
 *   with at most `concurrency` requests in flight.
 * - Keeps a bounded cache; the frames furthest from the current position are dropped first.
 * - Until the requested frame is decoded, the nearest decoded frame is drawn instead,
 *   so scrubbing never shows a blank canvas once the first frame has arrived.
 * - Cover-fits the frame to the canvas box, with an optional focal point.
 */
export type SequenceSource = {
  /** Folder under /media/seq, e.g. "drone-ascent". */
  id: string;
  /** "d" = desktop set (1280 wide, 12fps), "m" = phone set. */
  set: 'd' | 'm';
  count: number;
  /** Play the files last to first (a clip filmed the other way). Index 0 is then the last file. */
  reverse?: boolean;
};

export type FramePlayerOptions = {
  /** Focal point used when cropping, 0–1 on each axis. */
  focus?: { x: number; y: number };
  maxCache?: number;
  ahead?: number;
  behind?: number;
  concurrency?: number;
  /** Progress (0–1) to start at, so a re-created player resumes where the scroll is. */
  start?: number;
  /** Load this many opening frames first and report them through onWarmProgress. */
  warm?: number;
  /** Called once, after the first frame has been drawn. */
  onFirstDraw?: () => void;
  /** Called as the first `warm` frames finish loading, with a 0–1 fraction. */
  onWarmProgress?: (fraction: number) => void;
};

export function frameUrl(source: SequenceSource, index: number): string {
  const file = source.reverse ? source.count - index : index + 1;
  return `/media/seq/${source.id}/${source.set}/${String(file).padStart(4, '0')}.webp`;
}

const MAX_DPR = 1.5;
const MAX_BACKING_WIDTH = 1920;

export class FramePlayer {
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly frames = new Map<number, HTMLImageElement>();
  private readonly inFlight = new Set<number>();
  private readonly failed = new Set<number>();
  private readonly opts: Required<Omit<FramePlayerOptions, 'onFirstDraw' | 'onWarmProgress' | 'start' | 'warm'>> &
    Pick<FramePlayerOptions, 'onFirstDraw' | 'onWarmProgress'>;
  private readonly resizeObserver: ResizeObserver | null = null;
  private target = 0;
  private direction = 1;
  private drawn = -1;
  private raf = 0;
  private destroyed = false;
  private firstDrawn = false;
  private warm = 0;
  private warmLoaded = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly source: SequenceSource,
    options: FramePlayerOptions = {},
  ) {
    this.opts = {
      focus: options.focus ?? { x: 0.5, y: 0.5 },
      maxCache: options.maxCache ?? 28,
      ahead: options.ahead ?? 10,
      behind: options.behind ?? 4,
      concurrency: options.concurrency ?? 4,
      onFirstDraw: options.onFirstDraw,
      onWarmProgress: options.onWarmProgress,
    };
    this.target = Math.round(Math.min(1, Math.max(0, options.start ?? 0)) * (source.count - 1));
    this.ctx = canvas.getContext('2d', { alpha: false });
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(canvas);
    }
    this.resize();
    if (options.warm) this.warmUp(options.warm);
    this.pump();
  }

  get count(): number {
    return this.source.count;
  }

  /** Load the first `n` frames before anything else (used for the opening shot). */
  warmUp(n: number): void {
    this.warm = Math.min(n, this.source.count);
    for (let i = 0; i < this.warm; i += 1) this.load(i, true);
  }

  setProgress(progress: number): void {
    const p = progress < 0 ? 0 : progress > 1 ? 1 : progress;
    const next = Math.round(p * (this.source.count - 1));
    if (next === this.target) return;
    this.direction = next > this.target ? 1 : -1;
    this.target = next;
    this.pump();
    this.requestDraw();
  }

  destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObserver?.disconnect();
    this.frames.forEach((img) => {
      img.src = '';
    });
    this.frames.clear();
    this.inFlight.clear();
  }

  private resize(): void {
    const box = this.canvas.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const scale = Math.min(dpr, MAX_BACKING_WIDTH / box.width);
    const w = Math.max(1, Math.round(box.width * scale));
    const h = Math.max(1, Math.round(box.height * scale));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.drawn = -1;
      this.requestDraw();
    }
  }

  private pump(): void {
    if (this.destroyed) return;
    const { ahead, behind, concurrency } = this.opts;
    const wanted: number[] = [this.target];
    for (let i = 1; i <= ahead; i += 1) wanted.push(this.target + i * this.direction);
    for (let i = 1; i <= behind; i += 1) wanted.push(this.target - i * this.direction);
    for (const index of wanted) {
      if (this.inFlight.size >= concurrency) break;
      if (index < 0 || index >= this.source.count) continue;
      this.load(index, false);
    }
  }

  private load(index: number, force: boolean): void {
    if (this.frames.has(index) || this.inFlight.has(index) || this.failed.has(index)) return;
    if (!force && this.inFlight.size >= this.opts.concurrency) return;
    this.inFlight.add(index);
    const img = new Image();
    img.decoding = 'async';
    img.src = frameUrl(this.source, index);
    const done = (ok: boolean) => {
      this.inFlight.delete(index);
      if (this.destroyed) return;
      if (ok) {
        this.frames.set(index, img);
        this.evict();
        if (Math.abs(index - this.target) < Math.abs(this.drawn - this.target) || this.drawn === -1) this.requestDraw();
      } else {
        this.failed.add(index);
      }
      if (index < this.warm) {
        this.warmLoaded += 1;
        this.opts.onWarmProgress?.(this.warmLoaded / this.warm);
      }
      this.pump();
    };
    img
      .decode()
      .then(() => done(true))
      .catch(() => done(img.complete && img.naturalWidth > 0));
  }

  private evict(): void {
    const { maxCache } = this.opts;
    if (this.frames.size <= maxCache) return;
    const byDistance = Array.from(this.frames.keys()).sort(
      (a, b) => Math.abs(b - this.target) - Math.abs(a - this.target),
    );
    for (const index of byDistance) {
      if (this.frames.size <= maxCache) break;
      if (index === this.drawn) continue;
      this.frames.delete(index);
    }
  }

  private requestDraw(): void {
    if (this.raf || this.destroyed) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.draw();
    });
  }

  private nearestLoaded(): number {
    if (this.frames.has(this.target)) return this.target;
    for (let d = 1; d < this.source.count; d += 1) {
      // Prefer the frame behind the direction of travel: it is what the eye just saw.
      const back = this.target - d * this.direction;
      const fwd = this.target + d * this.direction;
      if (this.frames.has(back)) return back;
      if (this.frames.has(fwd)) return fwd;
    }
    return -1;
  }

  private draw(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const index = this.nearestLoaded();
    if (index === -1 || index === this.drawn) return;
    const img = this.frames.get(index);
    if (!img) return;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const scale = Math.max(cw / iw, ch / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (cw - dw) * this.opts.focus.x;
    const dy = (ch - dh) * this.opts.focus.y;
    ctx.drawImage(img, dx, dy, dw, dh);
    this.drawn = index;
    if (!this.firstDrawn) {
      this.firstDrawn = true;
      this.opts.onFirstDraw?.();
    }
  }
}

/**
 * A player that exists only while its section is near the screen.
 * Far away, its frames are released; the canvas keeps the last picture.
 */
export class LazyPlayer {
  private player: FramePlayer | null = null;
  private progress = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly source: SequenceSource,
    private readonly options: FramePlayerOptions = {},
  ) {}

  wake(): void {
    if (!this.player) this.player = new FramePlayer(this.canvas, this.source, { ...this.options, start: this.progress });
  }

  sleep(): void {
    this.player?.destroy();
    this.player = null;
  }

  setProgress(progress: number): void {
    this.progress = progress;
    this.player?.setProgress(progress);
  }
}

/** Calls onNear when the element comes within `margin` of the viewport, onFar when it leaves. */
export function watchNear(el: Element, onNear: () => void, onFar: () => void, margin = '120% 0px'): () => void {
  if (!('IntersectionObserver' in window)) {
    onNear();
    return () => {};
  }
  const io = new IntersectionObserver(([entry]) => (entry.isIntersecting ? onNear() : onFar()), { rootMargin: margin });
  io.observe(el);
  return () => io.disconnect();
}
