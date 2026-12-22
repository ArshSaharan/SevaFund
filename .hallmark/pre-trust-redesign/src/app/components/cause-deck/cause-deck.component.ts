import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Input,
  NgZone,
  OnDestroy,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NgFor } from '@angular/common';
import { RouterLink } from '@angular/router';
import { isBrowser, prefersReducedMotion } from '../../animation/gsap';

export interface DeckItem {
  title: string;
  blurb: string;
  /** 24 × 24 stroked path data */
  icon: string;
  link: string;
  query?: Record<string, string>;
}

/**
 * A fanned deck of cause cards beside a list. Point at, focus or step to an
 * entry and its card swings to the front of the fan while its icon draws
 * itself. The deck fans out from a stack when it first scrolls into view and
 * steps through the causes on its own until the visitor takes over.
 *
 *   <app-cause-deck [items]="causes"></app-cause-deck>
 */
@Component({
  selector: 'app-cause-deck',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgFor, RouterLink],
  template: `
    <div class="explorer" #root>
      <div class="deck-side">
        <div class="deck" aria-hidden="true">
          <div
            *ngFor="let item of items; let i = index"
            class="card"
            [class.is-front]="i === active()"
            [style.--p]="pos(i)"
            [style.--n]="items.length"
            [style.z-index]="items.length - pos(i)"
          >
            <span class="card-head">
              <span class="card-num">{{ pad(i + 1) }}</span>
              <svg class="card-mini" viewBox="0 0 24 24" width="18" height="18"><path [attr.d]="item.icon" /></svg>
            </span>
            <svg class="card-icon" viewBox="0 0 24 24"><path [attr.d]="item.icon" pathLength="1" /></svg>
            <span class="card-foot">
              <span class="card-coin">₹</span>
            </span>
          </div>
        </div>

        <div class="caption">
          <div class="caption-top">
            <p class="count">{{ pad(active() + 1) }} / {{ pad(items.length) }}</p>
            <div class="steppers">
              <button type="button" class="stepper" (click)="step(-1)" aria-label="Previous cause">
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
              </button>
              <button type="button" class="stepper" (click)="step(1)" aria-label="Next cause">
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              </button>
            </div>
          </div>
          <a class="caption-title" [routerLink]="current().link" [queryParams]="current().query">{{ current().title }}</a>
          <p class="caption-blurb" aria-live="polite">{{ current().blurb }}</p>
        </div>
      </div>

      <ul class="list">
        <li *ngFor="let item of items; let i = index" [style.--i]="i">
          <a
            [routerLink]="item.link"
            [queryParams]="item.query"
            [class.is-current]="i === active()"
            (pointerenter)="choose(i, $event)"
            (focus)="choose(i)"
          >
            <span class="list-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20"><path [attr.d]="item.icon" /></svg>
            </span>
            <span class="list-title">{{ item.title }}</span>
            <svg class="list-arrow" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9" /></svg>
          </a>
        </li>
      </ul>
    </div>
  `,
  styles: [`
    :host { display: block; }

    .explorer {
      display: grid;
      grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.05fr);
      gap: clamp(40px, 6vw, 96px);
      align-items: center;
    }

    /* ── The fan ── */
    .deck-side { display: grid; gap: 28px; }

    .deck {
      position: relative;
      height: clamp(340px, 36vw, 440px);
    }

    .card {
      --w: clamp(190px, 19vw, 240px);
      position: absolute;
      left: 34%;
      bottom: 6%;
      display: grid;
      grid-template-rows: auto 1fr auto;
      width: var(--w);
      aspect-ratio: 5 / 7;
      padding: 16px 18px;
      border: 1px solid oklch(100% 0 0 / 0.5);
      border-radius: 18px;
      background: color-mix(in oklab, var(--primary) calc(62% - var(--p) * 8%), var(--paper));
      color: oklch(28% 0.12 280);
      box-shadow: 0 18px 36px -22px oklch(25% 0.1 280 / 0.55), inset 0 1px 0 oklch(100% 0 0 / 0.35);
      transform-origin: 18% 96%;
      transform: rotate(calc(12deg - var(--p) * 13deg));
      transition: transform 0.75s cubic-bezier(0.2, 0.9, 0.25, 1), background-color 0.5s ease, box-shadow 0.5s ease;
    }

    .card.is-front {
      background:
        radial-gradient(ellipse 90% 70% at 20% 0%, oklch(100% 0 0 / 0.45), transparent 60%),
        var(--accent);
      color: oklch(24% 0.09 280);
      box-shadow: 0 28px 48px -24px oklch(40% 0.12 60 / 0.6), inset 0 1px 0 oklch(100% 0 0 / 0.5);
    }

    /* Before the deck is seen, the cards wait in a neat stack */
    :host(.is-armed) .explorer:not(.is-fanned) .card { transform: rotate(0deg) translateY(12px); }
    .is-fanned .card { transition-delay: calc((var(--n) - var(--p)) * 45ms); }
    .is-fanned.is-settled .card { transition-delay: 0s; }

    .card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-bottom: 8px;
      border-bottom: 1.5px solid currentColor;
    }

    .card-num { font-size: 15px; font-weight: 750; font-variant-numeric: tabular-nums; }

    .card-mini,
    .card-icon,
    .list-icon svg,
    .list-arrow,
    .stepper svg {
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .card-mini { stroke-width: 1.8; }

    .card-icon {
      align-self: center;
      justify-self: center;
      width: 58%;
      height: auto;
      stroke-width: 2;
      opacity: 0;
      transition: opacity 0.3s ease;
    }

    .card-icon path { stroke-dasharray: 1; }

    .is-front .card-icon { opacity: 1; }
    .is-front .card-icon path { animation: icon-draw 1.1s cubic-bezier(0.65, 0, 0.35, 1) both 0.15s; }

    @keyframes icon-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }

    .card-foot {
      display: grid;
      place-items: center;
      padding-top: 10px;
      border-top: 1.5px solid color-mix(in oklab, currentColor 35%, transparent);
    }

    .card-coin {
      display: grid;
      place-items: center;
      width: 26px;
      height: 26px;
      border-radius: 50%;
      background: oklch(30% 0.12 280);
      color: oklch(86% 0.14 80);
      font-size: 13px;
      font-weight: 800;
      opacity: 0;
      scale: 0.4;
      transition: opacity 0.4s ease, scale 0.6s cubic-bezier(0.34, 1.56, 0.64, 1);
    }

    .is-front .card-coin { opacity: 1; scale: 1; transition-delay: 0.35s; }

    /* ── Caption under the fan ── */
    .caption {
      display: grid;
      gap: 8px;
      padding-bottom: 22px;
      border-bottom: 1px solid var(--line);
    }

    .caption-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }

    .count {
      font-size: 14px;
      font-weight: 650;
      font-variant-numeric: tabular-nums;
      color: var(--ink-3);
    }

    .steppers { display: flex; gap: 10px; }

    .stepper {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border: 1px solid var(--line);
      border-radius: 50%;
      background: var(--surface);
      color: var(--ink);
      cursor: pointer;
      transition: background-color 0.2s ease, border-color 0.2s ease, transform 0.2s ease;
    }

    .stepper svg { stroke-width: 2; }
    .stepper:hover { border-color: var(--ink); }
    .stepper:active { transform: scale(0.94); }

    .caption-title {
      justify-self: start;
      font-size: clamp(1.5rem, 2.4vw, 2rem);
      font-weight: 750;
      letter-spacing: -0.025em;
      color: var(--ink);
      text-decoration: underline;
      text-decoration-color: transparent;
      text-underline-offset: 6px;
      transition: text-decoration-color 0.2s ease;
    }

    .caption-title:hover { text-decoration-color: var(--accent); }
    .caption-blurb { color: var(--ink-2); font-size: 16px; min-height: 3.2em; }

    /* ── The list ── */
    .list {
      list-style: none;
      border-top: 1px solid var(--line);
    }

    .list li { border-bottom: 1px solid var(--line); }

    .list a {
      display: grid;
      grid-template-columns: 44px minmax(0, 1fr) auto;
      align-items: center;
      gap: 18px;
      min-height: 76px;
      padding: 12px 14px;
      color: var(--ink);
      transition: background-color 0.25s ease;
    }

    .list a:hover,
    .list a.is-current { background: color-mix(in oklab, var(--primary) 6%, transparent); }

    .list-icon {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: var(--paper-2);
      color: var(--primary);
      transition: background-color 0.35s ease, color 0.35s ease, transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1);
    }

    .list-icon svg { stroke-width: 1.8; }

    .is-current .list-icon {
      background: var(--accent);
      color: var(--on-accent);
      transform: rotate(-8deg) scale(1.06);
    }

    .list-title {
      font-size: clamp(1.125rem, 1.7vw, 1.5rem);
      font-weight: 650;
      letter-spacing: -0.02em;
      transition: transform 0.4s var(--ease-out);
    }

    .is-current .list-title { transform: translateX(4px); }

    .list-arrow {
      stroke-width: 1.8;
      color: var(--ink-3);
      transition: transform 0.35s var(--ease-out), color 0.2s ease;
    }

    .list a:hover .list-arrow,
    .is-current .list-arrow { color: var(--ink); transform: translate(2px, -2px); }

    .list a:focus-visible { outline: 2px solid var(--primary); outline-offset: -2px; }

    /* Entrance for the list rows, armed only when script runs */
    :host(.is-armed) .explorer:not(.is-fanned) .list li { opacity: 0; translate: 24px 0; }
    .is-fanned .list li { transition: opacity 0.6s ease calc(var(--i) * 70ms), translate 0.8s var(--ease-out) calc(var(--i) * 70ms); }

    @media (max-width: 900px) {
      .explorer { grid-template-columns: minmax(0, 1fr); }
      .deck { height: 320px; }
      .card { left: 30%; }
    }

    @media (max-width: 600px) {
      .deck { height: 290px; }
      .card { --w: 150px; left: 38%; padding: 12px 14px; }
      .card-num { font-size: 13px; }
    }

    @media (prefers-reduced-motion: reduce) {
      .card, .card-icon, .card-coin, .list-icon, .list-title, .list-arrow, .list li { transition: none !important; }
      .is-front .card-icon path { animation: none; }
    }
  `],
})
export class CauseDeckComponent implements AfterViewInit, OnDestroy {
  @Input({ required: true }) items: DeckItem[] = [];
  /** Seconds between automatic steps until the visitor engages. 0 disables. */
  @Input() autoplay = 3.8;

