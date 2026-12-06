import data from './interior.json';

/**
 * The interior walkthrough's timing, written by scripts/prepare-interior.mjs.
 * Everything here is a share of the chapter's scroll (0–1) unless it says otherwise.
 */
type Knot = readonly [scroll: number, film: number];
type InteriorData = {
  /** Scroll the film was paced for on desktop, in vh. */
  vh: number;
  sets: Record<'d' | 'm', { count: number; knots: Knot[] }>;
  /** Where each beat starts and ends. */
  beats: Record<string, [number, number]>;
  /** Where the camera crosses each doorway. */
  blooms: number[];
  /** When each room is on screen: turning to its door, first resting there, the end of its last hold. */
  rooms: Record<string, RoomSpan>;
};
export type RoomSpan = { enter: number; rest: number; leave: number };

export const interior = data as unknown as InteriorData;

/** Scroll → film for one frame set: straight while the camera moves, flat while it holds. */
export function piecewise(knots: readonly Knot[]): (p: number) => number {
  return (p) => {
    if (p <= knots[0][0]) return knots[0][1];
    for (let i = 1; i < knots.length; i += 1) {
      const [s1, f1] = knots[i];
      if (p > s1) continue;
      const [s0, f0] = knots[i - 1];
      return s1 === s0 ? f1 : f0 + ((p - s0) / (s1 - s0)) * (f1 - f0);
    }
    return knots[knots.length - 1][1];
  };
}

/** Where a beat starts and ends; [0, 0] for a beat that is not in the film. */
export function beat(id: string): readonly [number, number] {
  return interior.beats[id] ?? [0, 0];
}

/** When a room is on screen, or null for a room the film does not visit. */
export function roomSpan(roomId: string): RoomSpan | null {
  return interior.rooms[roomId] ?? null;
}

/**
 * What the light layer over the film should draw, shared between the chapter's timeline (which
 * sets it) and the WebGL overlay (which draws it), so scroll updates never re-render React.
 */
export type InteriorFxState = {
  /** 0–1: the warm bloom as the camera crosses a doorway. */
  bloom: number;
  /** 0–1: how strongly the vignette and grain show. Eases off under the room cards. */
  lens: number;
  /** Changes with the scroll, so the grain moves only when the film does. */
  seed: number;
  /** The opening arch, as a share of the stage: inset from each side and the top corner radius (of the width). 0s once open. */
  arch: { top: number; side: number; radius: number };
  /** 0–1: the lit rim on the arch while it opens. */
  rim: number;
};

const state: InteriorFxState = { bloom: 0, lens: 0, seed: 0, arch: { top: 0, side: 0, radius: 0 }, rim: 0 };
const listeners = new Set<() => void>();

export function getInteriorFx(): InteriorFxState {
  return state;
}

export function setInteriorFx(next: Partial<InteriorFxState>): void {
  Object.assign(state, next);
  listeners.forEach((fn) => fn());
}

export function onInteriorFx(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
