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
import { LiquidMetalComponent } from '../../animation/liquid-metal/liquid-metal.component';
import { LiquidTone } from '../../animation/liquid-metal/liquid-metal.component';
import { MarkId } from '../../animation/liquid-metal/marks';
import { preloadMarks } from '../../animation/liquid-metal/height-map';
import { isBrowser, prefersReducedMotion } from '../../animation/gsap';

export interface SwitchboardItem {
  key: string;
  title: string;
  blurb: string;
  /** Liquid-metal emblem shown in the feature panel. */
  mark: MarkId;
  /** Small line icon for the directory (24 × 24 viewBox path data, stroked). */
  icon: string;
  link: string | unknown[];
  queryParams?: Record<string, string>;
}

/**
 * A directory with a feature panel: hover, focus or touch an entry and the
 * panel's liquid-metal emblem melts into that entry's shape while a lit wire
 * runs from the panel to it. Until the visitor engages, it cycles on its own,
 * with a thin timer under the current entry.
 *
 * Motion: the icons and wires draw in when the board first scrolls into view,
 * a pulse runs along the lit wire, the cause's text crossfades, and an icon
 * redraws itself on hover. Reduced motion keeps all of it still.
 *
 *   <app-switchboard label="Choose a cause" [items]="causes"></app-switchboard>
 */
