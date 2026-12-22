/**
 * SevaFund brand mark: geometry shared by the logo, the favicons and the liquid-metal cast.
 * Everything is in a 100 × 100 box.
 *
 * The mark is an S whose spine is a coin. Its two hooks hand the coin from one to the other, the way
 * a gift passes from donor to hospital.
 *
 * - The hooks are stretched 1.18× horizontally, so their verticals carry more weight than their
 *   horizontals, as in the Figtree wordmark.
 * - Their outer ends are cut at the same near-flat angle as Figtree's S.
 * - Their inner ends stop on a circle 5 units outside the coin, so the coin sits inset in the S.
 *
 * On its own the mark spans x 21.1–78.9 and y 8.5–91.5. The logo sets it on an indigo tile, like an
 * app icon, so it reads as an emblem beside the wordmark rather than as a stray "S".
 *
 * If this geometry changes, regenerate whatever is drawn from it: the favicon data URI in index.html,
 * public/favicon.ico, public/apple-touch-icon.png, and the liquid-metal 'brand' mark that reads it.
 */

/** Both hooks of the S, as one path. */
export const MARK_HOOKS_PATH =
  'M77.16 24.6A28.91 24.5 0 1 0 37.5 55.09A13.5 13.5 0 0 1 41.68 39.37A11.21 9.5 0 0 1 56.88 25.5Z' +
  'M22.84 75.4A28.91 24.5 0 1 0 62.5 44.91A13.5 13.5 0 0 1 58.32 60.63A11.21 9.5 0 0 1 43.12 74.5Z';

/** The coin at the heart of the S. */
export const MARK_COIN = { cx: 50, cy: 50, r: 8.5 } as const;

/** Corner radius of the app-icon tile. */
export const TILE_RADIUS = 23;

/** How the mark sits on the tile: scaled to 62% about the centre. */
export const TILE_MARK_TRANSFORM = 'matrix(0.62 0 0 0.62 19 19)';
