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
  /** The film's version, from sequences.json: new pictures get a new address. */
  version?: string;
  /** Play the files last to first (a clip filmed the other way). Index 0 is then the last file. */
  reverse?: boolean;
};

export type FramePlayerOptions = {
  /** Focal point used when cropping, 0–1 on each axis. Read at every draw: a caller may move it as the film plays. */
  focus?: { x: number; y: number };
  maxCache?: number;
  ahead?: number;
  behind?: number;
  concurrency?: number;
  /**
   * How many frames past the decoded window to fetch, undecoded, while the scroll rests, so they
   * are already on the device when the scroll gets there. A compressed frame is a few KB where
   * a decoded one is a megabyte or more, so this can reach far further than `ahead` can.
   * Infinity: the whole clip.
   */
  prefetch?: number;
  /** The most frames to keep as bytes (nearest the current one). Default: all of them. */
  keepBytes?: number;
  /** Where fetched frames are kept as bytes. A LazyPlayer shares one across its players. */
  bytes?: FrameBytes;
  /**
   * The most canvas pixels per CSS pixel. A canvas finer than the frames drawn on it only costs
   * time to fill, so sets made of small frames (phones) ask for less than the default 1.5.
   */
  maxDpr?: number;
  /**
   * Thin out a dense clip on a device that cannot keep up: once screen updates run slow, a fast
   * scroll loads every second or fourth frame, and a slow one every frame again.
   */
  adaptive?: boolean;
  /** Progress (0–1) to start at, so a re-created player resumes where the scroll is. */
  start?: number;
  /** Load this many opening frames first and report them through onWarmProgress. */
  warm?: number;
  /** Called once, after the first frame has been drawn. */
  onFirstDraw?: () => void;
  /** Called as the first `warm` frames finish loading, with a 0–1 fraction. */
  onWarmProgress?: (fraction: number) => void;
};

/**
 * Frames as fetched, before decoding. Every frame is fetched exactly once and kept here, so
 * decoding it (again, after it has been dropped from the decoded cache, or for the first time
 * after a background fetch) never goes back to the network or depends on the browser's cache.
 */
export type FrameBytes = { blobs: Map<number, Blob>; pending: Map<number, Promise<Blob>> };

export function frameUrl(source: SequenceSource, index: number): string {
  const file = source.reverse ? source.count - index : index + 1;
  return `/media/seq/${source.id}/${source.set}/${String(file).padStart(4, '0')}.webp${source.version ? `?v=${source.version}` : ''}`;
}

const MAX_DPR = 1.5;
/** How long the scroll must be still before the player treats it as resting. */
const REST_MS = 180;
const MAX_BACKING_WIDTH = 1920;
const MAX_TRIES = 4;
const RETRY_MS = 800;

// Background fetching waits for the page to rest. One scroll listener serves every player.
const awake = new Set<FramePlayer>();
let lastScroll = 0;
let restTimer = 0;
let watching = false;
function scrolled(): void {
  lastScroll = performance.now();
  window.clearTimeout(restTimer);
  restTimer = window.setTimeout(() => awake.forEach((player) => player.fetchAhead()), REST_MS + 20);
}
function watchScroll(): void {
  if (!watching) {
    watching = true;
    window.addEventListener('scroll', scrolled, { passive: true });
  }
  // A player that wakes while the page is already resting should start fetching too.
  window.clearTimeout(restTimer);
  restTimer = window.setTimeout(() => awake.forEach((player) => player.fetchAhead()), REST_MS + 20);
}

/**
 * A decoded frame. Chromium decodes to an ImageBitmap: the picture is ready to draw and is freed
 * the moment it is dropped (a throttled phone went from 38 to 50 fps, measured 2026-12-13).
 * Safari's engine measured slower that way, so it and the rest keep an <img>.
 */
type Picture = HTMLImageElement | ImageBitmap;
const isBitmap = (picture: Picture): picture is ImageBitmap => 'close' in picture;
const release = (picture: Picture) => {
  if (isBitmap(picture)) picture.close();
  else picture.src = '';
};

async function decode(blob: Blob): Promise<Picture> {
  if ('userAgentData' in navigator && 'createImageBitmap' in window) return createImageBitmap(blob);
  const img = new Image();
  img.decoding = 'async';
  const url = URL.createObjectURL(blob);
  img.src = url;
  try {
    await img.decode();
  } catch (error) {
    if (!img.complete || img.naturalWidth === 0) throw error;
  } finally {
    URL.revokeObjectURL(url);
  }
  return img;
}

