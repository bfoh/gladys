import { OPEN, PATCH, SIZE, STEP, type Hour } from './view';

const COUNT = OPEN / STEP + 1;

/** Both ends first, then ever finer steps between them: the swing works early and only gets smoother. */
const ORDER = (() => {
  const order = [COUNT - 1, 0];
  for (let gap = 16; gap >= 1; gap /= 2) for (let i = 0; i < COUNT; i += gap) if (!order.includes(i)) order.push(i);
  return order;
})();

/**
 * The gate at one hour of the day, with its leaf at any angle. The page's own <img> shows the gate standing
 * open; the first time the leaf moves, a canvas takes its place, holding the same picture with the part
 * around the leaf changed for the angle.
 */
export class Leaf {
  private readonly frames = new Map<number, HTMLImageElement>();
  private readonly ctx: CanvasRenderingContext2D | null;
  private base: ImageBitmap | null = null;
  private scale = 1;
  private started: Promise<void> | null = null;
  private angle = OPEN;
  private drawn = COUNT - 1;
  private live = false;
  private gone = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly still: HTMLImageElement,
    private readonly hour: Hour,
  ) {
    this.ctx = canvas.getContext('2d');
    // A browser short of memory may empty the canvas: draw it all again.
    canvas.addEventListener('contextrestored', this.restore);
  }

  /** Fetches the swing. Resolves once the leaf can stand both shut and open; the rest follows. */
  load(): Promise<void> {
    this.started ??= (async () => {
      this.still.loading = 'eager';
      await this.still.decode();
      const src = this.still.currentSrc;
      this.scale = src.includes(`-${SIZE[0] / 2}.`) ? 0.5 : 1;
      // Safari can draw a large <img> of the page before it is decoded, which leaves the canvas empty:
      // take a decoded copy of the same file instead.
      const copy = fetch(src).then((r) => r.blob()).then((b) => createImageBitmap(b));
      const [base] = await Promise.all([copy, ...ORDER.slice(0, 2).map((i) => this.fetch(i))]);
      if (this.gone) return base.close();
      this.base = base;
      this.draw();
      void this.rest();
    })();
    return this.started;
  }

  private async rest(): Promise<void> {
    const queue = ORDER.slice(2);
    const worker = async () => {
      for (let i = queue.shift(); i !== undefined && !this.gone; i = queue.shift()) await this.fetch(i).catch(() => {});
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
  }

  private async fetch(i: number): Promise<void> {
    const img = new Image();
    img.decoding = 'async';
    img.src = `/media/gate/${this.hour}/${SIZE[0] * this.scale}/${String(i).padStart(2, '0')}.webp`;
    await img.decode();
    if (this.gone) return;
    this.frames.set(i, img);
    this.draw();
  }

  turn(angle: number): void {
    this.angle = angle;
    this.draw();
  }

  private draw(): void {
    const { ctx, canvas, still, base, scale } = this;
    const want = this.angle / STEP;
    let best = -1;
    for (const i of this.frames.keys()) if (best < 0 || Math.abs(i - want) < Math.abs(best - want)) best = i;
    if (best < 0 || best === this.drawn || !ctx || !base) return;
    if (!this.live) {
      canvas.width = SIZE[0] * scale;
      canvas.height = SIZE[1] * scale;
      ctx.drawImage(base, 0, 0);
      this.live = true;
      canvas.hidden = false;
      still.style.visibility = 'hidden';
    }
    const [x, y, w, h] = PATCH.map((v) => v * scale);
    ctx.clearRect(x, y, w, h);
    ctx.drawImage(this.frames.get(best)!, x, y, w, h);
    this.drawn = best;
  }

  private readonly restore = (): void => {
    this.live = false;
    this.drawn = -1;
    this.draw();
  };

  destroy(): void {
    this.gone = true;
    this.canvas.removeEventListener('contextrestored', this.restore);
    this.frames.clear();
    this.base?.close();
    this.base = null;
    this.canvas.hidden = true;
    this.still.style.visibility = '';
  }
}
