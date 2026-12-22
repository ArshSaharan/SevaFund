import { AfterViewInit, Directive, ElementRef, Input, NgZone, OnDestroy, inject } from '@angular/core';
import { gsap, isBrowser, prefersReducedMotion, revealStart, SplitText } from './gsap';

export type TextRevealVariant = 'wave' | 'pop' | 'words' | 'blur' | 'track' | 'wipe' | 'flip';

/** Sweep the highlighter under any <em>/.hl once the words have landed. */
export function sweepHighlights(tl: gsap.core.Timeline, root: HTMLElement, at: gsap.Position = '-=0.55'): void {
  const marks = root.querySelectorAll('em, .hl');
  if (!marks.length) return;
  tl.fromTo(marks, { '--hl': '0%' }, { '--hl': '100%', duration: 0.95, ease: 'power3.inOut', stagger: 0.12 }, at);
}

/**
 * Headline entrances with character.
 *
 *   <h2 appTextReveal="wave">      letters rise in a wave out of a line mask
 *   <h2 appTextReveal="pop">       words pop in from a blur
 *   <p  appTextReveal="words">     a reading reveal, word by word
 *   <h2 appTextReveal="blur">      lines resolve out of a soft focus
 *   <span appTextReveal="track">   tracking collapses from wide to set
 *   <h2 appTextReveal="wipe">      lines wipe up out of a mask
 *   <h2 appTextReveal="flip">      letters flip up into place in 3D, word by word
 *
 * Plays when scrolled into view (or on load with [revealOnLoad]); emphasis
 * (<em>, .hl) gets a highlighter stroke afterwards. Re-splits on resize and
 * when fonts load. Does nothing under reduced motion.
 */
@Directive({ selector: '[appTextReveal]', standalone: true })
export class TextRevealDirective implements AfterViewInit, OnDestroy {
  @Input('appTextReveal') variant: TextRevealVariant | '' = 'wave';
  @Input() revealOnLoad = false;
  @Input() revealAfter = 0;

  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private zone = inject(NgZone);
  private ctx?: gsap.Context;

  ngAfterViewInit(): void {
    if (!isBrowser || prefersReducedMotion()) return;
    const el = this.host.nativeElement;
    const variant = this.variant || 'wave';

    const timeline = () =>
      gsap.timeline({
        delay: this.revealAfter,
        scrollTrigger: this.revealOnLoad ? undefined : { trigger: el, start: revealStart(), once: true },
      });

    this.zone.runOutsideAngular(() => {
      this.ctx = gsap.context(() => {
        if (variant === 'track') {
          const tl = timeline();
          tl.from(el, { letterSpacing: '0.42em', autoAlpha: 0, filter: 'blur(6px)', duration: 1.5, ease: 'expo.out', clearProps: 'letterSpacing,filter' });
          return;
        }

        SplitText.create(el, {
          type: variant === 'wave' || variant === 'flip' ? 'lines,words,chars' : variant === 'pop' || variant === 'words' ? 'lines,words' : 'lines',
          mask: variant === 'wave' || variant === 'wipe' ? 'lines' : undefined,
          linesClass: 'split-line',
          autoSplit: true,
          onSplit: (self: SplitText) => {
            const tl = timeline();
            switch (variant) {
              case 'wave':
                tl.from(self.chars, {
                  yPercent: 118,
                  rotate: 7,
                  duration: 1.15,
                  ease: 'expo.out',
                  stagger: { each: 0.021, from: 'start' },
                });
                break;
              case 'pop':
                tl.from(self.words, {
                  autoAlpha: 0,
                  scale: 0.55,
                  yPercent: 35,
                  filter: 'blur(10px)',
                  duration: 0.95,
                  ease: 'back.out(1.8)',
                  stagger: 0.07,
                  clearProps: 'filter',
                });
                break;
              case 'words':
                tl.from(self.words, {
                  autoAlpha: 0.06,
                  y: 10,
                  filter: 'blur(4px)',
                  duration: 0.8,
                  ease: 'power2.out',
                  stagger: 0.035,
                  clearProps: 'filter',
                });
                break;
              case 'blur':
                tl.from(self.lines, {
                  autoAlpha: 0,
                  scale: 1.05,
                  filter: 'blur(18px)',
                  duration: 1.3,
                  ease: 'expo.out',
                  stagger: 0.1,
                  clearProps: 'filter',
                });
                break;
              case 'wipe':
                tl.from(self.lines, { yPercent: 105, duration: 1.2, ease: 'expo.out', stagger: 0.1 });
                break;
              case 'flip':
                // Each word gets its own perspective so the letters hinge toward the reader.
                gsap.set(self.words, { perspective: 500 });
                tl.from(self.chars, {
                  rotationX: -95,
                  yPercent: 20,
                  autoAlpha: 0,
                  transformOrigin: '50% 50% -0.4em',
                  duration: 0.9,
                  ease: 'back.out(1.6)',
                  stagger: { each: 0.018, from: 'start' },
                });
                break;
            }
            sweepHighlights(tl, el);
            return tl;
          },
        });
      }, el);
    });
  }

  ngOnDestroy(): void {
    this.ctx?.revert();
  }
}