export class FramePlayer {
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly frames = new Map<number, Picture>();
  private readonly inFlight = new Set<number>();
  /** Frames that did not load, and when each may be asked for again (a dropped connection comes back). */
  private readonly failed = new Map<number, { tries: number; after: number }>();
  private readonly opts: Required<Omit<FramePlayerOptions, 'onFirstDraw' | 'onWarmProgress' | 'start' | 'warm' | 'bytes'>> &
    Pick<FramePlayerOptions, 'onFirstDraw' | 'onWarmProgress'>;
  private readonly bytes: FrameBytes;
  private fetching = 0;
  private readonly resizeObserver: ResizeObserver | null = null;
  private target = 0;
  private direction = 1;
  private drawn = -1;
  private raf = 0;
  private destroyed = false;
  private firstDrawn = false;
  private warm = 0;
  private warmLoaded = 0;
  /** Adaptive clips: load only every `stride`th frame. 1 unless the device is behind and the scroll is fast. */
  private stride = 1;
  private moved = 0;
  private pace = 0;
  private screenMs = 16;
  private behindhand = false;
  private settle = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly source: SequenceSource,
    options: FramePlayerOptions = {},
  ) {
    const ahead = options.ahead ?? 10;
    const behind = options.behind ?? 4;
    this.opts = {
      focus: options.focus ?? { x: 0.5, y: 0.5 },
      // Never smaller than the window being loaded, or frames would be dropped as they arrive.
      maxCache: Math.max(options.maxCache ?? 28, ahead + behind + 2),
      ahead,
      behind,
      concurrency: options.concurrency ?? 4,
      prefetch: options.prefetch ?? 0,
      keepBytes: options.keepBytes ?? Infinity,
      maxDpr: options.maxDpr ?? MAX_DPR,
      adaptive: options.adaptive ?? false,
      onFirstDraw: options.onFirstDraw,
      onWarmProgress: options.onWarmProgress,
    };
    this.bytes = options.bytes ?? { blobs: new Map(), pending: new Map() };
    this.target = Math.round(Math.min(1, Math.max(0, options.start ?? 0)) * (source.count - 1));
    this.ctx = canvas.getContext('2d', { alpha: false });
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(canvas);
    }
    this.resize();
    if (options.warm) this.warmUp(options.warm);
    this.pump();
    awake.add(this);
    watchScroll();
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
    if (this.opts.adaptive) this.adapt(Math.abs(next - this.target));
    this.direction = next > this.target ? 1 : -1;
    this.target = next;
    // The film is still moving (the scroll timeline glides on for a moment after the finger stops).
    scrolled();
    this.pump();
    // Draw now, not on the next animation frame. The scroll timeline calls this from inside an
    // animation frame; asking for another one there lands a frame late, and the request made on
    // the following tick is then swallowed by the one still pending, so the film only ever
    // showed a new picture on every second frame.
    this.draw();
  }

  /** Weighs the film's pace against the screen's. A device found slow once stays thinned out until the player sleeps. */
  private adapt(step: number): void {
    const now = performance.now();
    const ms = now - this.moved;
    this.moved = now;
    if (ms < 4 || ms > 160) return; // the same instant, or the first move after a rest
    this.screenMs += (Math.min(ms, 60) - this.screenMs) * 0.12;
    this.pace += ((step * 1000) / ms - this.pace) * 0.3;
    // Moves far apart are either a slow scroll or a slow device; only with the film moving fast is it the device.
    if (this.screenMs > 23 && this.pace > 22) this.behindhand = true;
    if (!this.behindhand) return;
    this.stride = this.pace > 72 ? 4 : this.pace > 22 ? 2 : 1;
    window.clearTimeout(this.settle);
    if (this.stride > 1) {
      this.settle = window.setTimeout(() => {
        this.stride = 1;
        this.pace = 0;
        this.pump();
      }, 140);
    }
  }

  destroy(): void {
    this.destroyed = true;
    window.clearTimeout(this.settle);
    cancelAnimationFrame(this.raf);
    awake.delete(this);
    this.resizeObserver?.disconnect();
    this.frames.forEach(release);
    this.frames.clear();
    this.inFlight.clear();
  }

  private resize(): void {
    const box = this.canvas.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, this.opts.maxDpr);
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
      if (index < 0 || index >= this.source.count || index % this.stride) continue;
      this.load(index, false);
    }
  }

  /**
   * Fetches frames beyond the decoded window without decoding them, nearest first in the
   * direction of travel, then the other way. Only while the page rests (someone reading the
   * chapter's words, or the chapter waiting just below the screen), two at a time: a moving
   * scroll needs every request and all of the processor for the frames it is about to show.
   */
  fetchAhead(): void {
    const { ahead, behind, concurrency, prefetch } = this.opts;
    if (!prefetch || this.destroyed) return;
    if (performance.now() - lastScroll < REST_MS) return;
    const { blobs, pending } = this.bytes;
    const count = this.source.count;
    while (this.fetching < 2 && this.inFlight.size < concurrency) {
      let next = -1;
      for (const [from, dir] of [
        [ahead + 1, this.direction],
        [behind + 1, -this.direction],
      ] as const) {
        for (let i = from; i <= prefetch; i += 1) {
          const index = this.target + i * dir;
          if (index < 0 || index >= count) break;
          if (!blobs.has(index) && !pending.has(index) && !this.blocked(index)) {
            next = index;
            break;
          }
        }
        if (next !== -1) break;
      }
      if (next === -1) return;
      const index = next;
      this.fetching += 1;
      this.fetchBytes(index, true)
        .catch(() => {
          this.fail(index);
        })
        .then(() => {
          this.fetching -= 1;
          // A timer, not a direct call, so a run of instant answers cannot hold the thread.
          if (!this.destroyed) window.setTimeout(() => this.fetchAhead(), 0);
        });
    }
  }

  /** The frame's bytes: from the store, from a fetch already under way, or from the network (once). */
  private fetchBytes(index: number, background = false): Promise<Blob> {
    const { blobs, pending } = this.bytes;
    const have = blobs.get(index);
    if (have) return Promise.resolve(have);
    let request = pending.get(index);
    if (!request) {
      request = fetch(frameUrl(this.source, index), background ? ({ priority: 'low' } as RequestInit) : undefined)
        .then((response) => {
          if (!response.ok) throw new Error(`Frame ${index}: ${response.status}`);
          return response.blob();
        })
        .then(
          (blob) => {
            pending.delete(index);
            blobs.set(index, blob);
            this.trimBytes();
            return blob;
          },
          (error) => {
            pending.delete(index);
            throw error;
          },
        );
      pending.set(index, request);
    }
    return request;
  }

  /** Keeps the byte store within `keepBytes`, dropping the frames furthest from the current one. */
  private trimBytes(): void {
    const { keepBytes } = this.opts;
    const { blobs } = this.bytes;
    if (this.destroyed || blobs.size <= keepBytes) return;
    const far = Array.from(blobs.keys())
      .filter((index) => !this.wanted(index))
      .sort((a, b) => Math.abs(b - this.target) - Math.abs(a - this.target));
    for (const index of far) {
      if (blobs.size <= keepBytes) break;
      blobs.delete(index);
    }
  }

  private blocked(index: number): boolean {
    const miss = this.failed.get(index);
    return miss !== undefined && performance.now() < miss.after;
  }

  /**
   * Notes a failed frame and tries again later, waiting longer each time. After MAX_TRIES it stops
   * asking by itself, and only asks again when the scroll next wants the frame.
   */
  private fail(index: number): void {
    const tries = (this.failed.get(index)?.tries ?? 0) + 1;
    const delay = RETRY_MS * 2 ** (Math.min(tries, MAX_TRIES) - 1);
    this.failed.set(index, { tries, after: performance.now() + delay });
    if (tries < MAX_TRIES && !this.destroyed) window.setTimeout(() => this.pump(), delay + 20);
  }

  private load(index: number, force: boolean): void {
    if (this.frames.has(index) || this.inFlight.has(index) || this.blocked(index)) return;
    if (!force && this.inFlight.size >= this.opts.concurrency) return;
    this.inFlight.add(index);
    const done = (picture: Picture | null) => {
      this.inFlight.delete(index);
      if (this.destroyed) {
        if (picture) release(picture);
        return;
      }
      if (picture) {
        this.failed.delete(index);
        this.frames.set(index, picture);
        this.evict();
        if (Math.abs(index - this.target) < Math.abs(this.drawn - this.target) || this.drawn === -1) this.requestDraw();
      } else {
        this.fail(index);
      }
      if (index < this.warm) {
        this.warmLoaded += 1;
        this.opts.onWarmProgress?.(this.warmLoaded / this.warm);
      }
      this.pump();
    };
    this.fetchBytes(index).then(
      (blob) => {
        if (this.destroyed) return done(null);
        decode(blob).then(done, () => done(null));
      },
      () => done(null),
    );
  }

  /** True for a frame inside the window pump() loads: `ahead` in the direction of travel, `behind` the other way. */
  private wanted(index: number): boolean {
    const offset = (index - this.target) * this.direction;
    return offset <= this.opts.ahead && offset >= -this.opts.behind;
  }

  /**
   * Drops the frames furthest from the current one, but never one pump() still wants. Going
   * by distance alone drops a frame far ahead in favour of a nearer one already passed; pump()
   * then asks for it again, and where the browser answers from memory at once (Safari) the
   * two never stop: the page freezes the moment the film starts.
   */
  private evict(): void {
    const { maxCache } = this.opts;
    if (this.frames.size <= maxCache) return;
    const spare = Array.from(this.frames.keys())
      .filter((index) => index !== this.drawn && !this.wanted(index))
      .sort((a, b) => Math.abs(b - this.target) - Math.abs(a - this.target));
    for (const index of spare) {
      if (this.frames.size <= maxCache) break;
      const dropped = this.frames.get(index);
      // Hand the memory back now. Left to the collector, a long clip's pictures pile up and Safari stops for a second to sweep.
      if (dropped) release(dropped);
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
    const iw = isBitmap(img) ? img.width : img.naturalWidth;
    const ih = isBitmap(img) ? img.height : img.naturalHeight;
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
  /** Outlives each player: a frame is fetched once, however often the chapter sleeps and wakes. */
  private readonly bytes: FrameBytes = { blobs: new Map(), pending: new Map() };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly source: SequenceSource,
    private readonly options: FramePlayerOptions = {},
  ) {}

  wake(): void {
    if (!this.player) {
      this.player = new FramePlayer(this.canvas, this.source, { ...this.options, start: this.progress, bytes: this.bytes });
    }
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
