import {
  AfterViewInit,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Subscription, catchError, forkJoin, map, of } from 'rxjs';
import { CampaignService } from '../../services/campaign.service';
import { DonationService } from '../../services/donation.service';
import { SmoothScrollService } from '../../services/smooth-scroll.service';
import { Campaign } from '../../models/campaign.model';
import { CampaignCardComponent } from '../../components/campaign-card/campaign-card.component';
import { AuditRow, JourneyVisualComponent } from '../../components/journey-visual/journey-visual.component';
import { TrustRingComponent } from '../../components/trust-ring/trust-ring.component';
import { CauseMosaicComponent, CauseTile } from '../../components/cause-mosaic/cause-mosaic.component';
import { LedgerGift, LedgerSlipComponent } from '../../components/ledger-slip/ledger-slip.component';
import { UnderHeaderDirective } from '../../components/navbar/under-header.directive';
import { MOTION, gsap, ScrollTrigger, isBrowser, prefersReducedMotion } from '../../animation';

/** The verifier's auto-approve threshold (AI_AUTO_APPROVE_SCORE_THRESHOLD on the backend). */
const VERIFIED_SCORE = 80;

/** How many gifts the ledger slip shows. */
const SLIP_ROWS = 5;

interface Totals {
  raisedLakh: number;
  donors: number;
}

interface FeedItem extends LedgerGift {
  /** When the gift was made (ms), for ordering */
  at: number;
}

