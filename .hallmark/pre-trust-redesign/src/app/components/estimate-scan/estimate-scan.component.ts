import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, NgZone, OnDestroy, ViewChild, inject } from '@angular/core';
import { NgFor, NgIf } from '@angular/common';
import { gsap, isBrowser, prefersReducedMotion } from '../../animation/gsap';

interface ScanRow {
  label: string;
  /** Shown as text; when empty, the value is drawn as a redacted bar. */
  value: string;
  check: string;
}

/**
 * An example hospital estimate being inspected: a light beam sweeps down the
 * page, each line it passes earns a check, and the verifier's stamp lands at
 * the bottom. It loops while it is on screen. Decorative: the page text says
 * the same thing in words. With reduced motion it shows the finished state.
 */
@Component({
  selector: 'app-estimate-scan',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgFor, NgIf],
  template: `
    <div class="stage" #stage aria-hidden="true">
      <div class="doc" #doc>
        <div class="doc-head">
          <span class="doc-mark">
            <svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 5v14M5 12h14" /></svg>
          </span>
          <div>
            <p class="doc-title">Hospital estimate</p>
            <p class="doc-sub">An example, for illustration</p>
          </div>
        </div>

        <div class="rows">
          <div class="row" *ngFor="let r of rows">
            <span class="row-label">{{ r.label }}</span>
            <span class="row-value">
              <ng-container *ngIf="r.value; else redacted">{{ r.value }}</ng-container>
              <ng-template #redacted><span class="bar"></span></ng-template>
            </span>
            <span class="tick">
              <svg viewBox="0 0 24 24" width="14" height="14"><path d="M5 12.5l4.2 4.2L19 7" /></svg>
              <span class="tick-text">{{ r.check }}</span>
            </span>
          </div>
        </div>

        <div class="doc-foot">
          <span class="seal"></span>
          <svg class="sign" viewBox="0 0 120 40" width="120" height="40"><path d="M4 30c10-18 18-22 22-12s-4 16 4 8 14-22 20-10-2 14 8 6 16-16 22-8 10 8 18 2 10-8 16-4" /></svg>
        </div>

        <div class="beam" #beam></div>

        <div class="stamp" #stamp>
          <span class="stamp-score">90</span>
          <span class="stamp-text">Trust score<br />Goes live</span>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; }

    .stage {
      position: relative;
      padding: 24px 110px 24px 0;
    }

    .doc {
      --ink: oklch(22% 0.055 272);
      --ink-3: oklch(52% 0.02 272);
      position: relative;
      overflow: visible;
      max-width: 420px;
      padding: 26px 26px 22px;
      border: 1px solid oklch(90% 0.01 270);
      border-radius: 18px;
      background:
        repeating-linear-gradient(transparent 0 31px, oklch(95% 0.008 270) 31px 32px),
        oklch(99.5% 0.002 85);
      color: var(--ink);
      box-shadow: 0 40px 80px -40px oklch(25% 0.08 276 / 0.55), 0 2px 6px -2px oklch(25% 0.08 276 / 0.15);
      rotate: -2deg;
    }

    .doc-head {
      display: flex;
      align-items: center;
      gap: 12px;
      padding-bottom: 16px;
      margin-bottom: 6px;
      border-bottom: 2px solid oklch(22% 0.055 272);
    }

    .doc-mark {
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      border-radius: 10px;
      background: oklch(60% 0.2 25);
      color: #fff;
    }

    .doc-mark svg,
    .tick svg {
      fill: none;
      stroke: currentColor;
      stroke-width: 2.6;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .doc-title { font-size: 17px; font-weight: 750; }
    .doc-sub { font-size: 12.5px; color: var(--ink-3); }

    .rows { display: grid; }

    .row {
      position: relative;
      display: grid;
      grid-template-columns: 92px minmax(0, 1fr);
      align-items: center;
      gap: 12px;
      min-height: 46px;
      padding: 0 8px;
      margin: 0 -8px;
      border-radius: 8px;
      border-bottom: 1px dashed oklch(88% 0.01 270);
    }

    .row-label { font-size: 13px; font-weight: 600; color: var(--ink-3); }
    .row-value { font-size: 15px; font-weight: 700; }

    .bar {
      display: block;
      width: 70%;
      height: 10px;
      border-radius: 5px;
      background: oklch(88% 0.012 270);
    }

    .row:nth-child(4) .bar { width: 48%; }

    /* Checks pop out past the right edge of the page */
    .tick {
      position: absolute;
      left: calc(100% + 14px);
      top: 50%;
      translate: 0 -50%;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px 6px 8px;
      border-radius: 999px;
      background: oklch(52% 0.13 160);
      color: #fff;
      font-size: 12.5px;
      font-weight: 700;
      white-space: nowrap;
      box-shadow: 0 10px 20px -10px oklch(30% 0.1 160 / 0.7);
    }

    .doc-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-top: 18px;
    }

    .seal {
      width: 54px;
      height: 54px;
      border: 2px dashed oklch(60% 0.2 25 / 0.6);
      border-radius: 50%;
    }

    .sign {
      fill: none;
      stroke: oklch(40% 0.12 270);
      stroke-width: 2;
      stroke-linecap: round;
    }

    /* The scanning beam */
    .beam {
      position: absolute;
      left: -14px;
      right: -14px;
      top: 0;
      height: 70px;
      border-radius: 10px;
      background: linear-gradient(180deg, transparent, oklch(81% 0.165 75 / 0.16) 70%, oklch(81% 0.165 75 / 0.32));
      border-bottom: 2px solid oklch(81% 0.165 75);
      box-shadow: 0 10px 26px -6px oklch(81% 0.165 75 / 0.65);
      pointer-events: none;
      opacity: 0;
    }

    /* The verifier's stamp */
    .stamp {
      position: absolute;
      right: 22px;
      bottom: 18px;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 16px 10px 12px;
      border: 3px solid oklch(52% 0.13 160);
      border-radius: 14px;
      color: oklch(45% 0.13 160);
      background: oklch(97% 0.03 160 / 0.92);
      rotate: -8deg;
      text-transform: none;
    }

    .stamp-score { font-size: 34px; font-weight: 800; line-height: 1; letter-spacing: -0.04em; }
    .stamp-text { font-size: 12.5px; font-weight: 800; line-height: 1.2; }

    @media (max-width: 900px) {
      .stage { padding-right: 0; padding-bottom: 8px; }
      .row { padding-right: 40px; }
      .tick { left: auto; right: 6px; padding: 5px; }
      .tick-text { display: none; }
      .doc { max-width: none; }
    }
  `],
})
export class EstimateScanComponent implements AfterViewInit, OnDestroy {
  @ViewChild('stage', { static: true }) private stageRef!: ElementRef<HTMLElement>;
  @ViewChild('doc', { static: true }) private docRef!: ElementRef<HTMLElement>;
  @ViewChild('beam', { static: true }) private beamRef!: ElementRef<HTMLElement>;
  @ViewChild('stamp', { static: true }) private stampRef!: ElementRef<HTMLElement>;

