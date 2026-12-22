import { AfterViewInit, Directive, ElementRef, Input, NgZone, OnDestroy, inject } from '@angular/core';
import { SplitText, gsap, onEnter, reducedMotion } from './motion';

/**
 * A headline that rises line by line from behind a mask, once, when it comes into view.
 * SplitText keeps the whole sentence in aria-label, and splits again if the lines re-wrap.
 *
 *   <h2 appSplit>…</h2>
 */
@Directive({ selector: '[appSplit]', standalone: true, host: { 'data-motion': '' } })
export class SplitTextDirective implements AfterViewInit, OnDestroy {
  @Input() splitDelay = 0;

  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private zone = inject(NgZone);
  private split?: SplitText;
  private cancel?: () => void;
  private seen = false;

  ngAfterViewInit(): void {
    if (reducedMotion()) return;
    this.zone.runOutsideAngular(() => {
      this.split = SplitText.create(this.host, {
        type: 'lines',
        mask: 'lines',
        linesClass: 'split-line',
        autoSplit: true,
        onSplit: (self) => {
          // A re-split after the reveal (a resize, a late font) must leave the text where it is.
          if (this.seen) return;
          const tween = gsap.from(self.lines, { yPercent: 110, duration: 1.2, stagger: 0.09, delay: this.splitDelay, paused: true });
          this.cancel?.();
          this.cancel = onEnter(this.host, () => {
            tween.play().then(() => (this.seen = true));
          });
          return tween;
        },
      });
    });
  }

  ngOnDestroy(): void {
    this.cancel?.();
    this.split?.revert();
  }
}
