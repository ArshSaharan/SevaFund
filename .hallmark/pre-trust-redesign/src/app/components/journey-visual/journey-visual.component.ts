import { AfterViewInit, Component, ElementRef, Input, NgZone, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { gsap, isBrowser, prefersReducedMotion, revealStart, SplitText } from '../../animation/gsap';

export type JourneyVisualKind = 'story' | 'audit' | 'gift' | 'settle';

export interface AuditRow {
  label: string;
  /** Share of the total score, in percent. */
  weight: number;
  value: number;
}

/**
 * Diagrams for the home page's "Follow one rupee" stages: an example fundraiser,
 * the verifier's real weights and thresholds, how a gift splits, and where the
 * money settles. Each is a figure with a caption, so it is read, not hidden.
 *
 * Each one plays once as it scrolls into view: the story is written and the
 * assistant types its suggestion; the audit bars fill and the score counts up;
 * the gift counts up and the 0% is stamped; the money moves stage by stage to
 * the hospital. Everything is in its final state without script or with
 * reduced motion.
 */
@Component({
  selector: 'app-journey-visual',
  standalone: true,
  imports: [CommonModule],
  template: `
    <ng-container [ngSwitch]="kind">
      <figure *ngSwitchCase="'story'" class="vis">
        <blockquote class="story">
          <p class="story-lead">A 7-year-old has been diagnosed with a hole in the heart (VSD).</p>
          <p>Surgery at a Pune hospital is estimated at ₹3,20,000.</p>
        </blockquote>
        <p class="assist"><strong>Story assistant:</strong>&ngsp;<span class="assist-quote">“Add the doctor’s name and the UHID.”</span></p>
        <figcaption>An example fundraiser, as an organiser might write it.</figcaption>
      </figure>

      <figure *ngSwitchCase="'audit'" class="vis">
        <div class="audit-row" *ngFor="let r of auditRows">
          <span class="audit-label">{{ r.label }} <span class="audit-weight">{{ r.weight }}%</span></span>
          <span class="bar" aria-hidden="true"><span class="bar-fill" [style.--v]="r.value / 100"></span></span>
          <span class="audit-val" [attr.data-count]="r.value">{{ r.value }}</span>
        </div>
        <p class="audit-total">Trust score <strong class="audit-score" [attr.data-count]="auditTotal">{{ auditTotal }}</strong> <span class="audit-verdict">goes live</span></p>
        <ol class="bands" aria-label="What the score decides">
          <li>Under 50 needs more proof</li>
          <li>50 to 79 goes to a moderator</li>
          <li class="is-live">80+ goes live</li>
        </ol>
        <figcaption>An example audit, scored with the verifier’s real weights.</figcaption>
      </figure>

      <figure *ngSwitchCase="'gift'" class="vis">
        <p class="gift-amount" data-count="1000" data-prefix="₹">₹1,000</p>
        <dl class="gift-lines">
          <div><dt>To the cause</dt><dd>₹1,000</dd></div>
          <div><dt>Platform fee</dt><dd class="stamp">0%</dd></div>
          <div><dt>Receipt</dt><dd>Section 80G, for eligible gifts</dd></div>
        </dl>
        <figcaption>An example gift, paid by UPI.</figcaption>
      </figure>

      <figure *ngSwitchCase="'settle'" class="vis vis-open">
        <ol class="flow">
          <li><strong>Your gift</strong> ₹1,000, among many small gifts</li>
          <li><strong>Verified fundraiser</strong> Tracked on SevaFund</li>
          <li class="is-end"><strong>Hospital account</strong> <span class="settled" data-count="1000" data-prefix="₹">₹1,000</span> by NEFT or RTGS</li>
        </ol>
        <p class="update"><strong>Organiser update:</strong> “Surgery done, recovering in the ward.”</p>
        <figcaption>Where the example gift settles, for a verified medical case.</figcaption>
      </figure>
    </ng-container>
  `,
  styles: [`
    :host { display: block; }

    figure { margin: 0; }

    .vis {
      display: grid;
      gap: var(--space-6);
      padding: var(--space-8);
      border-radius: var(--radius-xl);
      background: var(--paper-2);
      color: var(--ink-2);
      font-size: 1rem;
      line-height: 1.5;
    }

    .vis-open {
      padding: 0;
      border-radius: 0;
      background: none;
    }

    figcaption {
      padding-top: var(--space-4);
      border-top: 1px solid var(--line);
      font-size: 0.875rem;
      color: var(--ink-3);
    }

    strong { font-weight: 600; color: var(--ink); }

    /* story */
    .story {
      margin: 0;
      display: grid;
      gap: var(--space-2);
      font-family: var(--font-display);
      font-size: 1.375rem;
      line-height: 1.3;
      color: var(--ink);
    }

    .assist { color: var(--ink-2); }

    /* A caret while the assistant types */
    .assist.is-typing .assist-quote::after {
      content: '';
      display: inline-block;
      width: 2px;
      height: 1.1em;
      margin-left: 2px;
      vertical-align: text-bottom;
      background: var(--primary);
      animation: caret 0.9s steps(1) infinite;
    }

    @keyframes caret { 50% { opacity: 0; } }

    .stamp { display: inline-block; color: var(--leaf); }

    /* audit */
    .audit-row {
      display: grid;
      grid-template-columns: minmax(0, 13em) minmax(0, 1fr) 2.5em;
      align-items: center;
      gap: var(--space-4);
    }

    .audit-label { color: var(--ink); }
    .audit-weight { font-size: 0.875rem; color: var(--ink-3); }

    .bar {
      height: 6px;
      border-radius: var(--radius-round);
      background: var(--line);
      overflow: hidden;
    }

    .bar-fill {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: var(--leaf);
      transform: scaleX(var(--v));
      transform-origin: left;
    }

    .audit-val {
      text-align: right;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      color: var(--ink);
    }

    .audit-total {
      display: flex;
      align-items: baseline;
      gap: var(--space-3);
      padding-top: var(--space-4);
      border-top: 1px solid var(--line);
      color: var(--ink-2);
    }

    .audit-total strong {
      font-family: var(--font-display);
      font-size: 2.5rem;
      font-weight: 800;
      line-height: 1;
      font-variant-numeric: tabular-nums;
      color: var(--leaf);
    }

    .audit-verdict { color: var(--leaf); font-weight: 600; }

    .bands {
      display: grid;
      grid-template-columns: 50fr 30fr 20fr;
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: 0.875rem;
      color: var(--ink-3);
    }

    .bands li {
      padding-top: var(--space-2);
      padding-right: var(--space-2);
      border-top: 2px solid var(--line);
    }

    .bands li.is-live { border-top-color: var(--leaf); color: var(--leaf); font-weight: 600; }

    /* gift */
    .gift-amount {
      font-family: var(--font-display);
      font-size: 3rem;
      line-height: 1;
      letter-spacing: -0.02em;
      font-variant-numeric: tabular-nums;
      color: var(--ink);
    }

    .gift-lines { margin: 0; }

    .gift-lines div {
      display: flex;
      justify-content: space-between;
      gap: var(--space-4);
      padding-block: var(--space-3);
      border-bottom: 1px solid var(--line);
    }

    .gift-lines div:first-child { border-top: 1px solid var(--line); }
    .gift-lines dd { margin: 0; font-weight: 600; color: var(--ink); text-align: right; }

    /* settle */
    .flow {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--space-4);
      margin: 0;
      padding: 0;
      list-style: none;
      counter-reset: none;
    }

    .flow li {
      display: grid;
      align-content: start;
      gap: var(--space-1);
      padding-top: var(--space-3);
      border-top: 2px solid var(--line);
      font-size: 0.875rem;
      color: var(--ink-3);
    }

    .flow li strong { font-size: 1rem; }
    .flow li { position: relative; }

    /* Money moving: each stage's rule fills green in turn; without script only the hospital's rule is green */
    .flow li::before {
      content: '';
      position: absolute;
      top: -2px;
      left: 0;
      right: 0;
      height: 2px;
      background: var(--leaf);
      transform: scaleX(var(--fill, 0));
      transform-origin: left;
    }

    .flow li.is-end { border-top-color: var(--leaf); }
    .flow li.is-end strong { color: var(--leaf); }

    .settled {
      font-family: var(--font-display);
      font-size: 3rem;
      line-height: 1;
      letter-spacing: -0.02em;
      font-variant-numeric: tabular-nums;
      color: var(--ink);
    }

    .update { color: var(--ink-2); }

    @media (prefers-reduced-motion: reduce) {
      .assist.is-typing .assist-quote::after { display: none; }
    }

    @media (max-width: 40rem) {
      .vis { padding: var(--space-6); }
      .audit-row { grid-template-columns: minmax(0, 1fr) 2.5em; }
      .bar { grid-column: 1 / -1; grid-row: 2; }
      .flow { grid-template-columns: minmax(0, 1fr); }
      .bands { grid-template-columns: minmax(0, 1fr); gap: var(--space-2); }
      .gift-lines div { flex-direction: column; gap: var(--space-1); }
      .gift-lines dd { text-align: left; }
    }
  `]
})
export class JourneyVisualComponent implements AfterViewInit, OnDestroy {
  @Input({ required: true }) kind!: JourneyVisualKind;
  @Input() auditRows: AuditRow[] = [];

  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private zone = inject(NgZone);
  private ctx?: gsap.Context;

  ngAfterViewInit(): void {
    if (!isBrowser || prefersReducedMotion()) return;
    const el = this.host.nativeElement;

    this.zone.runOutsideAngular(() => {
      this.ctx = gsap.context(() => {
        const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: revealStart(0.78), once: true } });
        switch (this.kind) {
          case 'story': this.story(tl, el); break;
          case 'audit': this.audit(tl, el); break;
          case 'gift': this.gift(tl, el); break;
          case 'settle': this.settle(tl, el); break;
        }
        tl.from(el.querySelector('figcaption'), { autoAlpha: 0, y: 8, duration: 0.6, clearProps: 'transform,opacity,visibility' }, '-=0.3');
      }, el);
    });
  }

  /** The example is written line by line, then the assistant types its suggestion. */
  private story(tl: gsap.core.Timeline, el: HTMLElement): void {
    const assist = el.querySelector<HTMLElement>('.assist');
    const quote = el.querySelector<HTMLElement>('.assist-quote');
    tl.from(el.querySelectorAll('.story p'), { autoAlpha: 0, y: 16, duration: 0.9, stagger: 0.18, ease: 'expo.out', clearProps: 'transform,opacity,visibility' });
    if (!assist || !quote) return;
    const chars = SplitText.create(quote, { type: 'words,chars', tag: 'span' }).chars;
    tl.from(assist, { autoAlpha: 0, x: -12, duration: 0.6, ease: 'expo.out', clearProps: 'transform,opacity,visibility' }, '-=0.3')
      .call(() => assist.classList.add('is-typing'))
      .from(chars, { autoAlpha: 0, duration: 0.01, stagger: 0.032, ease: 'none' })
      .call(() => assist.classList.remove('is-typing'), undefined, '+=0.9');
  }

  /** The four checks fill their bars and count up, then the weighted score lands and the live band lights. */
  private audit(tl: gsap.core.Timeline, el: HTMLElement): void {
    tl.from(el.querySelectorAll('.audit-row'), { autoAlpha: 0, y: 10, duration: 0.6, stagger: 0.1, ease: 'expo.out', clearProps: 'transform,opacity,visibility' })
      .from(el.querySelectorAll('.bar-fill'), { scaleX: 0, duration: 1.3, stagger: 0.12, ease: 'expo.out', clearProps: 'transform' }, 0.2);
    el.querySelectorAll<HTMLElement>('.audit-val').forEach((v, i) => this.count(tl, v, 1.3, 0.2 + i * 0.12));
    const score = el.querySelector<HTMLElement>('.audit-score');
    tl.from(el.querySelector('.audit-total'), { autoAlpha: 0, y: 10, duration: 0.6, ease: 'expo.out', clearProps: 'transform,opacity,visibility' }, 0.7);
    if (score) this.count(tl, score, 1.4, 0.8);
    tl.from(el.querySelector('.audit-verdict'), { autoAlpha: 0, scale: 0.6, duration: 0.7, ease: 'back.out(2.2)', clearProps: 'transform,opacity,visibility' }, 2)
      .from(el.querySelectorAll('.bands li'), { autoAlpha: 0, y: 8, duration: 0.5, stagger: 0.1, ease: 'expo.out', clearProps: 'transform,opacity,visibility' }, 1.6)
      .fromTo(el.querySelector('.bands .is-live'), { scale: 1 }, { scale: 1.06, duration: 0.25, yoyo: true, repeat: 1, ease: 'power2.out', transformOrigin: 'left center', clearProps: 'transform' }, 2.1);
  }

  /** The gift counts up, the lines settle in, and the platform fee is stamped at 0%. */
  private gift(tl: gsap.core.Timeline, el: HTMLElement): void {
    const amount = el.querySelector<HTMLElement>('.gift-amount');
    tl.from(amount, { autoAlpha: 0, y: 14, duration: 0.7, ease: 'expo.out', clearProps: 'transform,opacity,visibility' });
    if (amount) this.count(tl, amount, 1.4, 0);
    tl.from(el.querySelectorAll('.gift-lines div'), { autoAlpha: 0, x: -14, duration: 0.6, stagger: 0.12, ease: 'expo.out', clearProps: 'transform,opacity,visibility' }, 0.4)
      .from(el.querySelector('.stamp'), { autoAlpha: 0, scale: 2.2, rotation: -14, duration: 0.6, ease: 'back.out(2)', clearProps: 'transform,opacity,visibility' }, 1.1);
  }

  /** The money moves stage by stage: each rule fills in turn, then the hospital's figure counts up. */
  private settle(tl: gsap.core.Timeline, el: HTMLElement): void {
    const steps = el.querySelectorAll<HTMLElement>('.flow li');
    tl.from(steps, { autoAlpha: 0, y: 14, duration: 0.6, stagger: 0.3, ease: 'expo.out', clearProps: 'transform,opacity,visibility' });
    steps.forEach((step, i) => tl.fromTo(step, { '--fill': 0 }, { '--fill': 1, duration: 0.6, ease: 'power2.inOut' }, 0.25 + i * 0.3));
    const settled = el.querySelector<HTMLElement>('.settled');
    if (settled) this.count(tl, settled, 1.3, 0.9);
    tl.from(el.querySelector('.update'), { autoAlpha: 0, y: 10, duration: 0.7, ease: 'expo.out', clearProps: 'transform,opacity,visibility' }, 1.6);
  }

  /** Count an element's data-count up from zero on the timeline, ending on its exact rendered value. */
  private count(tl: gsap.core.Timeline, target: HTMLElement, duration: number, at: gsap.Position): void {
    const end = Number(target.dataset['count']);
    if (!Number.isFinite(end)) return;
    const prefix = target.dataset['prefix'] ?? '';
    const final = target.textContent ?? '';
    const state = { v: 0 };
    target.textContent = `${prefix}0`;
    tl.to(state, {
      v: end,
      duration,
      ease: 'power3.out',
      onUpdate: () => { target.textContent = `${prefix}${Math.round(state.v).toLocaleString('en-IN')}`; },
      onComplete: () => { target.textContent = final; },
    }, at);
  }

  ngOnDestroy(): void {
    this.ctx?.revert();
  }

  /** Weighted total, exactly as the backend verifier combines the sub-scores. */
  get auditTotal(): number {
    return Math.round(this.auditRows.reduce((sum, r) => sum + (r.weight * r.value) / 100, 0));
  }
}