  private zone = inject(NgZone);
  private ctx?: gsap.Context;
  private io?: IntersectionObserver;

  readonly rows: ScanRow[] = [
    { label: 'Hospital', value: '', check: 'Hospital matched' },
    { label: 'Procedure', value: 'VSD closure surgery', check: 'Specific diagnosis' },
    { label: 'Estimate', value: '₹3,20,000', check: 'Within cost benchmark' },
    { label: 'Doctor', value: '', check: 'Doctor named' },
    { label: 'Documents', value: 'Estimate letter, ID', check: '2 documents' },
  ];

  ngAfterViewInit(): void {
    if (!isBrowser) return;
    const doc = this.docRef.nativeElement;
    const rows = Array.from(doc.querySelectorAll<HTMLElement>('.row'));
    const ticks = rows.map((r) => r.querySelector('.tick'));
    const beam = this.beamRef.nativeElement;
    const stamp = this.stampRef.nativeElement;

    if (prefersReducedMotion()) return; // the finished state is the default

    this.zone.runOutsideAngular(() => {
      this.ctx = gsap.context(() => {
        const height = doc.offsetHeight;
        const sweep = 3.2;
        const tl = gsap.timeline({ repeat: -1, repeatDelay: 1.4, paused: true });

        tl.set(ticks, { autoAlpha: 0, x: -12, scale: 0.7 })
          .set(stamp, { autoAlpha: 0, scale: 2.2, rotation: -24 })
          .set(beam, { y: -40, autoAlpha: 1 })
          .to(beam, { y: height - 40, duration: sweep, ease: 'none' }, 0);

        // Each line earns its check as the beam passes it.
        rows.forEach((row, i) => {
          const at = ((row.offsetTop + row.offsetHeight * 0.6) / height) * sweep;
          tl.fromTo(row, { backgroundColor: 'oklch(81% 0.165 75 / 0.22)' }, { backgroundColor: 'oklch(81% 0.165 75 / 0)', duration: 0.9, ease: 'power2.out' }, at)
            .to(ticks[i], { autoAlpha: 1, x: 0, scale: 1, duration: 0.5, ease: 'back.out(2.2)' }, at + 0.05);
        });

        tl.to(beam, { autoAlpha: 0, duration: 0.3 }, sweep)
          .to(stamp, { autoAlpha: 1, scale: 1, rotation: -8, duration: 0.45, ease: 'power4.in' }, sweep + 0.15)
          .to(doc, { x: 3, duration: 0.05, yoyo: true, repeat: 3, ease: 'none' }, sweep + 0.6)
          .to([...ticks, stamp], { autoAlpha: 0, duration: 0.5, stagger: 0.03 }, sweep + 3.2);

        // Run only while the scene is on screen.
        this.io = new IntersectionObserver(([e]) => (e.isIntersecting ? tl.play() : tl.pause()), { threshold: 0.2 });
        this.io.observe(this.stageRef.nativeElement);
      }, doc);
    });
  }

  ngOnDestroy(): void {
    this.io?.disconnect();
    this.ctx?.revert();
  }
}
