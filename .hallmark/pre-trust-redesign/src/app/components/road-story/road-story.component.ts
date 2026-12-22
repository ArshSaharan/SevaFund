import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Input,
  NgZone,
  OnDestroy,
  ViewChild,
  inject,
} from '@angular/core';
import { NgFor, NgIf } from '@angular/common';
import { RouterLink } from '@angular/router';
import { gsap, ScrollTrigger, isBrowser, prefersReducedMotion } from '../../animation/gsap';
import { celebrate } from '../../animation/celebrate';

export interface RoadStop {
  title: string;
  text: string;
  /** 24 × 24 stroked path data */
  icon: string;
  tags?: string[];
  link?: { path: string; label: string };
}

/**
 * The journey as a road trip. A winding road runs down the page through one
 * pin per stop; as the reader scrolls, a small SevaFund van drives along it,
 * the road behind it lights up, each stop lights as the van arrives, a GPS
 * strip names the next stop, and the trip ends at the hospital, which lights
 * up when the van pulls in.
 *
 * The cards are ordinary content in a list; the road, van and hospital are
 * decoration drawn around them. Without script the road is simply absent and
 * the list reads on its own; with reduced motion the van is parked at the
 * hospital and every stop is lit.
 *
 *   <app-road-story [stops]="steps"></app-road-story>
 */
