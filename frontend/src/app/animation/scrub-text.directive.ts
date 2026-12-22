import { AfterViewInit, Directive, ElementRef, NgZone, OnDestroy, inject } from '@angular/core';
import { SplitText, gsap, reducedMotion } from './motion';

/** Unlit words stay readable: at least 3:1 against every background it is used on, as large text needs. */
const UNLIT = 0.5;

/**
 * Text that lights up word by word as it is scrolled through, and dims again on the way back. For plain text only.
 *
 * Screen readers get an unsplit copy: a paragraph can't have an aria-label, which is how SplitText names split headings,
 * and the separate words would be read one at a time.
 */
@Directive({ selector: '[appScrubText]', standalone: true, host: { 'data-motion': '' } })
export class ScrubTextDirective implements AfterViewInit, OnDestroy {
  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private zone = inject(NgZone);
  private split?: SplitText;
  private copy?: HTMLElement;

  ngAfterViewInit(): void {
    if (reducedMotion()) return;
    this.copy = document.createElement('p');
    this.copy.className = 'sr-only';
    this.copy.textContent = this.host.textContent!.replace(/\s+/g, ' ').trim();
    this.host.after(this.copy);
    this.host.setAttribute('aria-hidden', 'true');
    this.zone.runOutsideAngular(() => {
      this.split = SplitText.create(this.host, {
        type: 'words',
        aria: 'none',
        autoSplit: true,
        onSplit: (self) =>
          gsap.fromTo(
            self.words,
            { opacity: UNLIT },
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
    this.copy?.remove();
  }
}
