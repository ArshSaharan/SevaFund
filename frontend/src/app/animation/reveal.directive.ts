import { AfterViewInit, Directive, ElementRef, Input, NgZone, OnDestroy, inject } from '@angular/core';
import { gsap, onEnter, reducedMotion } from './motion';

export type RevealVariant = '' | 'up' | 'fade' | 'left' | 'right' | 'wipe';

const FROM: Record<Exclude<RevealVariant, ''>, gsap.TweenVars> = {
  up: { opacity: 0, y: 36 },
  fade: { opacity: 0 },
  left: { opacity: 0, x: -40 },
  right: { opacity: 0, x: 40 },
  wipe: { clipPath: 'inset(0% 0% 100% 0%)', y: 24 },
};

/**
 * An entrance that plays once, when the element comes into view.
 *
 *   <div appReveal>                             fade and rise
 *   <ol appReveal [revealEach]="0.08">          the children, one after another
 *   <dl appReveal="wipe">                       unrolls from the top, like a printed slip
 */
@Directive({ selector: '[appReveal]', standalone: true, host: { 'data-motion': '' } })
export class RevealDirective implements AfterViewInit, OnDestroy {
  @Input('appReveal') variant: RevealVariant = '';
  @Input() revealDelay = 0;
  /** Seconds between children. When set, the children move and the host stays put. */
  @Input() revealEach: number | null = null;

  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private zone = inject(NgZone);
  private tween?: gsap.core.Tween;
  private cancel?: () => void;

  ngAfterViewInit(): void {
    if (reducedMotion()) return;
    const targets = this.revealEach === null ? [this.host] : Array.from(this.host.children);
    if (!targets.length) return;

    this.zone.runOutsideAngular(() => {
      this.tween = gsap.from(targets, {
        ...FROM[this.variant || 'up'],
        delay: this.revealDelay,
        stagger: this.revealEach ?? 0,
        paused: true,
        clearProps: 'transform,opacity,clipPath',
      });
      this.cancel = onEnter(this.host, () => this.tween?.play());
    });
  }

  ngOnDestroy(): void {
    this.cancel?.();
    this.tween?.kill();
  }
}
