import counts from './sequences.json';
import type { SequenceSource } from './framePlayer';

/** Frame counts on disk, written by scripts/count-frames.mjs. Regenerate after re-exporting frames. */
const table = counts as Record<string, { d?: number; m?: number }>;

export function sequence(id: string, set: 'd' | 'm'): SequenceSource | null {
  const entry = table[id];
  const count = entry?.[set] ?? (set === 'm' ? entry?.d : undefined);
  if (!count) return null;
  return { id, set: entry?.[set] ? set : 'd', count };
}

export function frameSrc(id: string, set: 'd' | 'm', frame = 1): string {
  return `/media/seq/${id}/${set}/${String(frame).padStart(4, '0')}.webp`;
}