interface LatestUpdate {
  title: string;
  content: string;
  image?: string;
  when: string;
  campaignId: number;
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    CampaignCardComponent,
    JourneyVisualComponent,
    TrustRingComponent,
    CauseMosaicComponent,
    LedgerSlipComponent,
    UnderHeaderDirective,
    ...MOTION,
  ],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
})
export class HomeComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('featuredSection', { static: true }) featuredRef!: ElementRef<HTMLElement>;
  @ViewChild('hero', { static: true }) heroRef!: ElementRef<HTMLElement>;
  @ViewChild('stage', { static: true }) stageRef!: ElementRef<HTMLElement>;

  private campaignService = inject(CampaignService);
  private donationService = inject(DonationService);
  private smoothScroll = inject(SmoothScrollService);
  private zone = inject(NgZone);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  featured = signal<Campaign[]>([]);
  featuredState = signal<'loading' | 'ready' | 'empty'>('loading');

  /** The live fundraiser shown beside the hero photograph. */
  readonly spotlight = computed(() => this.featured()[0] ?? null);

  /** Totals across every live fundraiser, straight from the API (a dash until they load). */
  readonly totals = signal<Totals | null>(null);

  /** Recent gifts across the featured fundraisers, newest first. */
  readonly feed = signal<FeedItem[]>([]);
  readonly latestUpdate = signal<LatestUpdate | null>(null);

  /** The three facts every visitor should leave the hero knowing. */
  readonly proofs = ['0% platform fee', 'Section 80G receipts', 'Paid to the hospital'];

  readonly causes: CauseTile[] = [
    {
      title: 'Medical treatment',
      blurb: 'Surgeries, transplants and cancer care, checked against hospital cost benchmarks.',
      icon: 'M12 5v14M5 12h14',
      image: '/assets/photos/doctor-portrait.jpg',
      focus: '50% 30%',
      link: '/campaigns',
      query: { category: 'MEDICAL' },
    },
    {
      title: 'Accident & ICU',
      blurb: 'Time-critical care, verified fast and settled straight to the hospital.',
      icon: 'M13 3 5 14h6l-1 7 8-11h-6l1-7z',
      image: '/assets/photos/hospital-room.jpg',
      focus: '50% 62%',
      link: '/campaigns',
      query: { category: 'EMERGENCY' },
    },
    {
      title: 'Education',
      blurb: 'Fees, books and devices for students who have earned their place.',
      icon: 'M3 6c3-1.5 6-1.5 9 1 3-2.5 6-2.5 9-1v12c-3-1.5-6-1.5-9 1-3-2.5-6-2.5-9-1zM12 7v13',
      image: '/assets/photos/students-classroom.jpg',
      focus: '50% 55%',
      link: '/campaigns',
      query: { category: 'EDUCATION' },
    },
    {
      title: 'Community',
      blurb: 'Wells, ramps and relief kits: work a whole neighbourhood can see.',
      icon: 'M9 7.5a3 3 0 1 0 6 0 3 3 0 1 0-6 0M3.5 15a3 3 0 1 0 6 0 3 3 0 1 0-6 0M14.5 15a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
      image: '/assets/photos/relief-distribution.jpg',
      focus: '50% 45%',
      link: '/campaigns',
      query: { category: 'COMMUNITY' },
    },
    {
      title: 'Animal rescue',
      blurb: 'Shelters, surgeries and feeding drives for animals with no one else.',
      icon: 'M12 12.5c2.6 0 5 2.7 4.7 5.1-.2 1.6-2.4 2-4.7 1.2-2.3.8-4.5.4-4.7-1.2-.3-2.4 2.1-5.1 4.7-5.1zM4.6 10.5a1.6 1.9 0 1 0 3.2 0 1.6 1.9 0 1 0-3.2 0M8.2 6.2a1.6 1.9 0 1 0 3.2 0 1.6 1.9 0 1 0-3.2 0M12.8 6.2a1.6 1.9 0 1 0 3.2 0 1.6 1.9 0 1 0-3.2 0M16.2 10.5a1.6 1.9 0 1 0 3.2 0 1.6 1.9 0 1 0-3.2 0',
      image: '/assets/photos/animals-rescue.jpg',
      focus: '40% 60%',
      link: '/campaigns',
      query: { category: 'ANIMALS' },
    },
  ];

  /** Example audit using the verifier's real weights: 0.30·92 + 0.25·84 + 0.25·100 + 0.20·80 ≈ 90. */
  readonly auditRows: AuditRow[] = [
    { label: 'Cost plausibility', weight: 30, value: 92 },
    { label: 'Specificity', weight: 25, value: 84 },
    { label: 'Red-flag screen', weight: 25, value: 100 },
    { label: 'Documentation', weight: 20, value: 80 },
  ];

  private ctx?: gsap.Context;
  private sub?: Subscription;
  private totalsSub?: Subscription;
  private feedSub?: Subscription;
  private destroyed = false;
  private unbindPointer?: () => void;

  ngOnInit(): void {
    this.sub = this.campaignService.getCampaigns(1, 3, undefined, undefined, 'trending', VERIFIED_SCORE).subscribe({
      next: (res) => {
        const list = res.campaigns || res.items || [];
        this.featured.set(list);
        this.featuredState.set(list.length ? 'ready' : 'empty');
        this.afterRender(() => this.revealFeatured());
        this.loadPulse(list);
      },
      error: () => {
        this.featuredState.set('empty');
        this.afterRender(() => this.smoothScroll.refresh());
      },
    });

    this.totalsSub = this.campaignService.getCampaigns(1, 100).subscribe({
      next: (res) => {
        const list = res.campaigns || res.items || [];
        if (!list.length) return;
        const raised = list.reduce((sum, c) => sum + (c.current_amount || 0), 0);
        const donors = list.reduce((sum, c) => sum + (c.donor_count || 0), 0);
        this.totals.set({ raisedLakh: Math.round(raised / 10_000) / 10, donors });
        this.afterRender(() => this.smoothScroll.refresh());
      },
    });
  }

  ngAfterViewInit(): void {
    if (!isBrowser) return;
    this.zone.runOutsideAngular(() => {
      this.ctx = gsap.context(() => {
        if (prefersReducedMotion()) return;
        const root = this.host.nativeElement;

        // The hero arrives once and then holds still: the kicker, the headline rising line by line
        // (appSplit), the lede, actions and proof; the arch wipes up out of its frame.
        gsap.from(root.querySelectorAll('.hero-copy .hero-in'), {
          autoAlpha: 0,
          y: 26,
          duration: 1,
          stagger: 0.1,
          delay: 0.3,
          ease: 'power3.out',
          clearProps: 'transform,opacity,visibility',
        });
        gsap.fromTo(
          root.querySelector('.stage-arch'),
          { clipPath: 'inset(100% 0% 0% 0%)' },
          { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.5, delay: 0.15, ease: 'expo.inOut', clearProps: 'clipPath' },
        );
        gsap.from(root.querySelector('.stage-arch img'), { scale: 1.18, duration: 2.2, delay: 0.15, ease: 'expo.out', clearProps: 'transform' });
        gsap.from(root.querySelectorAll('.stage-rings span'), {
          autoAlpha: 0,
          scale: 0.82,
          duration: 1.8,
          stagger: 0.12,
          delay: 0.4,
          ease: 'expo.out',
          clearProps: 'transform,opacity,visibility',
        });
        gsap.from(root.querySelectorAll('.ledger-item'), {
          autoAlpha: 0,
          y: 18,
          duration: 0.9,
          stagger: 0.08,
          delay: 0.9,
          ease: 'power3.out',
          clearProps: 'transform,opacity,visibility',
        });

        // As the hero scrolls away, the stage drifts slower than the copy.
        gsap.to(this.stageRef.nativeElement, {
          yPercent: 8,
          ease: 'none',
          scrollTrigger: { trigger: this.heroRef.nativeElement, start: 'top top', end: 'bottom top', scrub: true },
        });

        // The why band's metal mark rises in as the band arrives.
        gsap.from(root.querySelector('.why-emblem'), {
          autoAlpha: 0,
          y: 60,
          scale: 0.9,
          duration: 1.4,
          ease: 'expo.out',
          clearProps: 'transform,opacity,visibility',
          scrollTrigger: { trigger: root.querySelector('.why'), start: 'top 70%', once: true },
        });
      }, this.host.nativeElement);

      this.bindStageParallax();
    });
  }

  /**
   * The stage leans toward the pointer: each layer reads --px / --py (−0.5…0.5) and moves by its own depth,
   * using `translate` so it composes with the entrance transforms. Only for a mouse, only with motion allowed.
   */
  private bindStageParallax(): void {
    if (prefersReducedMotion() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const hero = this.heroRef.nativeElement;
    const stage = this.stageRef.nativeElement;
    const toX = gsap.quickTo(stage, '--px', { duration: 0.9, ease: 'power3.out' });
    const toY = gsap.quickTo(stage, '--py', { duration: 0.9, ease: 'power3.out' });

    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const r = hero.getBoundingClientRect();
      toX((e.clientX - r.left) / r.width - 0.5);
      toY((e.clientY - r.top) / r.height - 0.5);
    };
    const leave = () => {
      toX(0);
      toY(0);
    };
    hero.addEventListener('pointermove', move, { passive: true });
    hero.addEventListener('pointerleave', leave);
    this.unbindPointer = () => {
      hero.removeEventListener('pointermove', move);
      hero.removeEventListener('pointerleave', leave);
    };
  }

  /** Live causes rise in as they arrive; the hero's live cards settle onto the stage once data is in. */
  private revealFeatured(): void {
    if (!isBrowser || this.destroyed) return;

    if (!prefersReducedMotion()) {
      this.ctx?.add(() => {
        const floats = this.host.nativeElement.querySelectorAll('.float');
        gsap.from(floats, {
          autoAlpha: 0,
          y: 28,
          scale: 0.94,
          duration: 1.1,
          stagger: 0.14,
          delay: 0.7,
          ease: 'expo.out',
          clearProps: 'transform,opacity,visibility',
        });
        gsap.from(this.host.nativeElement.querySelector('.fund-bar span'), {
          scaleX: 0,
          duration: 1.6,
          delay: 1.2,
          ease: 'expo.out',
          clearProps: 'transform',
        });

        // Cards tip up into place, one after another.
        const cards = this.featuredRef.nativeElement.querySelectorAll('.featured-item');
        gsap.set(cards, { autoAlpha: 0, y: 70, rotationX: -14, transformPerspective: 1000, transformOrigin: '50% 100%' });
        ScrollTrigger.batch(cards, {
          start: 'top 92%',
          once: true,
          onEnter: (batch) =>
            gsap.to(batch, {
              autoAlpha: 1,
              y: 0,
              rotationX: 0,
              stagger: 0.14,
              duration: 1.1,
              ease: 'expo.out',
              clearProps: 'transform,opacity,visibility',
            }),
        });
      });
    }
    this.smoothScroll.refresh();
  }

  /** Gifts from the featured fundraisers, and the newest organiser update, for the ledger section. */
  private loadPulse(list: Campaign[]): void {
    if (!list.length) return;
    const tints = 5;
    const gifts$ = forkJoin(
      list.slice(0, 3).map((c) =>
        this.donationService.getCampaignDonations(c.id).pipe(
          map((res: any) => ({ c, ds: (Array.isArray(res) ? res : res?.donations || res?.items || []) as any[] })),
          catchError(() => of({ c, ds: [] as any[] })),
        ),
      ),
    );
    const spotlightId = list[0].id;
    const update$ = this.campaignService.getCampaignUpdates(spotlightId).pipe(catchError(() => of([])));

    this.feedSub = forkJoin([gifts$, update$]).subscribe(([groups, updateList]) => {
      const items: FeedItem[] = groups
        .flatMap(({ c, ds }) =>
          ds.map((d) => {
            const name: string = d.donor_name || 'A supporter';
            const at = new Date(d.created_at).getTime();
            const value = Math.round(d.amount);
            return {
              name,
              initial: name.trim()[0]?.toUpperCase() ?? 'S',
              amount: value.toLocaleString('en-IN'),
              value,
              campaign: c.title,
              message: d.support_message || undefined,
              when: this.ago(at),
              tint: 0,
              at,
            };
          }),
        )
        .sort((a, b) => b.at - a.at)
        .slice(0, SLIP_ROWS)
        .map((item, i) => ({ ...item, tint: i % tints }));
      this.feed.set(items);

      const updates = (updateList ?? []).slice().sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
      const u = updates[0];
      if (u) {
        this.latestUpdate.set({
          title: u.title || 'An update from the organiser',
          content: u.content.length > 170 ? u.content.slice(0, 170) + '…' : u.content,
          image: u.image_url || undefined,
          when: this.ago(new Date(u.created_at).getTime()),
          campaignId: spotlightId,
        });
      }
      this.afterRender(() => this.smoothScroll.refresh());
    });
  }

  /** "3 hours ago", "17 days ago" — coarse, like a ledger. */
  private ago(at: number): string {
    const s = Math.max(0, (Date.now() - at) / 1000);
    const units: [number, string][] = [[31536000, 'year'], [2592000, 'month'], [86400, 'day'], [3600, 'hour'], [60, 'minute']];
    for (const [secs, unit] of units) {
      const n = Math.floor(s / secs);
      if (n >= 1) return `${n} ${unit}${n > 1 ? 's' : ''} ago`;
    }
    return 'just now';
  }

  percent(c: Campaign): number {
    return c.goal_amount ? Math.min(100, Math.round((c.current_amount / c.goal_amount) * 100)) : 0;
  }

  trust(c: Campaign): number {
    return Math.round(c.ai_trust_score ?? c.authenticity_score ?? 0);
  }

  /** "Tata Memorial Hospital, Parel, Mumbai" → "Tata Memorial Hospital" */
  shortHospital(name: string): string {
    return name.split(',')[0].trim();
  }

  inr(amount: number): string {
    if (!amount) return '0';
    if (amount >= 10_000_000) return (amount / 10_000_000).toFixed(1) + 'Cr';
    if (amount >= 100_000) return (amount / 100_000).toFixed(1) + 'L';
    if (amount >= 1000) return (amount / 1000).toFixed(1) + 'K';
    return amount.toString();
  }

  /** Run after Angular has rendered the latest state, outside the zone. */
  private afterRender(fn: () => void): void {
    this.zone.runOutsideAngular(() => setTimeout(() => !this.destroyed && fn(), 0));
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.sub?.unsubscribe();
    this.totalsSub?.unsubscribe();
    this.feedSub?.unsubscribe();
    this.unbindPointer?.();
    this.ctx?.revert();
  }
}
