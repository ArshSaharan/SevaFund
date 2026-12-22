import { AfterViewInit, Directive, ElementRef, Input, NgZone, OnDestroy, inject } from '@angular/core';
import { isBrowser, prefersReducedMotion } from './gsap';

interface Dot {
  x: number;
  y: number;
  dx: number;
  dy: number;
  vx: number;
  vy: number;
  glow: number;
}

interface Ripple {
  x: number;
  y: number;
  t0: number;
}

/** Resolve any CSS colour (oklch, color-mix…) to rgb components via a 1×1 canvas. */
function toRgb(color: string, probe: CanvasRenderingContext2D): [number, number, number] {
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = '#000';
  probe.fillStyle = color;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}

/**
 * Brings a `.proof` dot-grid surface to life: the dots part around the cursor,
 * light up in marigold, spring back, and ripple outward on click. A faint
 * diagonal shimmer sweeps the grid now and then.
 *
 *   <section class="proof" appParticleField>
 *
 * Fine pointers only, and never with reduced motion — the static CSS grid stays
 * in those cases. The canvas sits behind the host's content (the host needs
 * `position: relative; isolation: isolate`, which `.proof` provides).
 */
@Directive({ selector: '[appParticleField]', standalone: true })
export class ParticleFieldDirective implements AfterViewInit, OnDestroy {
  /** Grid pitch in px (matches the CSS dot grid). */
  @Input() particleSpacing = 24;
  /** Radius of the cursor's influence in px. */
  @Input() particleReach = 150;

  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private zone = inject(NgZone);

  private canvas?: HTMLCanvasElement;
  private ctx?: CanvasRenderingContext2D | null;
  private dots: Dot[] = [];
  private ripples: Ripple[] = [];
  private pointer = { x: -9999, y: -9999, active: false };
  private ink: [number, number, number] = [30, 30, 60];
  private accent: [number, number, number] = [240, 180, 60];
  private width = 0;
  private height = 0;
  private dpr = 1;
  private frame = 0;
  private running = false;
  private visible = false;
  private cleanups: Array<() => void> = [];

  ngAfterViewInit(): void {
    if (!isBrowser || prefersReducedMotion()) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    this.zone.runOutsideAngular(() => {
      const host = this.host.nativeElement;
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      Object.assign(canvas.style, {
        position: 'absolute',
        inset: '0',
        width: '100%',
        height: '100%',
        zIndex: '-1',
        pointerEvents: 'none',
      });
      host.prepend(canvas);
      host.classList.add('has-particles');
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');

      this.readColors();
      this.layout();

      const ro = new ResizeObserver(() => this.layout());
      ro.observe(host);

      const io = new IntersectionObserver(([e]) => {
        this.visible = e.isIntersecting;
        this.sync();
      });
      io.observe(host);

      // Re-read colours when the theme flips.
      const mo = new MutationObserver(() => this.readColors());
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

      const move = (e: PointerEvent) => {
        const r = host.getBoundingClientRect();
        this.pointer.x = e.clientX - r.left;
        this.pointer.y = e.clientY - r.top;
        this.pointer.active = true;
      };
      const leave = () => {
        this.pointer.active = false;
      };
      const down = (e: PointerEvent) => {
        const r = host.getBoundingClientRect();
        this.ripples.push({ x: e.clientX - r.left, y: e.clientY - r.top, t0: performance.now() });
      };
      const onVisibility = () => this.sync();
      host.addEventListener('pointermove', move, { passive: true });
      host.addEventListener('pointerleave', leave);
      host.addEventListener('pointerdown', down, { passive: true });
      document.addEventListener('visibilitychange', onVisibility);

      this.cleanups.push(() => {
        ro.disconnect();
        io.disconnect();
        mo.disconnect();
        host.removeEventListener('pointermove', move);
        host.removeEventListener('pointerleave', leave);
        host.removeEventListener('pointerdown', down);
        document.removeEventListener('visibilitychange', onVisibility);
        host.classList.remove('has-particles');
        canvas.remove();
      });
    });
  }