@Component({
  selector: 'app-road-story',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgFor, NgIf, RouterLink],
  template: `
    <div class="road-wrap" #wrap>
      <svg class="road" aria-hidden="true" focusable="false">
        <path class="road-shoulder" #shoulder></path>
        <path class="road-base" #base></path>
        <path class="road-lane" #lane></path>
        <path class="road-trail" #trail></path>
        <g class="reflectors" #reflectors></g>
      </svg>

      <p class="start-flag" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="16" height="16"><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></svg>
        Your fundraiser starts here
      </p>

      <ol class="stops">
        <li class="stop" *ngFor="let s of stops; let i = index" [class.is-right]="i % 2 === 1">
          <span class="pin" aria-hidden="true"><span>{{ i + 1 }}</span></span>
          <article class="stop-card">
            <div class="stop-top">
              <span class="stop-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="22" height="22"><path [attr.d]="s.icon" pathLength="1" /></svg>
              </span>
              <p class="stop-label">Stop {{ i + 1 }} of {{ stops.length }}</p>
            </div>
            <h3 class="stop-title">{{ s.title }}</h3>
            <p class="stop-text">{{ s.text }}</p>
            <ul class="stop-tags" *ngIf="s.tags?.length">
              <li *ngFor="let t of s.tags">{{ t }}</li>
            </ul>
            <a *ngIf="s.link" [routerLink]="s.link.path" class="stop-link">{{ s.link.label }}</a>
          </article>
        </li>
      </ol>

      <div class="destination" #dest>
        <svg class="hospital" viewBox="0 0 220 160" aria-hidden="true" focusable="false">
          <ellipse cx="110" cy="152" rx="104" ry="8" class="h-shadow"></ellipse>
          <rect x="22" y="52" width="176" height="98" rx="10" class="h-wall"></rect>
          <rect x="76" y="12" width="68" height="52" rx="8" class="h-wall"></rect>
          <rect x="22" y="52" width="176" height="10" rx="4" class="h-band"></rect>
          <path d="M110 22v30M95 37h30" class="h-cross"></path>
          <g class="h-windows">
            <rect x="36" y="74" width="22" height="16" rx="3"></rect>
            <rect x="66" y="74" width="22" height="16" rx="3"></rect>
            <rect x="132" y="74" width="22" height="16" rx="3"></rect>
            <rect x="162" y="74" width="22" height="16" rx="3"></rect>
            <rect x="36" y="104" width="22" height="16" rx="3"></rect>
            <rect x="66" y="104" width="22" height="16" rx="3"></rect>
            <rect x="132" y="104" width="22" height="16" rx="3"></rect>
            <rect x="162" y="104" width="22" height="16" rx="3"></rect>
          </g>
          <rect x="96" y="104" width="28" height="46" rx="4" class="h-door"></rect>
        </svg>
        <p class="dest-name">The hospital</p>
        <p class="dest-badge" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="16" height="16"><path d="M5 12.5l4.2 4.2L19 7" /></svg>
          Bill settled
        </p>
      </div>

      <!-- The van, drawn facing right so the motion path can turn it along the road -->
      <div class="van" #van aria-hidden="true">
        <svg viewBox="-4 -14 120 64" width="120" height="64" focusable="false">
          <defs>
            <linearGradient id="road-beam" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stop-color="#FFF3C4" stop-opacity="0.75"></stop>
              <stop offset="1" stop-color="#FFF3C4" stop-opacity="0"></stop>
            </linearGradient>
          </defs>
          <path class="beam" d="M60 9 112 -12V46L60 27Z" fill="url(#road-beam)"></path>
          <rect x="3" y="5" width="58" height="30" rx="9" fill="#000" opacity="0.35"></rect>
          <rect x="0" y="2" width="60" height="32" rx="9" class="van-body"></rect>
          <path d="M45 6h6a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6h-6z" class="van-glass"></path>
          <rect x="7" y="7" width="34" height="22" rx="5" class="van-roof"></rect>
          <circle cx="24" cy="18" r="8.5" class="van-coin"></circle>
          <text x="24" y="22.5" text-anchor="middle" class="van-rupee">₹</text>
          <rect x="57" y="6" width="3.5" height="6" rx="1.5" fill="#FFF7D6"></rect>
          <rect x="57" y="24" width="3.5" height="6" rx="1.5" fill="#FFF7D6"></rect>
          <rect x="-0.5" y="6" width="3" height="6" rx="1" fill="#FF6B6B"></rect>
          <rect x="-0.5" y="24" width="3" height="6" rx="1" fill="#FF6B6B"></rect>
        </svg>
      </div>
    </div>

    <!-- A GPS strip while the road is on screen -->
    <div class="hud" #hud aria-hidden="true">
      <span class="hud-icon">
        <svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 2 20 21 12 17 4 21z" /></svg>
      </span>
      <span class="hud-text">
        <span class="hud-label" #hudLabel>Next stop</span>
        <strong class="hud-stop" #hudStop>{{ stops.length ? stops[0].title : '' }}</strong>
      </span>
      <span class="hud-meter"><span class="hud-fill" #hudFill></span></span>
    </div>
  `,
  styles: [`
    :host {
      --lane: 230px;
      --amp: 82;
      display: block;
    }

    .road-wrap {
      position: relative;
      padding-top: 96px;
    }

    /* ── The road ── */
    .road {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      overflow: visible;
      pointer-events: none;
    }

    .road path { fill: none; stroke-linecap: round; stroke-linejoin: round; }
    .road-shoulder { stroke: oklch(100% 0 0 / 0.07); stroke-width: 66; }
    .road-base { stroke: oklch(29% 0.075 276); stroke-width: 50; }
    .road-lane { stroke: oklch(100% 0 0 / 0.45); stroke-width: 2.5; stroke-dasharray: 16 18; }
    .road-trail {
      stroke: var(--accent);
      stroke-width: 5;
      filter: drop-shadow(0 0 6px oklch(81% 0.165 75 / 0.85));
    }

    /* The reflectors are created at runtime, so they are styled through their group */
    .reflectors ::ng-deep circle {
      fill: oklch(100% 0 0 / 0.28);
      transition: fill 0.4s ease;
    }

    .reflectors ::ng-deep circle.lit {
      fill: oklch(86% 0.15 82);
      filter: drop-shadow(0 0 4px oklch(81% 0.165 75 / 0.9));
    }

    .start-flag {
      position: absolute;
      top: 0;
      left: 50%;
      translate: -50% -50%;
      z-index: 2;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 8px 14px;
      border: 1px solid oklch(100% 0 0 / 0.16);
      border-radius: var(--radius-full);
      background: oklch(24% 0.08 276);
      color: var(--on-night);
      font-size: 13.5px;
      font-weight: 650;
      white-space: nowrap;
    }

    .start-flag svg,
    .stop-icon svg,
    .dest-badge svg,
    .hud-icon svg {
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .start-flag svg { color: var(--accent); }

    /* ── Stops: cards alternate either side of the road lane ── */
    .stops {
      position: relative;
      z-index: 1;
      display: grid;
      gap: clamp(64px, 8vw, 112px);
      list-style: none;
    }

    .stop {
      display: grid;
      grid-template-columns: minmax(0, 1fr) var(--lane) minmax(0, 1fr);
      align-items: center;
    }

    .pin {
      grid-column: 2;
      grid-row: 1;
      justify-self: center;
      position: relative;
      z-index: 2;
      display: grid;
      place-items: center;
      width: 52px;
      height: 52px;
      border: 3px solid oklch(100% 0 0 / 0.2);
      border-radius: 50%;
      background: oklch(24% 0.08 276);
      color: var(--on-night);
      font-size: 18px;
      font-weight: 800;
      transition: background-color 0.4s ease, color 0.4s ease, border-color 0.4s ease, transform 0.6s cubic-bezier(0.34, 1.56, 0.64, 1);
    }

    .pin::after {
      content: '';
      position: absolute;
      inset: -3px;
      border-radius: 50%;
      border: 2px solid var(--accent);
      opacity: 0;
    }

    .stop.is-reached .pin {
      border-color: var(--accent);
      background: var(--accent);
      color: oklch(24% 0.08 280);
      transform: scale(1.1);
    }

    .stop.is-reached .pin::after { animation: pin-ping 1.4s ease-out 1; }

    @keyframes pin-ping {
      from { opacity: 0.9; transform: scale(1); }
      to { opacity: 0; transform: scale(2.2); }
    }

    /* Cards are always light, so they read the same in both themes */
    .stop-card {
      --ink: oklch(22% 0.055 272);
      --ink-2: oklch(38% 0.03 272);
      --ink-3: oklch(50% 0.022 272);
      grid-column: 1;
      grid-row: 1;
      justify-self: end;
      width: min(100%, 430px);
      padding: 26px 28px;
      border-radius: 22px;
      background: oklch(99.5% 0.003 85);
      color: var(--ink);
      box-shadow: 0 30px 60px -30px oklch(0% 0 0 / 0.6), 0 0 0 1px oklch(100% 0 0 / 0.06);
      transition: box-shadow 0.5s ease, transform 0.5s var(--ease-out);
    }

    .stop.is-right .stop-card { grid-column: 3; justify-self: start; }

    .stop.is-reached .stop-card {
      box-shadow: 0 30px 60px -30px oklch(0% 0 0 / 0.6), 0 0 0 2px var(--accent);
    }

    .stop-top {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 14px;
    }

    .stop-icon {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border-radius: 12px;
      background: oklch(94.5% 0.03 280);
      color: oklch(45% 0.2 278);
      transition: background-color 0.4s ease, color 0.4s ease;
    }

    .stop-icon path { stroke-dasharray: 1; }
    .stop.is-reached .stop-icon { background: oklch(81% 0.165 75); color: oklch(24% 0.08 280); }
    .stop.is-reached .stop-icon path { animation: icon-draw 1s cubic-bezier(0.65, 0, 0.35, 1) both; }

    @keyframes icon-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }

    .stop-label { font-size: 13.5px; font-weight: 700; color: var(--ink-3); }

    .stop-title {
      font-size: clamp(1.25rem, 1.8vw, 1.5rem);
      font-weight: 750;
      line-height: 1.2;
      letter-spacing: -0.02em;
      color: var(--ink);
    }

    .stop-text { margin-top: 8px; font-size: 15.5px; color: var(--ink-2); }

    .stop-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 16px;
      list-style: none;
    }

    .stop-tags li {
      padding: 4px 11px;
      border-radius: var(--radius-full);
      background: oklch(96.5% 0.01 82);
      font-size: 12.5px;
      font-weight: 600;
      color: var(--ink-2);
    }

    .stop-link {
      display: inline-flex;
      margin-top: 14px;
      font-size: 14.5px;
      font-weight: 700;
      color: oklch(45% 0.2 278);
      text-decoration: underline;
      text-underline-offset: 4px;
      text-decoration-thickness: 1.5px;
    }

    .stop-link:focus-visible { outline: 2px solid oklch(45% 0.2 278); outline-offset: 3px; }

    /* ── The hospital at the end of the road ── */
    .destination {
      position: relative;
      z-index: 4;
      display: grid;
      justify-items: center;
      gap: 6px;
      margin-top: clamp(72px, 8vw, 112px);
      padding-bottom: 8px;
    }

    .hospital { width: 220px; height: auto; overflow: visible; }
    .h-shadow { fill: oklch(0% 0 0 / 0.3); }
    .h-wall { fill: oklch(95% 0.01 270); }
    .h-band { fill: oklch(45% 0.2 278); }
    .h-cross { stroke: oklch(60% 0.2 25); stroke-width: 9; stroke-linecap: round; fill: none; }
    .h-door { fill: oklch(30% 0.09 276); }
    .h-windows rect { fill: oklch(78% 0.02 270); transition: fill 0.5s ease; }

    .destination.is-arrived .h-windows rect { fill: oklch(86% 0.15 85); }
    .destination.is-arrived .h-windows rect:nth-child(odd) { transition-delay: 0.15s; }

    .dest-name { font-size: 18px; font-weight: 750; color: var(--on-night); }

    .dest-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 14px;
      border-radius: var(--radius-full);
      background: oklch(55% 0.13 160);
      color: #fff;
      font-size: 14px;
      font-weight: 700;
      opacity: 0;
      scale: 0.6;
      transition: opacity 0.4s ease, scale 0.6s cubic-bezier(0.34, 1.56, 0.64, 1);
    }

    .destination.is-arrived .dest-badge { opacity: 1; scale: 1; }

    /* ── The van ── */
    .van {
      position: absolute;
      top: 0;
      left: 0;
      z-index: 3;
      width: 120px;
      height: 64px;
      pointer-events: none;
      will-change: transform;
    }

    .van svg { display: block; overflow: visible; }
    .van-body { fill: oklch(50% 0.2 278); }
    .van-roof { fill: oklch(41% 0.17 278); }
    .van-glass { fill: oklch(86% 0.04 260); }
    .van-coin { fill: oklch(81% 0.165 75); }
    .van-rupee { font: 800 12px/1 var(--font-body); fill: oklch(24% 0.08 280); }
    .beam { mix-blend-mode: screen; }

    /* ── GPS strip ── */
    .hud {
      position: fixed;
      left: 50%;
      bottom: 20px;
      z-index: 60;
      display: flex;
      align-items: center;
      gap: 12px;
      width: min(92vw, 420px);
      padding: 10px 16px 10px 10px;
      border: 1px solid oklch(100% 0 0 / 0.12);
      border-radius: var(--radius-full);
      background: oklch(18% 0.06 276 / 0.9);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      color: var(--on-night);
      box-shadow: 0 20px 40px -18px oklch(0% 0 0 / 0.7);
      translate: -50% 140%;
      opacity: 0;
      transition: translate 0.5s cubic-bezier(0.2, 0.9, 0.25, 1), opacity 0.3s ease;
    }

    .hud.is-on { translate: -50% 0; opacity: 1; }

    .hud-icon {
      display: grid;
      place-items: center;
      flex: none;
      width: 36px;
      height: 36px;
      border-radius: 50%;
      background: var(--accent);
      color: oklch(24% 0.08 280);
    }

    .hud-icon svg { fill: currentColor; stroke: none; }

    .hud-text { display: grid; min-width: 0; flex: 1; line-height: 1.25; }
    .hud-label { font-size: 12px; font-weight: 600; color: var(--on-night-2); }

    .hud-stop {
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
      font-size: 14.5px;
      font-weight: 700;
    }

    .hud-meter {
      flex: none;
      width: 72px;
      height: 6px;
      overflow: hidden;
      border-radius: var(--radius-full);
      background: oklch(100% 0 0 / 0.14);
    }

    .hud-fill {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: var(--accent);
      transform: scaleX(0);
      transform-origin: left;
    }

    /* ── Narrow screens: the road runs down the left edge ── */
    @media (max-width: 760px) {
      :host { --lane: 60px; --amp: 12; }

      .stop { grid-template-columns: var(--lane) minmax(0, 1fr); column-gap: 14px; }
      .pin { grid-column: 1; width: 40px; height: 40px; font-size: 15px; }
      .stop-card,
      .stop.is-right .stop-card { grid-column: 2; justify-self: stretch; width: 100%; padding: 20px; }

      .road-shoulder { stroke-width: 36; }
      .road-base { stroke-width: 26; }
      .road-lane { stroke-width: 1.5; stroke-dasharray: 8 10; }
      .road-trail { stroke-width: 3; }

      .start-flag { left: 0; translate: 0 -50%; }
      .destination { justify-items: start; }
      .hospital { width: 150px; }

      .van { width: 120px; height: 64px; scale: 0.6; }

      /* Keep clear of the back-to-top button in the corner */
      .hud { left: 16px; width: calc(100vw - 100px); translate: 0 140%; }
      .hud.is-on { translate: 0 0; }
    }

    @media (prefers-reduced-motion: reduce) {
      .pin, .stop-card, .stop-icon, .h-windows rect, .dest-badge, .hud { transition: none; }
      .stop.is-reached .pin::after,
      .stop.is-reached .stop-icon path { animation: none; }
    }
  `],
})
export class RoadStoryComponent implements AfterViewInit, OnDestroy {
  @Input({ required: true }) stops: RoadStop[] = [];

