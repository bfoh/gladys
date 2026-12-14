import counts from './sequences.json';
import type { SequenceSource } from './framePlayer';

/** Frame counts on disk and each film's version, written by scripts/count-frames.mjs. Regenerate after re-exporting frames. */
const table = counts as Record<string, { d?: number; m?: number; v?: string }>;

export function sequence(id: string, set: 'd' | 'm'): SequenceSource | null {
  const entry = table[id];
  // A clip with only one set plays it everywhere.
  const other = set === 'm' ? 'd' : 'm';
  const use = entry?.[set] ? set : entry?.[other] ? other : null;
  if (!entry || !use) return null;
  return { id, set: use, count: entry[use]!, version: entry.v };
}

export function frameSrc(id: string, set: 'd' | 'm', frame = 1): string {
  const version = table[id]?.v;
  return `/media/seq/${id}/${set}/${String(frame).padStart(4, '0')}.webp${version ? `?v=${version}` : ''}`;
}
