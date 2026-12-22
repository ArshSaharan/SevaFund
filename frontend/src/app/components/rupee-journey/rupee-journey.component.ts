import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, NgZone, OnDestroy, ViewChild, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { gsap, reducedMotion } from '../../animation';
import { GATEWAY_RATE, gatewayFee, rupees } from '../../shared/campaign-format';
import { AmountFieldComponent } from '../amount-field/amount-field.component';
import { GuillocheComponent } from '../guilloche/guilloche.component';
import { MARK_HOOKS_PATH } from '../logo/brand-mark';

const TAU = Math.PI * 2;
/** Where the slice Razorpay keeps is cut: just above three o'clock, facing its label. */
const CUT = -0.42;

function polar(r: number, a: number): string {
  return `${(50 + r * Math.cos(a)).toFixed(3)} ${(50 + r * Math.sin(a)).toFixed(3)}`;
}

/** A pie wedge from angle a to angle b, clockwise. */
function wedge(r: number, a: number, b: number): string {
  return `M50 50L${polar(r, a)}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${polar(r, b)}Z`;
}

function arc(r: number, a: number, b: number): string {
  return `M${polar(r, a)}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${polar(r, b)}`;
}

/**
 * What happens to a donation, told as the page scrolls: the coin is paid, Razorpay's share is cut off
 * (drawn to its true size), the rest goes on the record, waits for review and is handed on, landing
 * in the logo it came from.
 *
 * The steps are an ordinary list and are all readable without the animation. Every claim here is
 * something the backend does; check app/routers/donations.py and payouts.py before editing them.
 */
