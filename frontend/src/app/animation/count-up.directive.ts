import { AfterViewInit, Directive, ElementRef, Input, NgZone, OnChanges, OnDestroy, inject } from '@angular/core';
import { rupees } from '../shared/campaign-format';
import { gsap, onEnter, reducedMotion } from './motion';

/**
 * Counts up to a number when it comes into view, and glides to any new value after that
 * (a total that grows after a donation, a fee that follows the amount being typed).
 * It always ends on the exact figure.
 *
 *   <strong [appCount]="c.current_amount"></strong>              ₹8,48,500
 *   <span [appCount]="30" [countAs]="percent"></span>            30%
 */
@Directive({ selector: '[appCount]', standalone: true })
export class CountUpDirective implements AfterViewInit, OnChanges, OnDestroy {
  @Input({ alias: 'appCount', required: true }) value = 0;
  @Input() countAs: (n: number) => string = rupees;

  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private zone = inject(NgZone);
  private shown = { n: 0 };
  private state: 'new' | 'waiting' | 'seen' = 'new';
  private cancel?: () => void;

  ngAfterViewInit(): void {
    if (reducedMotion()) {
      this.state = 'seen';
      this.write(this.value);
      return;
    }
    this.state = 'waiting';
    this.write(0);
    this.zone.runOutsideAngular(() => {
      this.cancel = onEnter(this.host, () => {
        this.state = 'seen';
        this.glide(1.6);
      }, 0.05);
    });
  }

  ngOnChanges(): void {
    if (this.state !== 'seen') return;
    if (reducedMotion()) this.write(this.value);
    else this.zone.runOutsideAngular(() => this.glide(0.6));
  }

  private glide(duration: number): void {
    const to = this.value || 0;
    gsap.to(this.shown, {
      n: to,
      duration,
      ease: 'power3.out',
      overwrite: true,
      onUpdate: () => this.write(Math.round(this.shown.n)),
      onComplete: () => this.write(to),
    });
  }

  private write(n: number): void {
    this.shown.n = n || 0;
    this.host.textContent = this.countAs(n || 0);
  }

  ngOnDestroy(): void {
    this.cancel?.();
    gsap.killTweensOf(this.shown);
  }
}
