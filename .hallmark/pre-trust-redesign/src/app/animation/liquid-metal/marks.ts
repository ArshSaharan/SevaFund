/**
 * Shapes that can be cast in liquid metal.
 *
 * Each mark paints a solid black silhouette on a transparent canvas (anything
 * painted is "metal"; holes are cut with `destination-out`). Paths use a
 * 100 × 100 viewBox, scaled to the raster size, and keep ~6% padding so the
 * bevel never touches the frame.
 */

import { MARK_COIN, MARK_HOOKS_PATH } from '../../components/logo/brand-mark';

export type MarkId = 'brand' | 'medical' | 'emergency' | 'education' | 'community' | 'animals' | 'wordmark';

export interface Mark {
  /** width / height */
  aspect: number;
  /** Longest side of the height map, in px. Bigger = finer bevel, slower solve. */
  resolution: number;
  /** Poisson relaxation passes. Sets the bevel width (≈ √iterations px). */
  iterations: number;
  /**
   * Normalise heights against the tallest point within this many px instead of
   * the whole mark, so thin strokes bevel as fully as thick ones (type).
   */
  localNormalize?: number;
  paint(ctx: CanvasRenderingContext2D, w: number, h: number): void | Promise<void>;
}

function inViewBox(ctx: CanvasRenderingContext2D, w: number, h: number, draw: () => void): void {
  ctx.save();
  ctx.scale(w / 100, h / 100);
  ctx.fillStyle = '#000';
  ctx.strokeStyle = '#000';
  draw();
  ctx.restore();
}

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, (rot * Math.PI) / 180, 0, Math.PI * 2);
  ctx.fill();
}

export const MARKS: Record<MarkId, Mark> = {
  /**
   * The SevaFund mark: the S and its coin cast as separate pieces of metal. The S is thickened slightly
   * with rounded joins, and the clearance around the coin is cut a little wider, so the thin tips where the
   * S wraps the coin don't turn into needles under the bevel.
   */
  brand: {
    aspect: 1,
    resolution: 560,
    iterations: 260,
    paint: (ctx, w, h) =>
      inViewBox(ctx, w, h, () => {
        // The mark spans y 8.5–91.5; draw it at 92% so the bevel stays clear of the frame.
        ctx.translate(50, 50);
        ctx.scale(0.92, 0.92);
        ctx.translate(-50, -50);
        const hooks = new Path2D(MARK_HOOKS_PATH);
        ctx.fill(hooks);
        ctx.lineJoin = 'round';
        ctx.lineWidth = 3;
        ctx.stroke(hooks);
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath();
        ctx.arc(MARK_COIN.cx, MARK_COIN.cy, MARK_COIN.r + 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        ctx.beginPath();
        ctx.arc(MARK_COIN.cx, MARK_COIN.cy, MARK_COIN.r + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }),
  },

  /** Medical — a soft-cornered cross. */
  medical: {
    aspect: 1,
    resolution: 480,
    iterations: 240,
    paint: (ctx, w, h) =>
      inViewBox(ctx, w, h, () => {
        ctx.beginPath();
        ctx.roundRect(37, 12, 26, 76, 8);
        ctx.roundRect(12, 37, 76, 26, 8);
        ctx.fill('nonzero');
      }),
  },

  /** Emergency — a lightning bolt. */
  emergency: {
    aspect: 1,
    resolution: 480,
    iterations: 220,
    paint: (ctx, w, h) =>
      inViewBox(ctx, w, h, () => {
        const bolt = new Path2D('M54 8 L22 55 H46 L39 92 L78 41 H54 L66 8 Z');
        ctx.lineJoin = 'round';
        ctx.lineWidth = 5;
        ctx.fill(bolt);
        ctx.stroke(bolt);
      }),
  },

  /** Education — an open book. */
  education: {
    aspect: 1,
    resolution: 480,
    iterations: 200,
    paint: (ctx, w, h) =>
      inViewBox(ctx, w, h, () => {
        ctx.lineJoin = 'round';
        ctx.lineWidth = 3;
        const left = new Path2D('M47.5 27 C38 19.5 25 17.5 9 19.5 V77 C25 75 38 77 47.5 85 Z');
        const right = new Path2D('M52.5 27 C62 19.5 75 17.5 91 19.5 V77 C75 75 62 77 52.5 85 Z');
        ctx.fill(left);
        ctx.stroke(left);
        ctx.fill(right);
        ctx.stroke(right);
      }),
  },

  /** Community — three circles drawn together. */
  community: {
    aspect: 1,
    resolution: 480,
    iterations: 260,
    paint: (ctx, w, h) =>
      inViewBox(ctx, w, h, () => {
        ellipse(ctx, 50, 33, 21, 21);
        ellipse(ctx, 31, 64, 21, 21);
        ellipse(ctx, 69, 64, 21, 21);
        ctx.globalCompositeOperation = 'destination-out';
        ellipse(ctx, 50, 54, 7.5, 7.5);
      }),
  },

  /** Animals — a paw print. */
  animals: {
    aspect: 1,
    resolution: 480,
    iterations: 200,
    paint: (ctx, w, h) =>
      inViewBox(ctx, w, h, () => {
        ctx.beginPath();
        ctx.moveTo(50, 46);
        ctx.bezierCurveTo(64, 46, 80, 62, 78, 76);
        ctx.bezierCurveTo(76.5, 87, 64, 89, 50, 84);
        ctx.bezierCurveTo(36, 89, 23.5, 87, 22, 76);
        ctx.bezierCurveTo(20, 62, 36, 46, 50, 46);
        ctx.fill();
        ellipse(ctx, 22, 43, 8.5, 11, -24);
        ellipse(ctx, 38.5, 25, 9.5, 12.5, -8);
        ellipse(ctx, 61.5, 25, 9.5, 12.5, 8);
        ellipse(ctx, 78, 43, 8.5, 11, 24);
      }),
  },

  /** The SevaFund wordmark, set in the display face. */
  wordmark: {
    aspect: 4.4,
    resolution: 1400,
    iterations: 160,
    localNormalize: 26,
    paint: async (ctx, w, h) => {
      const size = Math.round(h * 0.72);
      const font = `600 ${size}px Newsreader, Georgia, serif`;
      try {
        await document.fonts?.load(font, 'SevaFund');
      } catch {
        /* fall back to whatever serif is available */
      }
      ctx.save();
      ctx.font = font;
      ctx.fillStyle = '#000';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      // Track the letters in slightly, and scale down if the face runs wide.
      const metrics = ctx.measureText('SevaFund');
      const maxWidth = w * 0.92;
      const scale = Math.min(1, maxWidth / metrics.width);
      ctx.translate(w / 2, h * 0.5 + (metrics.actualBoundingBoxAscent * scale) / 2 - (metrics.actualBoundingBoxDescent * scale) / 2);
      ctx.scale(scale, scale);
      // Thicken hairlines so every stroke can hold a bevel.
      ctx.lineWidth = size * 0.045;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#000';
      ctx.fillText('SevaFund', 0, 0);
      ctx.strokeText('SevaFund', 0, 0);
      ctx.restore();
    },
  },
};
