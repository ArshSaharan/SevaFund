import { AfterViewInit, Directive, ElementRef, NgZone, OnDestroy, inject } from '@angular/core';
import { SplitText, gsap, reducedMotion } from './motion';

/** Text that lights up word by word as it is scrolled through, and dims again on the way back. */
@Directive({ selector: '[appScrubText]', standalone: true, host: { 'data-motion': '' } })
export class ScrubTextDirective implements AfterViewInit, OnDestroy {
  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private zone = inject(NgZone);
  private split?: SplitText;

  ngAfterViewInit(): void {
    if (reducedMotion()) return;
    this.zone.runOutsideAngular(() => {
      this.split = SplitText.create(this.host, {
        type: 'words',
        autoSplit: true,
        onSplit: (self) =>
          gsap.fromTo(
            self.words,
            { opacity: 0.2 },
            {
              opacity: 1,
              ease: 'none',
              stagger: 0.1,
              scrollTrigger: { trigger: this.host, start: 'top 80%', end: 'bottom 45%', scrub: 0.5 },
            },
          ),
      });
    });
  }

  ngOnDestroy(): void {
    this.split?.revert();
  }
}