  @ViewChild('wrap', { static: true }) private wrapRef!: ElementRef<HTMLElement>;
  @ViewChild('shoulder', { static: true }) private shoulderRef!: ElementRef<SVGPathElement>;
  @ViewChild('base', { static: true }) private baseRef!: ElementRef<SVGPathElement>;
  @ViewChild('lane', { static: true }) private laneRef!: ElementRef<SVGPathElement>;
  @ViewChild('trail', { static: true }) private trailRef!: ElementRef<SVGPathElement>;
  @ViewChild('reflectors', { static: true }) private reflectorsRef!: ElementRef<SVGGElement>;
  @ViewChild('van', { static: true }) private vanRef!: ElementRef<HTMLElement>;
  @ViewChild('dest', { static: true }) private destRef!: ElementRef<HTMLElement>;
  @ViewChild('hud', { static: true }) private hudRef!: ElementRef<HTMLElement>;
  @ViewChild('hudLabel', { static: true }) private hudLabelRef!: ElementRef<HTMLElement>;
  @ViewChild('hudStop', { static: true }) private hudStopRef!: ElementRef<HTMLElement>;
  @ViewChild('hudFill', { static: true }) private hudFillRef!: ElementRef<HTMLElement>;

  private zone = inject(NgZone);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  private roadCtx?: gsap.Context;
  private cardCtx?: gsap.Context;
  private tl?: gsap.core.Timeline;
  private ro?: ResizeObserver;
  private resizeTimer = 0;
  private lastSize = { w: 0, h: 0 };
  /** Where along the road (0–1) each stop sits. */
  private stopAt: number[] = [];
  private reached = -1;
  private arrived = false;
  /** Reflectors along the road edges, with how far along the road each one sits. */
  private eyes: { el: SVGCircleElement; at: number }[] = [];
  private eyesLit = 0;
  private celebrated = false;

