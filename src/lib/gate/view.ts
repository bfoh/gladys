/**
 * How the pictures of the gate fit together: shared by the page (TheGate.tsx) and by the renderer that makes
 * them (scripts/gate). Everything is a fraction of the whole view, from its top left. No imports, so plain
 * Node can read it too.
 */
export type PartId = 'lamp' | 'cap' | 'ornament' | 'spears';
export type Hour = 'day' | 'night';

/** Fully open, in degrees from shut, and the step between two pictures of the leaf. */
export const OPEN = 66;
export const STEP = 2;

/** The masters' size, and the part of them that changes as the leaf swings: x, y, w, h, all even, so halves fit too. */
export const SIZE = [1820, 1300] as const;
export const PATCH = [718, 260, 484, 936] as const;

/** Where the lamps are. */
export const LAMPS = [
  [0.3288, 0.112],
  [0.6405, 0.117],
] as const;

/** Close-ups are photographed this much taller than the view, to fill a stage that is taller too. */
export const TALL = 1.4;

/** What each close-up centres on, how far it moves in, and where the leaf stands for it. */
export const CLOSE: Record<PartId, { at: readonly [number, number]; zoom: number; angle: number }> = {
  lamp: { at: [0.3288, 0.126], zoom: 5, angle: OPEN },
  cap: { at: [0.335, 0.2], zoom: 4, angle: OPEN },
  ornament: { at: [0.4571, 0.5333], zoom: 4, angle: 12 },
  spears: { at: [0.4896, 0.2697], zoom: 4, angle: 12 },
};
