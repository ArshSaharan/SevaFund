import { MARK_HOOKS_PATH } from '../logo/brand-mark';

/** Texture size. The mark is measured once at this size and stays sharp when scaled up. */
export const FIELD_SIZE = 512;

/** Distance outside the mark, in pixels, over which the edge value runs from 128 down to 0. */
const EDGE_RANGE = 12;

/**
 * Turns the flat logo into something a light can fall on. For every pixel:
 *   R  signed distance to the outline (128 is the outline), so the edge is crisp at any size
 *   G  height, rounded like the top of a drop: 0 at the outline, 255 along the middle
 *   BA the slope of that height, which is where the reflections come from
 */
export function buildMarkField(): Uint8Array | null {
  const n = FIELD_SIZE;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.scale(n / 100, n / 100);
  ctx.fill(new Path2D(MARK_HOOKS_PATH));
  const alpha = ctx.getImageData(0, 0, n, n).data;

  const inside = new Float32Array(n * n);
  const outside = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    const on = alpha[i * 4 + 3] > 127;
    inside[i] = on ? 1e9 : 0;
    outside[i] = on ? 0 : 1e9;
  }
  squaredDistances(inside, n);
  squaredDistances(outside, n);

  let deepest = 1;
  for (let i = 0; i < n * n; i++) deepest = Math.max(deepest, Math.sqrt(inside[i]));

  let height: Float32Array = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    const d = Math.min(1, Math.sqrt(inside[i]) / deepest);
    height[i] = Math.sqrt(1 - (1 - d) * (1 - d));
  }
  // The raw height has a crease down the middle of each stroke. Metal has none.
  for (let pass = 0; pass < 3; pass++) height = blur(height, n, 9);

  // Distances are measured from whole pixels; a small blur takes the stair-steps off the outline.
  let signed: Float32Array = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) signed[i] = Math.max(-EDGE_RANGE, Math.min(EDGE_RANGE, Math.sqrt(inside[i]) - Math.sqrt(outside[i])));
  for (let pass = 0; pass < 2; pass++) signed = blur(signed, n, 1);

  const out = new Uint8Array(n * n * 4);
  const slope = 22;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const dx = height[y * n + Math.min(n - 1, x + 1)] - height[y * n + Math.max(0, x - 1)];
      const dy = height[Math.min(n - 1, y + 1) * n + x] - height[Math.max(0, y - 1) * n + x];
      out[i * 4] = byte(0.5 + signed[i] / (2 * EDGE_RANGE));
      out[i * 4 + 1] = byte(height[i]);
      out[i * 4 + 2] = byte(0.5 + dx * slope * 0.5);
      out[i * 4 + 3] = byte(0.5 + dy * slope * 0.5);
    }
  }
  return out;
}

function byte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v * 255)));
}

/** Exact squared distance to the nearest zero, in place (Felzenszwalb and Huttenlocher, 2012). */
function squaredDistances(grid: Float32Array, n: number): void {
  const f = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);

  const line = (start: number, step: number) => {
    for (let q = 0; q < n; q++) f[q] = grid[start + q * step];
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < n; q++) {
      let s: number;
      do {
        const r = v[k];
        s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r);
      } while (s <= z[k] && --k > -1);
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      const r = v[k];
      grid[start + q * step] = (q - r) * (q - r) + f[r];
    }
  };

  for (let x = 0; x < n; x++) line(x, n);
  for (let y = 0; y < n; y++) line(y * n, 1);
}

/** Box blur, across and then down. */
function blur(src: Float32Array, n: number, radius: number): Float32Array {
  const pass = (input: Float32Array, step: number, lineStep: number) => {
    const out = new Float32Array(n * n);
    const width = radius * 2 + 1;
    for (let l = 0; l < n; l++) {
      const start = l * lineStep;
      const at = (q: number) => input[start + Math.max(0, Math.min(n - 1, q)) * step];
      let sum = 0;
      for (let q = -radius; q <= radius; q++) sum += at(q);
      for (let q = 0; q < n; q++) {
        out[start + q * step] = sum / width;
        sum += at(q + radius + 1) - at(q - radius);
      }
    }
    return out;
  };
  return pass(pass(src, 1, n), n, 1);
}
