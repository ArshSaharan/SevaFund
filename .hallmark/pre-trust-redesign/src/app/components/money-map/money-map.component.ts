import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, Input, NgZone, OnChanges, OnDestroy, inject } from '@angular/core';
import { DecimalPipe, NgFor, NgIf } from '@angular/common';
import { gsap, isBrowser, prefersReducedMotion, revealStart } from '../../animation/gsap';

interface Slice {
  label: string;
  amount: number;
  share: number;
}

/**
 * "Where the money goes": reads the fund breakdown an organiser wrote in their
 * story (lines such as "- ₹7,50,000: Chemotherapy medications") and draws it as
 * one bar that fills slice by slice, with a legend. Shows nothing when the
 * story has no breakdown, so nothing is ever invented.
 *
 *   <app-money-map [story]="campaign.story"></app-money-map>
 */
@Component({
  selector: 'app-money-map',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgFor, NgIf, DecimalPipe],
  template: `
    <section class="map" *ngIf="slices.length > 1" aria-labelledby="money-map-title">
      <div class="map-head">
        <h2 id="money-map-title" class="map-title">Where the money goes</h2>
        <p class="map-total">₹{{ inr(total) }} <span>from the organiser’s breakdown</span></p>
      </div>

      <div class="bar" aria-hidden="true">
        <span
          *ngFor="let s of slices; let i = index"
          class="seg"
          [attr.data-i]="i % 5"
          [style.flex-grow]="s.share"
        ></span>
      </div>

      <ul class="legend">
        <li *ngFor="let s of slices; let i = index">
          <span class="swatch" [attr.data-i]="i % 5" aria-hidden="true"></span>
          <span class="leg-label">{{ s.label }}</span>
          <span class="leg-amount">₹{{ inr(s.amount) }}</span>
          <span class="leg-share">{{ s.share | number: '1.0-0' }}%</span>
        </li>
      </ul>
    </section>
  `,
  styles: [`
    :host { display: block; }

    .map {
      padding: clamp(22px, 3vw, 32px);
      border: 1px solid var(--line);
      border-radius: var(--radius-xl);
      background: var(--surface);
    }

    .map-head {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px 16px;
      margin-bottom: 18px;
    }

    .map-title { font-size: 20px; font-weight: 750; letter-spacing: -0.02em; }

    .map-total { font-size: 18px; font-weight: 800; font-variant-numeric: tabular-nums; color: var(--ink); }
    .map-total span { font-size: 13.5px; font-weight: 500; color: var(--ink-3); }

    .bar {
      display: flex;
      gap: 4px;
      height: 18px;
      margin-bottom: 20px;
    }

    .seg {
      flex-basis: 0;
      min-width: 8px;
      border-radius: 6px;
      background: var(--primary);
      transform-origin: left;
    }


    .legend { display: grid; gap: 4px; list-style: none; }

    .legend li {
      display: grid;
      grid-template-columns: 14px minmax(0, 1fr) auto 48px;
      align-items: center;
      gap: 12px;
      padding: 10px 0;
      border-bottom: 1px solid var(--line-2);
      font-size: 15px;
    }

    .legend li:last-child { border-bottom: 0; }

    .swatch { width: 14px; height: 14px; border-radius: 4px; background: var(--primary); }

    .seg[data-i='1'], .swatch[data-i='1'] { background: var(--accent); }
    .seg[data-i='2'], .swatch[data-i='2'] { background: var(--leaf); }
    .seg[data-i='3'], .swatch[data-i='3'] { background: oklch(65% 0.15 25); }
    .seg[data-i='4'], .swatch[data-i='4'] { background: var(--slate-400); }
    .leg-label { color: var(--ink-2); }
    .leg-amount { font-weight: 750; font-variant-numeric: tabular-nums; color: var(--ink); }
    .leg-share { text-align: right; font-size: 13.5px; font-weight: 650; color: var(--ink-3); }

    @media (max-width: 520px) {
      .legend li { grid-template-columns: 14px minmax(0, 1fr) auto; }
      .leg-share { display: none; }
    }
  `],
})
export class MoneyMapComponent implements OnChanges, AfterViewInit, OnDestroy {
  @Input() story = '';

  slices: Slice[] = [];
  total = 0;

  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private zone = inject(NgZone);
  private ctx?: gsap.Context;

  ngOnChanges(): void {
    const lines = (this.story || '').split(/\r?\n/);
    const found: { label: string; amount: number }[] = [];
    for (const line of lines) {
      const m = line.match(/^\s*[-•*]\s*₹\s?([\d,]+(?:\.\d+)?)\s*[:\-–—]\s*(.+?)\s*$/);
      if (!m) continue;
      const amount = Number(m[1].replace(/,/g, ''));
      if (amount > 0) found.push({ label: m[2], amount });
    }
    this.total = found.reduce((s, f) => s + f.amount, 0);
    this.slices = found.map((f) => ({ ...f, share: (f.amount / (this.total || 1)) * 100 }));
  }

  ngAfterViewInit(): void {
    if (!isBrowser || prefersReducedMotion() || this.slices.length < 2) return;
    const root = this.host.nativeElement;
    this.zone.runOutsideAngular(() => {
      this.ctx = gsap.context(() => {
        gsap
          .timeline({ scrollTrigger: { trigger: root, start: revealStart(0.85), once: true } })
          .from('.seg', { scaleX: 0, duration: 0.8, stagger: 0.25, ease: 'power3.out', clearProps: 'transform' })
          .from('.legend li', { autoAlpha: 0, x: -12, duration: 0.5, stagger: 0.12, ease: 'power2.out', clearProps: 'transform,opacity,visibility' }, 0.2);
      }, root);
    });
  }

  inr(n: number): string {
    return Math.round(n).toLocaleString('en-IN');
  }

  ngOnDestroy(): void {
    this.ctx?.revert();
  }
}