  ngAfterViewInit(): void {
    if (!isBrowser) return;
    this.zone.runOutsideAngular(() => {
      // Fonts change card heights, so wait for them before measuring the first time.
      const start = () => {
        this.build();
        this.revealCards();
        this.ro = new ResizeObserver(() => {
          const el = this.wrapRef.nativeElement;
          if (Math.abs(el.clientWidth - this.lastSize.w) < 2 && Math.abs(el.clientHeight - this.lastSize.h) < 2) return;
          clearTimeout(this.resizeTimer);
          this.resizeTimer = window.setTimeout(() => this.build(), 160);
        });
        this.ro.observe(this.wrapRef.nativeElement);
      };
      (document.fonts?.ready ?? Promise.resolve()).then(() => requestAnimationFrame(start));
    });
  }

  /** Measure the pins, lay the road through them, and wire the van to the scroll. */
  private build(): void {
    const wrap = this.wrapRef.nativeElement;
    this.lastSize = { w: wrap.clientWidth, h: wrap.clientHeight };
    const rect = wrap.getBoundingClientRect();
    const pins = Array.from(wrap.querySelectorAll<HTMLElement>('.pin'));
    const dest = this.destRef.nativeElement;
    if (!pins.length || !rect.width) return;

    const amp = parseFloat(getComputedStyle(this.host.nativeElement).getPropertyValue('--amp')) || 80;
    const centre = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { x: r.left - rect.left + r.width / 2, y: r.top - rect.top + r.height / 2 };
    };

