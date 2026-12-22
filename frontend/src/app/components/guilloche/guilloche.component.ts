import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, Input, NgZone, OnDestroy, ViewChild, inject } from '@angular/core';
import { gsap, onEnter, reducedMotion } from '../../animation';

/**
 * Guilloche: the woven fine lines engraved on banknotes, cheques and share certificates to make them
 * hard to forge. Drawn once from left to right when it appears; after that the weave shifts only as
 * the page scrolls. Each page passes its own `weave`, so each has its own pattern.
 */
@Component({
  selector: 'app-guilloche',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #canvas aria-hidden="true"></canvas>`,
  styles: [`
    :host { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
    canvas { display: block; width: 100%; height: 100%; }
  `],
})
export class GuillocheComponent implements AfterViewInit, OnDestroy {
  @ViewChild('canvas', { static: true }) private canvasRef!: ElementRef<HTMLCanvasElement>;
  @Input() weave = 3;
  /** Where the band sits: 0 is the top edge, 1 the bottom. */
  @Input() at = 0.6;
  /** Height of the band as a share of the box. */
  @Input() spread = 0.3;

  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private zone = inject(NgZone);
  private pen = { drawn: 1 };
  private width = 0;
  private height = 0;
  private queued = 0;
  private visible = false;
  private cleanups: (() => void)[] = [];

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      const still = reducedMotion();
      if (!still) this.pen.drawn = 0;

      const ro = new ResizeObserver(() => this.resize());
      ro.observe(this.host);
      this.cleanups.push(() => ro.disconnect());
      if (still) return;

      const io = new IntersectionObserver(([e]) => {
        this.visible = e.isIntersecting;
        if (this.visible) this.queue();
      });
      io.observe(this.host);
      const onScroll = () => this.visible && this.queue();
      window.addEventListener('scroll', onScroll, { passive: true });
      this.cleanups.push(
        () => io.disconnect(),
        () => window.removeEventListener('scroll', onScroll),
        onEnter(this.host, () => gsap.to(this.pen, { drawn: 1, duration: 2.6, ease: 'power2.inOut', onUpdate: () => this.draw() }), 0),
        () => gsap.killTweensOf(this.pen),
        () => cancelAnimationFrame(this.queued),
      );
    });
  }

  private resize(): void {
    const canvas = this.canvasRef.nativeElement;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = this.host.clientWidth;
    this.height = this.host.clientHeight;
    canvas.width = this.width * dpr;
    canvas.height = this.height * dpr;
    canvas.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.draw();
  }

  private queue(): void {
    cancelAnimationFrame(this.queued);
    this.queued = requestAnimationFrame(() => this.draw());
  }

  private draw(): void {
    const ctx = this.canvasRef.nativeElement.getContext('2d');
    if (!ctx || !this.width) return;
    const { width: w, height: h } = this;
    const shift = reducedMotion() ? 0 : this.host.getBoundingClientRect().top / Math.max(1, window.innerHeight);
    const end = w * this.pen.drawn;
    const strands = 15;
    const size = (h * this.spread) / 2;

    ctx.clearRect(0, 0, w, h);
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = getComputedStyle(this.host).color;

    // Two ribbons of strands running against each other; where they cross, the weave appears.
    for (const way of [1, -1]) {
      for (let s = 0; s < strands; s++) {
        const lag = (s / strands) * Math.PI * 0.9;
        ctx.beginPath();
        for (let x = 0; x <= end + 7; x += 7) {
          const u = x / w;
          const swell = 0.35 + 0.65 * Math.pow(Math.sin(Math.PI * (u * 0.9 + 0.05)), 2);
          const y =
            h * this.at +
            size * swell * way * Math.sin(u * Math.PI * this.weave + lag + shift * 1.6) +
            size * 0.32 * Math.sin(u * Math.PI * this.weave * 2.5 - lag * way + shift * 2.4);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
  }

  ngOnDestroy(): void {
    this.cleanups.forEach((undo) => undo());
  }
}
