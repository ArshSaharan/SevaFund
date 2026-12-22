/**
 * Turns a mark into the bevelled height map the liquid-metal shader reads.
 *
 * The approach is the one used by paper-design/liquid-logo (PolyForm Shield
 * 1.0.0 — see liquid-shader.ts): treat the silhouette as a membrane pinned to
 * zero at its outline and relax Δu = −C a few hundred times. The unfinished
 * relaxation gives a rounded bevel near every edge and a flat top inside —
 * exactly what reads as poured metal.
 *
 * Differences from the original:
 *  - the solve runs in a Web Worker on typed arrays over interior pixels only,
 *    so it never blocks scrolling or the intro animation;
 *  - results are cached per mark for the lifetime of the page;
 *  - the output is a single-channel (R8) texture.
 */
import { MARKS, Mark, MarkId } from './marks';

export interface HeightMap {
  width: number;
  height: number;
  /** One byte per pixel: 255 at and outside the outline, falling to 0 on the flat top. */
  data: Uint8Array;
}

/* The worker body is kept as a plain string so no bundler transform can touch it. */
const WORKER_SOURCE = `
self.onmessage = function (e) {
  var id = e.data.id, mask = e.data.mask, W = e.data.width, H = e.data.height,
      iterations = e.data.iterations, radius = e.data.radius | 0;
  var n = W * H;

  // Interior = inside the shape and not on its outline (no 8-neighbour outside).
  var interior = new Int32Array(n), count = 0;
  for (var y = 1; y < H - 1; y++) {
    for (var x = 1; x < W - 1; x++) {
      var i = y * W + x;
      if (!mask[i]) continue;
      if (mask[i - 1] && mask[i + 1] && mask[i - W] && mask[i + W] &&
          mask[i - W - 1] && mask[i - W + 1] && mask[i + W - 1] && mask[i + W + 1]) {
        interior[count++] = i;
      }
    }
  }

  // Jacobi relaxation of Δu = −C with u = 0 on the outline (and outside).
  var u = new Float32Array(n), v = new Float32Array(n), C = 0.01, k, j, t;
  for (var it = 0; it < iterations; it++) {
    for (k = 0; k < count; k++) {
      j = interior[k];
      v[j] = (C + u[j + 1] + u[j - 1] + u[j + W] + u[j - W]) * 0.25;
    }
    t = u; u = v; v = t;
  }

  var out = new Uint8Array(n);
  out.fill(255);

  if (radius > 0) {
    // Local maximum (separable max filter), so each stroke is normalised by its own ridge.
    var a = new Float32Array(n), b = new Float32Array(n), x2, y2, m, lo, hi;
    for (y2 = 0; y2 < H; y2++) {
      var row = y2 * W;
      for (x2 = 0; x2 < W; x2++) {
        m = 0; lo = Math.max(0, x2 - radius); hi = Math.min(W - 1, x2 + radius);
        for (var q = lo; q <= hi; q++) { if (u[row + q] > m) m = u[row + q]; }
        a[row + x2] = m;
      }
    }
    for (x2 = 0; x2 < W; x2++) {
      for (y2 = 0; y2 < H; y2++) {
        m = 0; lo = Math.max(0, y2 - radius); hi = Math.min(H - 1, y2 + radius);
        for (var q2 = lo; q2 <= hi; q2++) { if (a[q2 * W + x2] > m) m = a[q2 * W + x2]; }
        b[y2 * W + x2] = m;
      }
    }
    for (k = 0; k < count; k++) {
      j = interior[k];
      var rl = b[j] > 0 ? Math.min(1, u[j] / b[j]) : 0;
      out[j] = Math.round(255 * (1 - rl * rl));
    }
  } else {
    var max = 0;
    for (k = 0; k < count; k++) { if (u[interior[k]] > max) max = u[interior[k]]; }
    if (max > 0) {
      for (k = 0; k < count; k++) {
        j = interior[k];
        var r = u[j] / max;
        out[j] = Math.round(255 * (1 - r * r));
      }
    }
  }
  self.postMessage({ id: id, data: out }, [out.buffer]);
};
`;

let worker: Worker | null = null;
let nextId = 0;
const pending = new Map<number, { resolve: (d: Uint8Array) => void; reject: (e: unknown) => void }>();

function getWorker(): Worker {
  if (worker) return worker;
  // The blob URL is kept for the page's lifetime: revoking it right away can
  // race the worker's script fetch in some browsers.
  const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }));
  worker = new Worker(url);
  worker.onmessage = (e: MessageEvent<{ id: number; data: Uint8Array }>) => {
    const job = pending.get(e.data.id);
    pending.delete(e.data.id);
    job?.resolve(e.data.data);
  };
  worker.onerror = (e) => {
    pending.forEach((job) => job.reject(e));
    pending.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

function solve(mask: Uint8Array, width: number, height: number, iterations: number, radius: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    try {
      getWorker().postMessage({ id, mask, width, height, iterations, radius }, [mask.buffer]);
    } catch (err) {
      pending.delete(id);
      reject(err);
    }
  });
}

/** Paint a mark at its raster size. Also used for the no-WebGL fallback. */
export async function rasterizeMark(mark: Mark): Promise<HTMLCanvasElement> {
  const width = Math.round(mark.aspect >= 1 ? mark.resolution : mark.resolution * mark.aspect);
  const height = Math.round(mark.aspect >= 1 ? mark.resolution / mark.aspect : mark.resolution);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2D canvas unavailable');
  await mark.paint(ctx, width, height);
  return canvas;
}

async function build(id: MarkId): Promise<HeightMap> {
  const mark = MARKS[id];
  const canvas = await rasterizeMark(mark);
  const { width, height } = canvas;
  const pixels = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;

  const mask = new Uint8Array(width * height);
  for (let i = 0, p = 3; i < mask.length; i++, p += 4) {
    mask[i] = pixels[p] > 24 ? 1 : 0;
  }

  const data = await solve(mask, width, height, mark.iterations, mark.localNormalize ?? 0);
  return { width, height, data };
}

const cache = new Map<MarkId, Promise<HeightMap>>();

/** The height map for a mark — computed once per page load, then shared. */
export function heightMap(id: MarkId): Promise<HeightMap> {
  let job = cache.get(id);
  if (!job) {
    job = build(id);
    job.catch(() => cache.delete(id)); // allow a retry after a failure
    cache.set(id, job);
  }
  return job;
}

/** Warm the cache in the background (e.g. emblems the switchboard will need). */
export function preloadMarks(ids: MarkId[]): void {
  ids.forEach((id) => heightMap(id).catch(() => undefined));
}
