import { AfterViewInit, Directive, ElementRef, NgZone, OnDestroy, inject } from '@angular/core';
import { gsap, isBrowser, prefersReducedMotion } from './gsap';

/**
 * Draws a line through a list as it scrolls past.
 *
 *   <ol class="steps" appDraw>…</ol>
 *
 * Sets `--draw` (0 → 1) on the host, scrubbed with scroll, and adds `is-on` to
 * each child once the line reaches its middle. Style the line with
 * `transform: scaleY(var(--draw, 1))` so it is complete without JavaScript.
 */
@Directive({ selector: '[appDraw]', standalone: true })
export class DrawDirective implements AfterViewInit, OnDestroy {
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private zone = inject(NgZone);
  private ctx?: gsap.Context;

  ngAfterViewInit(): void {
    if (!isBrowser) return;
    const el = this.host.nativeElement;
    const items = Array.from(el.children) as HTMLElement[];

    if (prefersReducedMotion()) {
      el.style.setProperty('--draw', '1');
      items.forEach((item) => item.classList.add('is-on'));
      return;
    }

    this.zone.runOutsideAngular(() => {
      this.ctx = gsap.context(() => {
        const state = { p: 0 };
        el.style.setProperty('--draw', '0');
        gsap.to(state, {
          p: 1,
          ease: 'none',
          onUpdate: () => {
            el.style.setProperty('--draw', state.p.toFixed(4));
            const h = el.offsetHeight || 1;
            for (const item of items) {
              const mid = (item.offsetTop + item.offsetHeight / 2) / h;
              item.classList.toggle('is-on', state.p >= mid - 0.04);
            }
          },
          scrollTrigger: { trigger: el, start: 'clamp(top 80%)', end: 'clamp(bottom 55%)', scrub: 0.7 },
        });
      }, el);
    });
  }

  ngOnDestroy(): void {
    this.ctx?.revert();
  }
}
