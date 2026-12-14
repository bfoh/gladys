/**
 * The gate's ornament, as photographed: gold scrollwork, the knot it grows from, and the gilded points
 * along the top rail. One source for the drawn gate (art.ts) and, for the scrollwork, the bands and papers
 * that scripts/build-ornament.mjs writes to public/media/ornament. No imports, so plain Node can read it.
 */

/** A quarter of the scrollwork, growing up and right from the centre; the other three are its mirrors. */
export const SCROLL =
  // The stem: an S that swells as it leaves the knot and ends in a curl.
  'M0 -2.2C2.6 -4.6 3 -7.2 3.2 -10C3.5 -14.4 5.4 -18.4 9.4 -20.2C12.8 -21.7 16.2 -20 16.2 -16.9C16.2 -14.5 14.1 -13.2 12.3 -14C11 -14.6 10.8 -16.2 11.8 -17C10.2 -17.2 8.6 -15.8 8 -13.6C7.2 -10.6 7.2 -6.8 4.6 -3.8C3.2 -2.2 1.6 -1 0 -.6Z' +
  // Leaves springing from it: outward, upward, and one back towards the middle.
  'M6.9 -10.2C9.2 -11.6 12 -11.2 13.6 -9.4C12 -9.6 11.2 -9 10.4 -7.8C9.4 -6.4 7.4 -6.4 6.2 -7.2Z' +
  'M8.2 -19.6C7.6 -22.2 8.6 -24.8 11.2 -26C10.8 -24.4 11.4 -23.4 12.6 -22.6C13.4 -22 13.6 -21.2 13.2 -20.6C11.6 -21 9.8 -20.6 8.2 -19.6Z' +
  'M3.6 -13.4C1.8 -14.2 .8 -16 1.2 -18.2C2 -17 3 -16.8 4.2 -17C4.4 -16 4 -14.6 3.6 -13.4Z' +
  'M15.8 -18.8C17.6 -19.4 19.2 -18.8 20 -17.2C18.8 -17.4 18 -17 17.2 -16C16.8 -16.8 16.4 -17.8 15.8 -18.8Z';

/** The four mirrors of a quarter. */
export const FOUR = ['', 'scale(-1 1)', 'scale(1 -1)', 'scale(-1 -1)'];

export const KNOT = 'M0 -4.4C2.2 -3 2.6 -1.4 2.6 0S2.2 3 0 4.4C-2.2 3 -2.6 1.4 -2.6 0S-2.2 -3 0 -4.4Z';

/** A gilded point standing on v = 0: its collar, then its blade. */
export const POINT = {
  collar: 'M-1 0V-4.4H1V0ZM-2.5 -4.4H2.5V-6H-2.5Z',
  blade: 'M0 -22C1.4 -17.4 3.9 -14.6 3.9 -11.4C3.9 -8.8 2 -7.4 1.1 -6H-1.1C-2 -7.4 -3.9 -8.8 -3.9 -11.4C-3.9 -14.6 -1.4 -17.4 0 -22Z',
} as const;
