import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

/**
 * The one place GSAP is set up. Import gsap, ScrollTrigger and SplitText from here.
 *
 * House rules for motion on SevaFund:
 * - Motion plays once, or follows the visitor (scroll, pointer, a change of value). Nothing loops.
 * - Entrances use onEnter() below, not ScrollTrigger: fundraisers load late and move the page about,
 *   and an IntersectionObserver never goes stale. ScrollTrigger is only for scenes tied to scroll.
 * - Every effect starts from the finished page. With reduced motion, or no JavaScript, nothing is hidden.
 */
gsap.registerPlugin(ScrollTrigger, SplitText);
gsap.defaults({ ease: 'expo.out', duration: 1 });
// Phone browsers resize the window as the address bar hides; that must not rebuild every scene.
ScrollTrigger.config({ ignoreMobileResize: true });

export { gsap, ScrollTrigger, SplitText };

export function reducedMotion(): boolean {
  return typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Runs `play` once, when `el` first comes into view. Returns a function that cancels it. */
export function onEnter(el: Element, play: () => void, inset = 0.1): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    play();
    return () => {};
  }
  const io = new IntersectionObserver(
    ([entry]) => {
      // Something already scrolled past must not stay hidden, so count that as seen too.
      if (!entry.isIntersecting && entry.boundingClientRect.bottom > 0) return;
      io.disconnect();
      play();
    },
    { rootMargin: `0px 0px -${inset * 100}% 0px` },
  );
  io.observe(el);
  return () => io.disconnect();
}

export function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}