@Component({
  selector: 'app-switchboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgFor, RouterLink, LiquidMetalComponent],
  template: `
    <nav class="board" [attr.aria-label]="label" [style.--sb-auto]="autoplay + 's'" #board>
      <div class="board-card">
        <div class="feature" aria-hidden="true">
          <app-liquid-metal class="art" [mark]="current().mark" [tone]="tone" pointer="host"></app-liquid-metal>
          <div class="previews">
            <div class="preview" *ngFor="let item of items; let i = index" [class.is-current]="i === active()">
              <span class="preview-title">{{ item.title }}</span>
              <p>{{ item.blurb }}</p>
            </div>
          </div>
        </div>

        <div class="directory" #directory>
          <div class="connections" #connections aria-hidden="true">
            <svg [attr.viewBox]="viewBox()" preserveAspectRatio="none">
              <path
                *ngFor="let d of wires(); let i = index"
                [attr.d]="d"
                [style.--i]="i"
                [class.is-current]="i === active()"
                pathLength="1"
              ></path>
              <path class="pulse" [attr.d]="wires()[active()]" pathLength="1"></path>
            </svg>
          </div>
          <ul>
            <li *ngFor="let item of items; let i = index" [style.--i]="i">
              <a
                [routerLink]="item.link"
                [queryParams]="item.queryParams"
                [class.is-current]="i === active()"
                [attr.aria-describedby]="'sb-' + item.key"
                (pointerenter)="choose(i)"
                (focus)="choose(i)"
              >
                <svg class="icon" aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <path [attr.d]="item.icon" pathLength="1"></path>
                </svg>
                <span class="name">{{ item.title }}</span>
              </a>
              <span class="sr-only" [id]="'sb-' + item.key">{{ item.blurb }}</span>
            </li>
          </ul>
        </div>
      </div>
    </nav>
  `,
  styles: [`
    :host { display: block; }

    .board { container-type: inline-size; }

    .board-card {
      display: grid;
      grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.4fr);
      overflow: clip;
      border: 1px solid var(--line);
      border-radius: var(--radius-2xl);
      background: var(--surface);
    }

    /* Feature panel: the emblem on the night ground, the current cause beneath it */
    .feature {
      display: grid;
      grid-template-rows: minmax(9rem, 1fr) auto;
      gap: var(--space-3);
      padding: var(--space-6);
      background: var(--night);
    }

    .art {
      width: calc(100% + var(--space-6));
      margin-inline: calc(-1 * var(--space-3));
      height: 100%;
      min-height: 11rem;
      max-height: 17rem;
      align-self: center;
    }

    .previews { display: grid; }

    .preview {
      grid-area: 1 / 1;
      visibility: hidden;
      opacity: 0;
      translate: 0 10px;
      transition: opacity 0.3s var(--ease-out), translate 0.5s var(--ease-out), visibility 0s linear 0.3s;
    }

    .preview.is-current {
      visibility: visible;
      opacity: 1;
      translate: 0 0;
      transition: opacity 0.5s var(--ease-out) 0.12s, translate 0.7s var(--ease-out) 0.12s, visibility 0s;
    }

    .preview-title {
      display: block;
      font-family: var(--font-display);
      font-size: clamp(1.35rem, 2.6cqi, 1.75rem);
      line-height: 1.1;
      letter-spacing: -0.02em;
      color: var(--on-night);
    }

    .preview p {
      margin-top: var(--space-2);
      font-size: 0.9375rem;
      line-height: 1.5;
      color: var(--on-night-2);
    }

    /* Directory */
    .directory {
      display: grid;
      grid-template-columns: clamp(20px, 5cqi, 44px) minmax(0, 1fr);
      padding: var(--space-2) var(--space-2) var(--space-2) 0;
    }

    .connections { position: relative; }

    .connections svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      overflow: visible;
    }

    .connections path {
      fill: none;
      stroke: var(--line);
      stroke-width: 1;
      stroke-dasharray: 1;
      vector-effect: non-scaling-stroke;
      stroke-linecap: round;
      transition: stroke var(--dur-short) var(--ease-out);
    }

    .connections path.is-current {
      stroke: var(--accent-ink);
      stroke-width: 1.6;
      animation: wire-draw 0.7s var(--ease-out);
    }

    /* A short bright pulse running from the chosen entry back to the panel */
    .connections path.pulse {
      stroke: var(--accent);
      stroke-width: 3;
      stroke-dasharray: 0.14 1;
      animation: wire-pulse 1.8s var(--ease-in-out) infinite;
      opacity: 0;
    }

    .board.is-drawn .connections path.pulse { opacity: 1; transition: opacity 0.4s var(--ease-out) 1s; }

    @keyframes wire-draw { from { stroke-dashoffset: 1; } }
    @keyframes wire-pulse { from { stroke-dashoffset: -1; } to { stroke-dashoffset: 0.14; } }

    ul {
      list-style: none;
      display: grid;
      grid-auto-rows: 1fr;
    }

    li { position: relative; display: grid; }

    li + li::before {
      content: '';
      position: absolute;
      top: 0;
      left: var(--space-4);
      right: var(--space-2);
      height: 1px;
      background: var(--line);
    }

    a {
      position: relative;
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: center;
      gap: var(--space-4);
      min-height: clamp(56px, 8cqi, 72px);
      padding: var(--space-2) var(--space-4);
      border-radius: var(--radius-lg);
      color: var(--ink);
      font-size: clamp(1rem, 1.9cqi, 1.125rem);
      font-weight: 500;
      transition: background-color var(--dur-short) var(--ease-out), color var(--dur-short) var(--ease-out);
    }

    .icon {
      flex-shrink: 0;
      color: var(--ink-3);
      transition: color var(--dur-short) var(--ease-out), transform 0.6s var(--ease-spring);
    }

    .icon path { stroke-dasharray: 1; }

    a:hover,
    a.is-current { background: var(--paper-2); }

    a:hover .icon,
    a.is-current .icon { color: var(--primary); transform: scale(1.14) rotate(-6deg); }

    a:hover .icon path { animation: icon-redraw 0.8s var(--ease-out); }

    @keyframes icon-redraw { from { stroke-dashoffset: 1; } }

    .name { transition: translate 0.5s var(--ease-out); }
    a:hover .name,
    a.is-current .name { translate: 4px 0; }

    /* Autoplay timer: a thin line fills under the current entry until the board moves on */
    .board.is-auto a.is-current::after {
      content: '';
      position: absolute;
      left: var(--space-4);
      right: var(--space-4);
      bottom: 6px;
      height: 2px;
      border-radius: 2px;
      background: var(--accent);
      transform-origin: left;
      animation: sb-timer var(--sb-auto, 4s) linear forwards;
    }

    @keyframes sb-timer { from { transform: scaleX(0); } }

    /* Entrance, armed only when script runs: entries slide in, then icons and wires draw */
    .board.is-armed:not(.is-drawn) li { opacity: 0; translate: 18px 0; }
    .board.is-armed:not(.is-drawn) .icon path,
    .board.is-armed:not(.is-drawn) .connections path { stroke-dashoffset: 1; }

    .board.is-drawn li {
      transition: opacity 0.6s var(--ease-out) calc(var(--i) * 70ms), translate 0.8s var(--ease-out) calc(var(--i) * 70ms);
    }

    .board.is-drawn .icon path { transition: stroke-dashoffset 1.1s var(--ease-out) calc(var(--i) * 90ms + 250ms); }

    .board.is-drawn .connections path {
      transition: stroke-dashoffset 1.1s var(--ease-out) calc(var(--i) * 90ms + 250ms), stroke var(--dur-short) var(--ease-out);
    }

    a:active { background: var(--paper-3); }

    a:focus-visible {
      outline: 2px solid var(--primary);
      outline-offset: 2px;
      z-index: 1;
    }

    /* Narrow: compact feature row, no wires */
    @container (max-width: 680px) {
      .board-card { grid-template-columns: minmax(0, 1fr); }

      .feature {
        grid-template-columns: minmax(84px, 32%) 1fr;
        grid-template-rows: auto;
        grid-template-areas: 'art preview';
        align-items: center;
        gap: var(--space-1) var(--space-4);
        padding: var(--space-4);
      }

      .art {
        grid-area: art;
        width: 100%;
        min-height: 0;
        height: auto;
        aspect-ratio: 1;
        margin: 0;
      }

      .previews { grid-area: preview; }
      .preview p { font-size: 0.875rem; }

      .directory {
        grid-template-columns: minmax(0, 1fr);
        padding: var(--space-2);
      }

      .connections { display: none; }
    }

    @media (prefers-reduced-motion: reduce) {
      a, .icon, .name, .preview, .connections path { transition: none; }
      .connections path.is-current, a:hover .icon path { animation: none; }
      .connections path.pulse, .board.is-auto a.is-current::after { display: none; }
    }
  `],
})
export class SwitchboardComponent implements AfterViewInit, OnDestroy {
  @Input({ required: true }) items: SwitchboardItem[] = [];
  @Input() label = 'Choose one';
  @Input() tone: LiquidTone = 'chrome';
  /** Seconds between automatic advances while the visitor hasn't engaged. 0 disables. */
  @Input() autoplay = 3.6;

