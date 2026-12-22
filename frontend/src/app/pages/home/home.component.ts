import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Subscription, catchError, forkJoin, map, of } from 'rxjs';
import { CampaignService } from '../../services/campaign.service';
import { DonationService } from '../../services/donation.service';
import { Campaign } from '../../models/campaign.model';
import { CampaignPanelComponent } from '../../components/campaign-panel/campaign-panel.component';
import { CheckStoryComponent } from '../../components/check-story/check-story.component';
import { GuillocheComponent } from '../../components/guilloche/guilloche.component';
import { IconComponent } from '../../components/icon/icon.component';
import { LiquidMarkComponent } from '../../components/liquid-mark/liquid-mark.component';
import { RupeeJourneyComponent } from '../../components/rupee-journey/rupee-journey.component';
import { RevealDirective, ScrubTextDirective, SplitTextDirective, gsap, reducedMotion } from '../../animation';
import { rupees } from '../../shared/campaign-format';

const SHOWN = 4;
const LATEST_GIFTS = 6;

interface Gift {
  name: string;
  amount: number;
  at: string;
  campaign: string;
  campaignId: number;
}

@Component({
  selector: 'app-home',
  imports: [
    CommonModule, RouterLink, CampaignPanelComponent, CheckStoryComponent, GuillocheComponent, IconComponent, LiquidMarkComponent,
    RupeeJourneyComponent, RevealDirective, ScrubTextDirective, SplitTextDirective,
  ],
  templateUrl: './home.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './home.component.css',
})
export class HomeComponent implements OnInit, AfterViewInit, OnDestroy {
  private campaigns = inject(CampaignService);
  private donations = inject(DonationService);
  private zone = inject(NgZone);
  private subs = new Subscription();

  @ViewChild('hero', { static: true }) private heroRef!: ElementRef<HTMLElement>;
  @ViewChild('homeCoin', { static: true }) private homeCoinRef!: ElementRef<HTMLElement>;
  @ViewChild('traveller', { static: true }) private travellerRef!: ElementRef<HTMLElement>;
  @ViewChild('photo', { static: true }) private photoRef!: ElementRef<HTMLElement>;
  @ViewChild(RupeeJourneyComponent, { static: true }) private journey!: RupeeJourneyComponent;
  @ViewChild('journeyBox', { static: true, read: ElementRef }) private journeyBox!: ElementRef<HTMLElement>;

  readonly featured = signal<Campaign[]>([]);
  readonly total = signal(0);
  readonly state = signal<'loading' | 'ready' | 'empty' | 'error'>('loading');
  readonly gifts = signal<Gift[]>([]);
  readonly rupees = rupees;

  private motion?: gsap.MatchMedia;

  ngOnInit(): void {
    this.subs.add(
      this.campaigns.getListedCampaigns({ limit: SHOWN }).subscribe({
        next: (res) => {
          const list = res.campaigns || res.items || [];
          this.featured.set(list);
          this.total.set(res.total || list.length);
          this.state.set(list.length ? 'ready' : 'empty');
          this.loadGifts(list);
        },
        error: () => this.state.set('error'),
      }),
    );
  }

  ngAfterViewInit(): void {
    if (reducedMotion()) return;
    this.zone.runOutsideAngular(() => {
      const hero = this.heroRef.nativeElement;
      const homeCoin = this.homeCoinRef.nativeElement;

      this.motion = gsap.matchMedia();
      this.motion.add('all', () => {
        gsap.from(hero.querySelector('app-liquid-mark'), { opacity: 0, scale: 0.9, duration: 1.8, delay: 0.1 });
        gsap.from(homeCoin.firstElementChild, { scale: 0, duration: 1.1, delay: 0.85, ease: 'back.out(1.6)' });

        const photo = this.photoRef.nativeElement;
        gsap
          .timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: photo, start: 'top 95%', end: 'top 25%', scrub: 0.5 } })
          .fromTo(photo, { clipPath: 'inset(14% 12% 14% 12% round 16px)' }, { clipPath: 'inset(0% 0% 0% 0% round 16px)' }, 0)
          .fromTo(photo.firstElementChild, { scale: 1.22 }, { scale: 1 }, 0);
      });
      // Beside each other the logo and the stage share a column, so the coin has a clear way down.
      this.motion.add('(min-width: 861px)', () => this.flyCoin(homeCoin));
    });
  }

  /**
   * The coin leaves the logo and lands on the stage of the journey below. Both ends are read fresh
   * every frame, so nothing here depends on how tall the page is or when its content arrives.
   */
  private flyCoin(from: HTMLElement): () => void {
    const traveller = this.travellerRef.nativeElement;
    const to = this.journey.coinRef.nativeElement;
    const section = this.journeyBox.nativeElement;
    const place = gsap.quickSetter(traveller, 'css') as (vars: object) => void;
    const across = gsap.parseEase('power2.inOut');
    const grow = gsap.parseEase('power2.in');
    let last = -1;

    const update = () => {
      const top = section.getBoundingClientRect().top;
      const p = Math.min(1, Math.max(0, window.scrollY / Math.max(1, window.scrollY + top)));
      if (p === last && (p === 0 || p === 1)) return;
      last = p;
      const flying = p > 0 && p < 1;
      from.style.visibility = p > 0 ? 'hidden' : '';
      to.classList.toggle('waiting', p < 1);
      traveller.style.visibility = flying ? 'visible' : 'hidden';
      if (!flying) return;

      const a = from.getBoundingClientRect();
      const b = to.getBoundingClientRect();
      const bSize = b.width * (100 / 124); // the disc inside the coin's box
      const t = across(p);
      const mix = (m: number, n: number, k: number) => m + (n - m) * k;
      place({
        x: mix(a.left + a.width / 2, b.left + b.width / 2, t),
        y: mix(a.top + a.height / 2, b.top + b.height / 2, t),
        scale: mix(a.width, bSize, grow(p)) / 100,
      });
    };

    gsap.ticker.add(update);
    update();
    return () => {
      gsap.ticker.remove(update);
      from.style.visibility = '';
      traveller.style.visibility = 'hidden';
      to.classList.remove('waiting');
    };
  }

  /** The newest donations to the fundraisers on this page, from the donation ledger. */
  private loadGifts(list: Campaign[]): void {
    if (!list.length) return;
    const requests = list.map((c) =>
      this.donations.getCampaignDonations(c.id).pipe(
        map((res) => (Array.isArray(res) ? res : res?.donations || res?.items || [])),
        map((rows) => rows.map((d): Gift => ({ name: d.donor_name, amount: d.amount, at: d.created_at, campaign: c.title, campaignId: c.id }))),
        catchError(() => of([] as Gift[])),
      ),
    );
    this.subs.add(
      forkJoin(requests).subscribe((groups) =>
        this.gifts.set(groups.flat().sort((a, b) => +new Date(b.at) - +new Date(a.at)).slice(0, LATEST_GIFTS)),
      ),
    );
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
    this.motion?.revert();
  }
}
