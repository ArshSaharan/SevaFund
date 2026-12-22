import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, Input, NgZone, OnDestroy, ViewChild, inject } from '@angular/core';
import { gsap, isBrowser, prefersReducedMotion, revealStart } from '../../animation/gsap';

/**
 * A ring gauge for a trust score: the arc fills to the score and the number
 * counts up the first time it is seen. Green from 80, amber from 50, red below.
 *
 *   <app-trust-ring [score]="94.5"></app-trust-ring>
 */
@Component({
  selector: 'app-trust-ring',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ring" [attr.data-band]="band" role="img" [attr.aria-label]="'Trust score ' + rounded + ' out of 100'">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle class="track" cx="60" cy="60" r="52" pathLength="100"></circle>
        <circle class="arc" #arc cx="60" cy="60" r="52" pathLength="100" [style.stroke-dashoffset]="100 - rounded"></circle>
      </svg>
      <span class="value" aria-hidden="true"><span #num>{{ rounded }}</span><small>/100</small></span>
    </div>
  `,
  styles: [`
    :host { display: inline-block; --size: 104px; }

    .ring {
      position: relative;
      display: grid;
      place-items: center;
      width: var(--size);
      height: var(--size);
    }

    svg { position: absolute; inset: 0; width: 100%; height: 100%; rotate: -90deg; }

    circle { fill: none; stroke-width: 10; stroke-linecap: round; }
    .track { stroke: var(--slate-100); }

    .arc {
      stroke: var(--leaf);
      stroke-dasharray: 100;
      filter: drop-shadow(0 0 4px color-mix(in oklab, var(--leaf) 45%, transparent));
    }

    [data-band='review'] .arc { stroke: var(--warning); }
    [data-band='low'] .arc { stroke: var(--danger); }

    .value {
      display: inline-flex;
      align-items: baseline;
      font-size: calc(var(--size) * 0.3);
      font-weight: 800;
      letter-spacing: -0.04em;
      font-variant-numeric: tabular-nums;
      color: var(--ink);
    }

    small { margin-left: 1px; font-size: 0.36em; font-weight: 700; letter-spacing: 0; color: var(--ink-3); }
  `],
})
export class TrustRingComponent implements AfterViewInit, OnDestroy {
  @Input({ required: true }) score = 0;

  @ViewChild('arc', { static: true }) private arcRef!: ElementRef<SVGCircleElement>;
  @ViewChild('num', { static: true }) private numRef!: ElementRef<HTMLElement>;

  private zone = inject(NgZone);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private ctx?: gsap.Context;

  get rounded(): number {
    return Math.round(Math.max(0, Math.min(100, this.score || 0)));
  }

  get band(): 'live' | 'review' | 'low' {
    return this.rounded >= 80 ? 'live' : this.rounded >= 50 ? 'review' : 'low';
  }

  ngAfterViewInit(): void {
    if (!isBrowser || prefersReducedMotion()) return;
    const arc = this.arcRef.nativeElement;
    const num = this.numRef.nativeElement;
    const end = this.rounded;

    this.zone.runOutsideAngular(() => {
      this.ctx = gsap.context(() => {
        const state = { v: 0 };
        num.textContent = '0';
        gsap.set(arc, { strokeDashoffset: 100 });
        gsap
          .timeline({ scrollTrigger: { trigger: this.host.nativeElement, start: revealStart(0.9), once: true } })
          .to(arc, { strokeDashoffset: 100 - end, duration: 1.6, ease: 'power3.out' }, 0)
          .to(state, { v: end, duration: 1.6, ease: 'power3.out', onUpdate: () => (num.textContent = Math.round(state.v).toString()) }, 0);
      }, this.host.nativeElement);
    });
  }

  ngOnDestroy(): void {
    this.ctx?.revert();
  }
}