    const points = pins.map(centre);
    const laneX = points[0].x;
    const hospital = dest.querySelector('.hospital')!.getBoundingClientRect();
    // The road runs into the hospital, so the van disappears inside it on arrival.
    const endY = hospital.top - rect.top + hospital.height * 0.5;
    const endX = hospital.left - rect.left + hospital.width / 2;
    const all = [{ x: laneX, y: 0 }, ...points, { x: endX, y: endY }];

    // Each leg bows out to one side and back, alternating, so the road winds.
    const legs: string[] = [];
    for (let i = 0; i < all.length - 1; i++) {
      const a = all[i];
      const b = all[i + 1];
      const dy = b.y - a.y;
      const side = i % 2 === 0 ? 1 : -1;
      const bow = (i === all.length - 2 ? 0.5 : 1) * amp * side;
      legs.push(
        `C ${(a.x + bow).toFixed(1)} ${(a.y + dy * 0.38).toFixed(1)}, ${(b.x + bow).toFixed(1)} ${(b.y - dy * 0.38).toFixed(1)}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`,
      );
    }
    const d = `M ${all[0].x.toFixed(1)} ${all[0].y.toFixed(1)} ${legs.join(' ')}`;
    for (const ref of [this.shoulderRef, this.baseRef, this.laneRef, this.trailRef]) {
      ref.nativeElement.setAttribute('d', d);
    }

