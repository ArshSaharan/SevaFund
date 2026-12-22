import { Directive, OnDestroy, OnInit } from '@angular/core';

const isBrowser = typeof document !== 'undefined';

/** How many dark opening bands are on screen (two can overlap for a moment while the route changes). */
let active = 0;

/**
 * Marks a page's opening band as dark and running up under the sticky header. While one is on the page,
 * <html> carries `has-hero` and the header stays clear (no surface, light type) until the page scrolls.
 *
 * The band itself must slide up under the header and pad its top by the same amount:
 *
 *   <section class="hero field" appUnderHeader>
 *   .hero { margin-top: calc(-1 * var(--navbar-height)); padding-top: calc(var(--navbar-height) + …); }
 */
@Directive({ selector: '[appUnderHeader]', standalone: true })
export class UnderHeaderDirective implements OnInit, OnDestroy {
  ngOnInit(): void {
    if (isBrowser && ++active === 1) document.documentElement.classList.add('has-hero');
  }

  ngOnDestroy(): void {
    if (isBrowser && --active === 0) document.documentElement.classList.remove('has-hero');
  }
}