  private readColors(): void {
    const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    if (!probe) return;
    const style = getComputedStyle(this.host.nativeElement);
    this.ink = toRgb(style.getPropertyValue('--ink').trim() || '#222', probe);
    this.accent = toRgb(style.getPropertyValue('--accent').trim() || '#f4b740', probe);
  }

  private layout(): void {
    const host = this.host.nativeElement;
    const canvas = this.canvas;
    if (!canvas) return;
    this.width = host.clientWidth;
    this.height = host.clientHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(this.width * this.dpr);
    canvas.height = Math.round(this.height * this.dpr);

    // Centre the grid horizontally, like the CSS `background-position: center top`.
    const s = this.particleSpacing;
    const offsetX = ((this.width / 2) % s) + 1;
    this.dots = [];
    for (let y = 1; y < this.height; y += s) {
      for (let x = offsetX; x < this.width; x += s) {
        this.dots.push({ x, y, dx: 0, dy: 0, vx: 0, vy: 0, glow: 0 });
      }
    }
  }

  private sync(): void {
    const run = this.visible && !document.hidden;
    if (run && !this.running) {
      this.running = true;
      this.frame = requestAnimationFrame(this.tick);
    } else if (!run && this.running) {
      this.running = false;
      cancelAnimationFrame(this.frame);
    }
  }

  private tick = (now: number): void => {
    if (!this.running) return;
    this.step(now);
    this.frame = requestAnimationFrame(this.tick);
  };

  private step(now: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const { x: px, y: py, active } = this.pointer;
    const reach = this.particleReach;
    const reach2 = reach * reach;

    this.ripples = this.ripples.filter((r) => now - r.t0 < 1400);

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    const inkStyle = `rgb(${this.ink.join(',')})`;
    const accentStyle = `rgb(${this.accent.join(',')})`;
    const t = now * 0.001;

    for (const d of this.dots) {
      let fx = 0;
      let fy = 0;
      let heat = 0;

      if (active) {
        const ox = d.x - px;
        const oy = d.y - py;
        const dist2 = ox * ox + oy * oy;
        if (dist2 < reach2) {
          const dist = Math.sqrt(dist2) || 1;
          const f = 1 - dist / reach;
          fx += (ox / dist) * f * f * 2.6;
          fy += (oy / dist) * f * f * 2.6;
          heat = f;
        }
      }

      for (const r of this.ripples) {
        const radius = (now - r.t0) * 0.75;
        const ox = d.x - r.x;
        const oy = d.y - r.y;
        const dist = Math.sqrt(ox * ox + oy * oy) || 1;
        const band = 1 - Math.abs(dist - radius) / 34;
        if (band > 0) {
          const fade = 1 - (now - r.t0) / 1400;
          fx += (ox / dist) * band * 3.2 * fade;
          fy += (oy / dist) * band * 3.2 * fade;
          heat = Math.max(heat, band * fade);
        }
      }

      // Spring back to rest, with damping.
      d.vx = (d.vx + fx - d.dx * 0.06) * 0.84;
      d.vy = (d.vy + fy - d.dy * 0.06) * 0.84;
      d.dx += d.vx;
      d.dy += d.vy;
      d.glow += (heat - d.glow) * 0.18;

      // A slow diagonal glint that crosses the grid every few seconds.
      const wave = Math.sin(d.x * 0.006 + d.y * 0.004 - t * 0.9);
      const glint = wave > 0.985 ? (wave - 0.985) / 0.015 : 0;

      const x = d.x + d.dx;
      const y = d.y + d.dy;
      const g = Math.min(1, d.glow);

      if (g > 0.04) {
        const size = 1 + g * 1.9;
        ctx.globalAlpha = Math.min(1, 0.22 + g * 0.85);
        ctx.fillStyle = accentStyle;
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalAlpha = 0.17 + glint * 0.28;
        ctx.fillStyle = inkStyle;
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  ngOnDestroy(): void {
    this.running = false;
    cancelAnimationFrame(this.frame);
    this.cleanups.forEach((fn) => fn());
  }
}
