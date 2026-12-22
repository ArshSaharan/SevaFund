import { AfterViewInit, Directive, ElementRef, Input, NgZone, OnChanges, OnDestroy, inject } from '@angular/core';
import { gsap, onEnter, reducedMotion } from './motion';

/** The filled part of a bar: grows to its percentage when it comes into view, then follows the value. */
@Directive({ selector: '[appFill]', standalone: true, host: { '[style.width.%]': 'percent' } })
export class FillDirective implements AfterViewInit, OnChanges, OnDestroy {
  @Input({ alias: 'appFill', required: true }) percent = 0;
  @Input() fillDelay = 0;

  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private zone = inject(NgZone);
  private last = 0;
  private seen = false;
  private cancel?: () => void;

  ngAfterViewInit(): void {
    if (reducedMotion()) return;
    this.zone.runOutsideAngular(() => {
      gsap.set(this.host, { scaleX: 0, transformOrigin: '0 50%' });
      this.cancel = onEnter(this.host.parentElement ?? this.host, () => {
        this.seen = true;
        this.last = this.percent;
        gsap.to(this.host, { scaleX: 1, duration: 1.6, delay: this.fillDelay, ease: 'power3.out' });
      }, 0.05);
    });
  }

  ngOnChanges(): void {
    if (!this.seen || !this.percent || this.last === this.percent) return;
    // The width jumps to the new value; start the scale at the old one so the bar glides between them.
    const from = this.last / this.percent;
    this.last = this.percent;
    this.zone.runOutsideAngular(() => gsap.fromTo(this.host, { scaleX: from }, { scaleX: 1, duration: 1, overwrite: true }));
  }

  ngOnDestroy(): void {
    this.cancel?.();
    gsap.killTweensOf(this.host);
  }
}