  @ViewChild('board', { static: true }) private boardRef!: ElementRef<HTMLElement>;
  @ViewChild('directory', { static: true }) private directoryRef!: ElementRef<HTMLElement>;
  @ViewChild('connections', { static: true }) private connectionsRef!: ElementRef<HTMLElement>;

  private zone = inject(NgZone);

  readonly active = signal(0);
  readonly current = computed(() => this.items[this.active()] ?? this.items[0]);

  readonly viewBox = signal('0 0 40 400');
  readonly wires = signal<string[]>([]);

  private engaged = false;
  private timer = 0;
  private visible = false;
  private cleanups: Array<() => void> = [];

  ngAfterViewInit(): void {
    if (!isBrowser) return;
    preloadMarks(this.items.map((i) => i.mark));
    const reduced = prefersReducedMotion();
    if (!reduced) this.boardRef.nativeElement.classList.add('is-armed');

    this.zone.runOutsideAngular(() => {
      const ro = new ResizeObserver(() => this.zone.run(() => this.layoutWires()));
      ro.observe(this.directoryRef.nativeElement);

      const io = new IntersectionObserver(([e]) => {
        this.visible = e.isIntersecting;
        if (e.isIntersecting) this.boardRef.nativeElement.classList.add('is-drawn');
        this.schedule();
      }, { threshold: 0.35 });
      io.observe(this.boardRef.nativeElement);

      // Any real interaction hands control to the visitor.
      const engage = () => {
        this.engaged = true;
        clearTimeout(this.timer);
        this.setAuto(false);
      };
      const board = this.boardRef.nativeElement;
      board.addEventListener('pointerdown', engage, { passive: true });
      board.addEventListener('pointermove', engage, { passive: true, once: true });
      board.addEventListener('focusin', engage);

      this.cleanups.push(() => {
        ro.disconnect();
        io.disconnect();
        board.removeEventListener('pointerdown', engage);
        board.removeEventListener('pointermove', engage);
        board.removeEventListener('focusin', engage);
      });
    });
  }

  choose(index: number): void {
    this.active.set(index);
  }

  /** Wires from the feature panel's centre line to each entry's middle. */
  private layoutWires(): void {
    const column = this.connectionsRef.nativeElement;
    const w = column.clientWidth;
    const h = column.clientHeight;
    if (!w || !h) return;

    const top = column.getBoundingClientRect().top;
    const links = Array.from(this.directoryRef.nativeElement.querySelectorAll<HTMLElement>('li > a'));
    const origin = h / 2;
    const wires = links.map((a) => {
      const r = a.getBoundingClientRect();
      const y = r.top - top + r.height / 2;
      return `M0 ${origin.toFixed(1)} C ${(w * 0.62).toFixed(1)} ${origin.toFixed(1)}, ${(w * 0.38).toFixed(1)} ${y.toFixed(1)}, ${w} ${y.toFixed(1)}`;
    });
    this.viewBox.set(`0 0 ${w} ${h}`);
    this.wires.set(wires);
  }

  /** Shows the timer line while the board is advancing on its own. */
  private setAuto(on: boolean): void {
    this.boardRef.nativeElement.classList.toggle('is-auto', on);
  }

  private schedule(): void {
    clearTimeout(this.timer);
    if (!this.autoplay || this.engaged || !this.visible || prefersReducedMotion() || this.items.length < 2) {
      this.setAuto(false);
      return;
    }
    this.setAuto(true);
    this.timer = window.setTimeout(() => {
      this.zone.run(() => this.active.set((this.active() + 1) % this.items.length));
      this.schedule();
    }, this.autoplay * 1000);
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
    this.cleanups.forEach((fn) => fn());
  }
}