  @ViewChild('root', { static: true }) private rootRef!: ElementRef<HTMLElement>;

  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private zone = inject(NgZone);

  readonly active = signal(0);
  readonly current = computed(() => this.items[this.active()] ?? this.items[0]);

  private engaged = false;
  private visible = false;
  private timer = 0;
  private cleanup?: () => void;

  /** 0 for the front card, then 1, 2… going back through the fan. */
  pos(i: number): number {
    const n = this.items.length;
    return (i - this.active() + n) % n;
  }

  pad(n: number): string {
    return n.toString().padStart(2, '0');
  }

  choose(i: number, event?: PointerEvent): void {
    if (event && event.pointerType !== 'mouse') return;
    this.engaged = true;
    clearTimeout(this.timer);
    this.active.set(i);
  }

  step(delta: number): void {
    this.engaged = true;
    clearTimeout(this.timer);
    const n = this.items.length;
    this.active.set((this.active() + delta + n) % n);
  }

  ngAfterViewInit(): void {
    if (!isBrowser) return;
    const root = this.rootRef.nativeElement;
    const reduced = prefersReducedMotion();
    if (!reduced) this.host.nativeElement.classList.add('is-armed');
    else root.classList.add('is-fanned', 'is-settled');

    this.zone.runOutsideAngular(() => {
      const io = new IntersectionObserver(([e]) => {
        this.visible = e.isIntersecting;
        if (e.isIntersecting && !root.classList.contains('is-fanned')) {
          root.classList.add('is-fanned');
          window.setTimeout(() => root.classList.add('is-settled'), 1200);
        }
        this.schedule();
      }, { threshold: 0.3 });
      io.observe(root);
      this.cleanup = () => io.disconnect();
    });
  }

  private schedule(): void {
    clearTimeout(this.timer);
    if (!this.autoplay || this.engaged || !this.visible || prefersReducedMotion() || this.items.length < 2) return;
    this.timer = window.setTimeout(() => {
      this.zone.run(() => this.active.set((this.active() + 1) % this.items.length));
      this.schedule();
    }, this.autoplay * 1000);
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
    this.cleanup?.();
  }
}