@Component({
  selector: 'app-rupee-journey',
  standalone: true,
  imports: [AmountFieldComponent, RouterLink, GuillocheComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './rupee-journey.component.html',
  styleUrl: './rupee-journey.component.css',
})
export class RupeeJourneyComponent implements AfterViewInit, OnDestroy {
  @ViewChild('scene', { static: true }) private sceneRef!: ElementRef<HTMLElement>;
  /** The coin on the stage. The home page flies the logo's coin to this spot. */
  @ViewChild('coin', { static: true }) coinRef!: ElementRef<HTMLElement>;

  private zone = inject(NgZone);
  private ctx?: gsap.Context;

  readonly rupees = rupees;
  /** The two hooks of the logo, apart, so each can arrive from its own side. */
  readonly hookA = MARK_HOOKS_PATH.slice(0, MARK_HOOKS_PATH.indexOf('Z') + 1);
  readonly hookB = MARK_HOOKS_PATH.slice(MARK_HOOKS_PATH.indexOf('Z') + 1);
  readonly amount = signal(1000);
  readonly fee = computed(() => gatewayFee(this.amount()));
  readonly net = computed(() => this.amount() - this.fee());

  private readonly half = (GATEWAY_RATE * TAU) / 2;
  readonly body = wedge(50, CUT + this.half, CUT - this.half + TAU);
  readonly slice = wedge(50, CUT - this.half, CUT + this.half);
  readonly bodyRim = arc(44, CUT + this.half, CUT - this.half + TAU);
  readonly sliceRim = arc(44, CUT - this.half, CUT + this.half);

  setAmount(value: number | null): void {
    this.amount.set(Math.min(10_000_000, Math.max(0, Number(value) || 0)));
  }

  ngAfterViewInit(): void {
    if (reducedMotion()) return;
    const scene = this.sceneRef.nativeElement;
    scene.classList.add('live');
    this.zone.runOutsideAngular(() => {
      this.ctx = gsap.context(() => this.build(gsap.utils.selector(scene)), scene);
    });
  }

  /** One timeline, four beats of length 1. Each beat's change finishes early, leaving time to read. */
  private build(q: gsap.utils.SelectorFunc): void {
    const steps = q('.step');
    // Where the coin lands on the record, measured from the middle of the stage
    const toDot = (axis: 'Left' | 'Top') => () => {
      const dot = q('.dot')[0] as HTMLElement;
      const row = dot.parentElement!;
      const slip = row.parentElement!;
      const stage = slip.parentElement!;
      const size = axis === 'Left' ? 'Width' : 'Height';
      return slip[`offset${axis}`] + row[`offset${axis}`] + dot[`offset${axis}`] - stage[`client${size}`] / 2;
    };
    const tl = gsap.timeline({
      defaults: { ease: 'power2.inOut', duration: 0.4 },
      scrollTrigger: {
        trigger: this.sceneRef.nativeElement,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.4,
        invalidateOnRefresh: true,
        onUpdate: (st) => {
          const now = Math.min(3, Math.floor(st.progress * 4));
          steps.forEach((el: Element, i: number) => el.classList.toggle('now', i === now));
        },
      },
    });

    gsap.set(steps.slice(1), { opacity: 0, y: 40 });
    steps.forEach((el: Element, i: number) => {
      if (i > 0) tl.to(el, { opacity: 1, y: 0, duration: 0.24, ease: 'power2.out' }, i + 0.02);
      if (i < 3) tl.to(el, { opacity: 0, y: -40, duration: 0.18, ease: 'power2.in' }, i + 0.82);
    });
    tl.fromTo(q('.line i'), { scaleY: 0 }, { scaleY: 1, ease: 'none', duration: 4 }, 0);

    // 2. The slice comes away
    tl.to(q('.slice'), { x: 17 * Math.cos(CUT), y: 17 * Math.sin(CUT) }, 0.92)
      .to(q('.face-full'), { opacity: 0, duration: 0.15 }, 0.95)
      .fromTo(q('.face-net'), { opacity: 0 }, { opacity: 1, duration: 0.15 }, 1.1)
      .fromTo(q('.tag-fee'), { opacity: 0, x: -14 }, { opacity: 1, x: 0, duration: 0.25 }, 1.12)
      .fromTo(q('.tag-zero'), { opacity: 0, x: -14 }, { opacity: 1, x: 0, duration: 0.25 }, 1.22);

    // 3. The rest shrinks onto a line of the record
    tl.to(q('.tag'), { opacity: 0, duration: 0.15 }, 1.84)
      .to(q('.slice'), { opacity: 0, duration: 0.15 }, 1.84)
      .to(q('.face-net'), { opacity: 0, duration: 0.12 }, 1.88)
      .fromTo(q('.slip'), { clipPath: 'inset(0% 0% 100% 0%)', y: 30 }, { clipPath: 'inset(0% 0% 0% 0%)', y: 0, duration: 0.3, ease: 'power2.out' }, 2.1)
      .to(q('.coin'), { scale: 0.075, x: toDot('Left'), y: toDot('Top') }, 1.9)
      .fromTo(q('.slip-row'), { opacity: 0, x: 16 }, { opacity: 1, x: 0, duration: 0.2, stagger: 0.07, ease: 'power2.out' }, 2.18);

    // 4. Held, reviewed, handed on: the coin settles in the mark
    tl.to(q('.slip'), { clipPath: 'inset(0% 0% 100% 0%)', y: -30, duration: 0.3 }, 2.86)
      .fromTo(q('.whole'), { opacity: 0 }, { opacity: 1, duration: 0.1 }, 2.9)
      .to(q('.coin'), { scale: 0.274, x: 0, y: 0 }, 2.9)
      .fromTo(q('.held'), { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.25 }, 3.02)
      .to(q('.held'), { opacity: 0, scale: 1.15, duration: 0.14 }, 3.32)
      .fromTo(q('.hook-a'), { opacity: 0, x: 26, y: -16 }, { opacity: 1, x: 0, y: 0, duration: 0.35, ease: 'power3.out' }, 3.44)
      .fromTo(q('.hook-b'), { opacity: 0, x: -26, y: 16 }, { opacity: 1, x: 0, y: 0, duration: 0.35, ease: 'power3.out' }, 3.44)
      .to({}, { duration: 0.2 }, 3.8);
  }

  ngOnDestroy(): void {
    this.ctx?.revert();
  }
}
