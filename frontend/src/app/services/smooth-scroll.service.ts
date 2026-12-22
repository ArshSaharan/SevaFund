import { Injectable, NgZone, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';
import Lenis from 'lenis';
import { ScrollTrigger, gsap, reducedMotion } from '../animation/motion';

/**
 * Page scrolling. Lenis smooths the wheel and runs on GSAP's clock, so scroll-linked scenes and the
 * page move in the same frame. Touch scrolling stays native, and with reduced motion Lenis is not
 * started at all and the browser scrolls as usual.
 */
@Injectable({ providedIn: 'root' })
export class SmoothScrollService {
  private zone = inject(NgZone);
  private lenis?: Lenis;
  private lastPath = '';

  constructor() {
    if (typeof window === 'undefined') return;
    // We always place the page ourselves after a navigation, so the browser must not also try.
    history.scrollRestoration = 'manual';

    this.zone.runOutsideAngular(() => {
      if (!reducedMotion()) this.startLenis();
      this.keepScenesMeasured();
    });

    // Go to the top when the path changes, but not for query-only updates such as filters.
    inject(Router)
      .events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        const [url, fragment] = e.urlAfterRedirects.split('#');
        const path = url.split('?')[0];
        if (path !== this.lastPath) this.toTop();
        this.lastPath = path;
        // Wait for the page to render, then go to the linked section.
        if (fragment) {
          setTimeout(() => {
            const el = document.getElementById(fragment);
            if (el) this.scrollTo(el);
          }, 60);
        }
      });
  }

  private startLenis(): void {
    const lenis = new Lenis({ lerp: 0.11, wheelMultiplier: 1 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
    this.lenis = lenis;
  }

  /** Fundraisers, fonts and opened questions all change the page's height; scenes must be re-measured. */
  private keepScenesMeasured(): void {
    let timer: ReturnType<typeof setTimeout>;
    let height = 0;
    new ResizeObserver(() => {
      const now = document.body.offsetHeight;
      if (now === height) return;
      height = now;
      clearTimeout(timer);
      timer = setTimeout(() => ScrollTrigger.refresh(), 150);
    }).observe(document.body);
  }

  private toTop(): void {
    if (this.lenis) this.lenis.scrollTo(0, { immediate: true, force: true });
    else window.scrollTo(0, 0);
  }

  /** Scroll an element to just under the header (Lenis and the browser both use html's scroll-padding-top). */
  scrollTo(target: HTMLElement): void {
    if (this.lenis) {
      this.lenis.resize();
      this.lenis.scrollTo(target, { duration: 1.1 });
    } else {
      target.scrollIntoView({ block: 'start' });
    }
  }

  /** Hold the page still while a dialog or the mobile menu is open. */
  lock(): void {
    this.lenis?.stop();
    document.documentElement.style.overflow = 'hidden';
  }

  unlock(): void {
    this.lenis?.start();
    document.documentElement.style.overflow = '';
  }
}
