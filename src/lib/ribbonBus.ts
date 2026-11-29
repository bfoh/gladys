/**
 * Tiny pub/sub between the scroll timelines (which know the progress) and
 * the single WebGL canvas (which draws the ribbon). No React state involved,
 * so scroll updates never re-render the tree.
 */
export type RibbonState = { reveal: number; turn: number };
export type RibbonKey = 'enquiry';

const state: Record<RibbonKey, RibbonState> = {
  enquiry: { reveal: 0, turn: 0 },
};
const listeners = new Set<(key: RibbonKey) => void>();

export function setRibbon(key: RibbonKey, next: RibbonState): void {
  const s = state[key];
  if (s.reveal === next.reveal && s.turn === next.turn) return;
  s.reveal = next.reveal;
  s.turn = next.turn;
  listeners.forEach((fn) => fn(key));
}

export function getRibbon(key: RibbonKey): RibbonState {
  return state[key];
}

export function onRibbon(fn: (key: RibbonKey) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