    // How far along the road each pin is, measured leg by leg.
    const probe = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    let running = 0;
    const legLengths = legs.map((leg, i) => {
      probe.setAttribute('d', `M ${all[i].x} ${all[i].y} ${leg}`);
      return probe.getTotalLength();
    });
    const total = legLengths.reduce((s, l) => s + l, 0) || 1;
    this.stopAt = points.map((_, i) => {
      running += legLengths[i];
      return running / total;
    });

    this.layReflectors(d, total);

    this.roadCtx?.revert();
    this.tl = undefined;

    const van = this.vanRef.nativeElement;
    const trail = this.trailRef.nativeElement;
    const base = this.baseRef.nativeElement;

    if (prefersReducedMotion()) {
      // The trip is shown complete: the road lit, every stop reached, the van already inside.
      van.style.display = 'none';
      this.eyes.forEach((e) => e.el.classList.add('lit'));
      gsap.set(trail, { drawSVG: '0% 100%' });
      this.onProgress(1);
      return;
    }

    this.roadCtx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: wrap,
          start: 'top 55%',
          end: () => `+=${endY}`,
          scrub: 0.7,
          invalidateOnRefresh: false,
        },
        onUpdate: () => this.onProgress(tl.progress()),
      });
      this.tl = tl;
      // Park the van at the start of the road before the first scroll.
      gsap.set(van, { motionPath: { path: base, align: base, alignOrigin: [0.5, 0.5], autoRotate: true, start: 0, end: 0 } });
      tl.to(van, { motionPath: { path: base, align: base, alignOrigin: [0.5, 0.5], autoRotate: true }, duration: 1 }, 0)
        .fromTo(trail, { drawSVG: '0% 0%' }, { drawSVG: '0% 100%', duration: 1 }, 0);

      // The GPS strip shows while the road is on screen.
      ScrollTrigger.create({
        trigger: wrap,
        start: 'top 70%',
        end: 'bottom 75%',
        onToggle: (st) => this.hudRef.nativeElement.classList.toggle('is-on', st.isActive),
      });
    }, wrap);

    ScrollTrigger.refresh();
    // Put the van where the scroll already is, instead of driving there from the start.
    const tl = this.tl as gsap.core.Timeline | undefined;
    if (tl?.scrollTrigger) tl.progress(tl.scrollTrigger.progress);
    this.onProgress(tl ? tl.progress() : 0);
  }

  /** Small reflectors every few dozen pixels along both edges of the road. */
  private layReflectors(d: string, total: number): void {
    const g = this.reflectorsRef.nativeElement;
    g.replaceChildren();
    this.eyes = [];
    this.eyesLit = 0;
    const probe = this.baseRef.nativeElement;
    const half = (parseFloat(getComputedStyle(probe).strokeWidth) || 50) / 2 + 9;
    const gap = window.innerWidth <= 760 ? 70 : 96;
    const ns = 'http://www.w3.org/2000/svg';
    for (let l = gap; l < total - gap / 2; l += gap) {
      const a = probe.getPointAtLength(l - 1);
      const b = probe.getPointAtLength(l + 1);
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const nx = -(b.y - a.y) / len;
      const ny = (b.x - a.x) / len;
      const mid = probe.getPointAtLength(l);
      for (const side of [1, -1]) {
        const c = document.createElementNS(ns, 'circle');
        c.setAttribute('cx', (mid.x + nx * half * side).toFixed(1));
        c.setAttribute('cy', (mid.y + ny * half * side).toFixed(1));
        c.setAttribute('r', '2.4');
        g.appendChild(c);
        this.eyes.push({ el: c, at: l / total });
      }
    }
    void d;
  }

  /** Light the stops the van has reached, update the GPS strip, and arrive at the hospital. */
  private onProgress(p: number): void {
    // Reflectors light up as the van passes them.
    while (this.eyesLit < this.eyes.length && this.eyes[this.eyesLit].at <= p) {
      this.eyes[this.eyesLit++].el.classList.add('lit');
    }
    while (this.eyesLit > 0 && this.eyes[this.eyesLit - 1].at > p) {
      this.eyes[--this.eyesLit].el.classList.remove('lit');
    }

    const stops = this.wrapRef.nativeElement.querySelectorAll<HTMLElement>('.stop');
    let reached = -1;
    this.stopAt.forEach((at, i) => {
      if (p >= at - 0.004) reached = i;
    });
    if (reached !== this.reached) {
      stops.forEach((s, i) => s.classList.toggle('is-reached', i <= reached));
      this.reached = reached;
      const next = this.stops[reached + 1];
      this.hudLabelRef.nativeElement.textContent = next ? `Next stop · ${reached + 2} of ${this.stops.length}` : 'Destination';
      this.hudStopRef.nativeElement.textContent = next ? next.title : 'The hospital';
    }
    this.hudFillRef.nativeElement.style.transform = `scaleX(${Math.min(1, p).toFixed(3)})`;

    const arrived = p >= 0.985;
    if (arrived !== this.arrived) {
      this.arrived = arrived;
      this.destRef.nativeElement.classList.toggle('is-arrived', arrived);
      if (arrived) {
        this.hudLabelRef.nativeElement.textContent = 'You have arrived';
        this.hudStopRef.nativeElement.textContent = 'The hospital is paid';
        if (!this.celebrated) {
          this.celebrated = true;
          celebrate(this.destRef.nativeElement.querySelector('.hospital') as HTMLElement, 40);
        }
      }
    }
  }

  /** Cards slide in from their side of the road as they come into view. */
  private revealCards(): void {
    if (prefersReducedMotion()) return;
    const wrap = this.wrapRef.nativeElement;
    this.cardCtx = gsap.context(() => {
      wrap.querySelectorAll<HTMLElement>('.stop').forEach((stop) => {
        const card = stop.querySelector('.stop-card');
        const fromRight = stop.classList.contains('is-right') || window.innerWidth <= 760;
        gsap.from(card, {
          autoAlpha: 0,
          x: fromRight ? 70 : -70,
          rotation: fromRight ? 2.5 : -2.5,
          duration: 1,
          ease: 'expo.out',
          clearProps: 'transform,opacity,visibility',
          scrollTrigger: { trigger: stop, start: 'top 82%', once: true },
        });
      });
      gsap.from(this.destRef.nativeElement, {
        autoAlpha: 0,
        y: 60,
        duration: 1.1,
        ease: 'expo.out',
        clearProps: 'transform,opacity,visibility',
        scrollTrigger: { trigger: this.destRef.nativeElement, start: 'top 90%', once: true },
      });
    }, wrap);
  }

  ngOnDestroy(): void {
    clearTimeout(this.resizeTimer);
    this.ro?.disconnect();
    this.roadCtx?.revert();
    this.cardCtx?.revert();
  }
}
