import { AfterViewInit, Directive, ElementRef, NgZone, OnDestroy, inject } from '@angular/core';
import { ScrollTrigger, gsap, reducedMotion } from './motion';

/**
 * A numbered list read as a journey: a line runs down the side as the page scrolls (--track, 0 to 1),
 * and each step gets .lit when the line reaches it. Styled by .track in styles.css.
 */
@Directive({ selector: 'ol[appStepTrack]', standalone: true, host: { class: 'track' } })
export class StepTrackDirective implements AfterViewInit, OnDestroy {
  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private zone = inject(NgZone);
  private trigger?: ScrollTrigger;

  ngAfterViewInit(): void {
    if (reducedMotion()) return;
    const items = Array.from(this.host.children) as HTMLElement[];
    this.host.classList.add('live');

    this.zone.runOutsideAngular(() => {
      const set = gsap.quickTo(this.host, '--track', { duration: 0.4, ease: 'power2.out' });
      const update = (self: ScrollTrigger) => {
        set(self.progress);
        const reached = self.progress * this.host.offsetHeight;
        items.forEach((li) => li.classList.toggle('lit', li.offsetTop <= reached + 1 && self.progress > 0));
      };
      this.trigger = ScrollTrigger.create({ trigger: this.host, start: 'top 72%', end: 'bottom 60%', onUpdate: update, onRefresh: update });
    });
  }

  ngOnDestroy(): void {
    this.trigger?.kill();
    gsap.killTweensOf(this.host);
  }
}
