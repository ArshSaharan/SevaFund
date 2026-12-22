import { ChangeDetectionStrategy, Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild, computed, effect, inject, signal, untracked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { Subscription } from 'rxjs';
import { CampaignService } from '../../services/campaign.service';
import { DonationCheckoutService, DonationDetails } from '../../services/donation-checkout.service';
import { DonationService } from '../../services/donation.service';
import { apiErrorMessage } from '../../errors/api-error';
import { AuthService } from '../../services/auth.service';
import { Campaign, CampaignAudit, CampaignDonation, CampaignUpdate } from '../../models/campaign.model';
import { RevealDirective } from '../../animation';
import { SmoothScrollService } from '../../services/smooth-scroll.service';
import { beneficiaryOf, blockedReason, categoryLabel, costLines, ownPhoto, placeOf, rupees } from '../../shared/campaign-format';
import { CostBreakdownComponent } from './cost-breakdown.component';
import { DonationFormComponent, RecordedDonation } from './donation-form.component';
import { DonationReceiptComponent } from './donation-receipt.component';
import { FundraiserHeaderComponent } from './fundraiser-header.component';
import { FundraiserProgressComponent } from './fundraiser-progress.component';
import { VerificationRecordComponent } from './verification-record.component';

/** One fundraiser: loads it and lays out its parts. Each part is its own component in this folder. */
@Component({
  selector: 'app-campaign-detail',
  imports: [
    CommonModule, RouterModule, RevealDirective, CostBreakdownComponent, DonationFormComponent, DonationReceiptComponent,
    FundraiserHeaderComponent, FundraiserProgressComponent, VerificationRecordComponent,
  ],
  template: `
    @if (loading()) {
      <p class="container state">Loading the fundraiser…</p>
    }

    @if (!loading() && !campaign()) {
      <div class="container state">
        @if (loadError()) {
          <h1>We couldn’t load this fundraiser</h1>
          <p role="alert">{{ loadError() }}</p>
          <button type="button" class="btn btn-primary mt-4" (click)="load()">Try again</button>
        } @else {
          <h1>We couldn’t find this fundraiser</h1>
          <p>It may have been removed, or the link may be wrong. If it’s yours and a moderator hasn’t approved it yet, sign in to see it.</p>
          <a routerLink="/campaigns" class="btn btn-primary mt-4">See all fundraisers</a>
        }
      </div>
    }

    @if (!loading() && campaign(); as c) {
      <app-fundraiser-header [campaign]="c"></app-fundraiser-header>
      <div class="container layout">
        <div class="story-col">
          <!-- Anything that should stop a donor comes first -->
          @if (blockedReason(); as reason) {
            <p class="notice warn" role="status"><strong>Donations are off.</strong> {{ reason }}</p>
          }
          @if (ownPhoto(c.cover_image_url); as src) {
            <img class="cover" [src]="src" [alt]="'Photo supplied by the organiser of ' + c.title" />
          }
          <dl class="record" appReveal="wipe">
            @if (beneficiaryOf(c); as name) {
              <div class="record-row"><dt>For</dt><dd>{{ name }}</dd></div>
            }
            @if (c.organizer_name) {
              <div class="record-row"><dt>Organiser</dt><dd>{{ c.organizer_name }}</dd></div>
            }
            <div class="record-row"><dt>Cause</dt><dd>{{ categoryLabel(c.category) }}</dd></div>
            @if (c.hospital_name) {
              <div class="record-row"><dt>Hospital</dt><dd>{{ c.hospital_name }}</dd></div>
            }
            @if (placeOf(c); as place) {
              <div class="record-row"><dt>Place</dt><dd>{{ place }}</dd></div>
            }
            @if (c.direct_hospital_transfer) {
              <div class="record-row"><dt>Payout</dt><dd>To the hospital’s bank account, as requested by the organiser</dd></div>
            }
            @if (c.created_at) {
              <div class="record-row"><dt>Started</dt><dd>{{ c.created_at | date: 'd MMMM y' }}</dd></div>
            }
            @if (c.deadline) {
              <div class="record-row"><dt>Closes</dt><dd>{{ c.deadline | date: 'd MMMM y' }}</dd></div>
            }
          </dl>
          <section aria-labelledby="story-title">
            <h2 id="story-title">In the organiser’s words</h2>
            <div class="story">@for (p of paragraphs(); track $index) {
              <p appReveal>{{ p }}</p>
            }</div>
          </section>
          <!-- Read from the organiser's own breakdown; left out when they did not give one -->
          @if (costs().length > 1) {
            <app-cost-breakdown [lines]="costs()"></app-cost-breakdown>
          }
          <app-verification-record [campaign]="c" [audit]="audit()"></app-verification-record>
          <section aria-labelledby="updates-title">
            <h2 id="updates-title">Updates from the organiser</h2>
            @if (!updates().length) {
              <p class="muted">No updates yet.</p>
            }
            @for (u of updates(); track u.id) {
              <article class="update" appReveal>
                <p class="when">{{ u.created_at | date: 'd MMMM y' }}</p>
                @if (u.title) {
                  <h3>{{ u.title }}</h3>
                }
                <p>{{ u.content }}</p>
                @if (ownPhoto(u.image_url); as src) {
                  <img [src]="src" alt="Photo supplied with this update" loading="lazy" />
                }
              </article>
            }
          </section>
          <section aria-labelledby="donors-title">
            <h2 id="donors-title">Donations</h2>
            @if (!donors().length) {
              <p class="muted">No donations yet.</p>
            }
            @if (donors().length) {
              <div class="table-wrap" tabindex="0" role="region" aria-label="Table of donations">
                <table class="table">
                  <thead><tr><th scope="col">Donor</th><th scope="col">Date</th><th scope="col" class="num">Amount</th></tr></thead>
                  <tbody>
                    @for (d of donors(); track d) {
                      <tr>
                        <td>
                          {{ d.donor_name || 'Anonymous Supporter' }}
                          @if (d.message || d.support_message) {
                            <span class="message">{{ d.message || d.support_message }}</span>
                          }
                        </td>
                        <td class="date">{{ d.created_at | date: 'd MMM y' }}</td>
                        <td class="num">{{ rupees(d.amount) }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
            @if (donors().length >= 20) {
              <p class="field-hint">Showing the 20 most recent.</p>
            }
          </section>
        </div>
        <aside class="give" #donatePanel tabindex="-1" aria-label="Donate">
          <div class="give-card">
            <app-fundraiser-progress [campaign]="c"></app-fundraiser-progress>
            @if (!donated() && !blockedReason()) {
              <app-donation-form [campaign]="c" [details]="details" (donated)="onDonated($event)"></app-donation-form>
            }
            @if (donated(); as d) {
              <app-donation-receipt [receipt]="d.receipt" [amount]="d.amount" [recipient]="c.beneficiary_name || c.title" (again)="donateAgain()"></app-donation-receipt>
            }
          </div>
          @if (!blockedReason()) {
            <div class="share">
              <button class="btn btn-outline btn-sm" type="button" (click)="shareWhatsApp(c)">Share on WhatsApp</button>
              <button class="btn btn-outline btn-sm" type="button" (click)="copyLink()">{{ copied() ? 'Link copied' : 'Copy link' }}</button>
              <span class="sr-only" role="status">{{ copied() ? 'Link copied' : '' }}</span>
            </div>
          }
        </aside>
      </div>
      <!-- On phones the form sits below the story, so keep a way to reach it -->
      @if (showDonateBar() && !blockedReason()) {
        <div class="give-bar">
          <p><strong>{{ rupees(c.current_amount) }}</strong> of {{ rupees(c.goal_amount) }}</p>
          <button class="btn btn-primary btn-sm" type="button" (click)="scrollToDonate()">Donate</button>
        </div>
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .state { min-height: 70vh; padding-block: calc(var(--navbar-height) + 72px) 64px; }
    .state h1 { font-size: clamp(2rem, 1.5rem + 2vw, 3rem); }
    .state h1 + p { margin-top: 12px; }
    .muted { color: var(--ink-3); }

    .layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 380px;
      gap: 40px clamp(32px, 5vw, 72px);
      align-items: start;
      padding-block: clamp(36px, 4vw, 64px) var(--section-y);
    }

    .story-col { display: grid; grid-template-columns: minmax(0, 1fr); gap: clamp(44px, 5vw, 72px); }
    .story-col h2 { margin-bottom: 14px; }
    .cover { width: 100%; max-height: 460px; object-fit: cover; border-radius: var(--radius-sm); }

    .story { max-width: 40em; color: var(--ink-2); }
    .story p { white-space: pre-line; overflow-wrap: anywhere; }
    .story p + p { margin-top: 1em; }

    .update + .update { margin-top: 24px; padding-top: 24px; border-top: 1px solid var(--line); }
    .update .when { font-size: 1rem; color: var(--ink-3); }
    .update h3 { margin-block: 2px 6px; }
    .update p:not(.when) { max-width: 40em; color: var(--ink-2); }
    .update img { max-width: 360px; margin-top: 12px; border-radius: var(--radius-sm); }

    .message { display: block; margin-top: 2px; color: var(--ink-3); }
    .date { white-space: nowrap; }

    /* Donation panel */
    .give-card { padding: 24px; border: 1px solid var(--line-strong); border-radius: var(--radius-lg); background: var(--surface); }

    .share { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 12px; }
    .share .btn { padding-inline: 8px; }

    .give-bar { display: none; }

    /* The donation stays beside the story when it fits on the screen */
    @media (min-width: 961px) and (min-height: 1000px) { .give { position: sticky; top: 100px; } }

    @keyframes settle { from { opacity: 0; transform: translateY(18px); } }
    .give-bar { animation: settle 0.45s var(--ease-out); }

    @media (max-width: 960px) {
      .layout { grid-template-columns: minmax(0, 1fr); }
      .give { max-width: 520px; width: 100%; }

      .give-bar {
        position: fixed;
        inset: auto 0 0;
        z-index: 90;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        padding: 10px var(--gutter) calc(10px + env(safe-area-inset-bottom, 0px));
        border-top: 1px solid var(--line);
        background: var(--paper);
        font-size: 1rem;
        font-variant-numeric: tabular-nums;
      }
    }

    @media print { .share, .give-bar { display: none; } }
  `],
})
export class CampaignDetailComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private campaignService = inject(CampaignService);
  private donationService = inject(DonationService);
  private checkout = inject(DonationCheckoutService);
  public authService = inject(AuthService);
  private titleService = inject(Title);
  private smoothScroll = inject(SmoothScrollService);
  private zone = inject(NgZone);

  campaign = signal<Campaign | null>(null);
  loading = signal(true);
  /** Set when loading failed for a reason other than the fundraiser not existing. */
  loadError = signal('');
  donors = signal<CampaignDonation[]>([]);
  updates = signal<CampaignUpdate[]>([]);

  /** What the donor has typed. It outlives the form, so it is still there after a donation. */
  details: DonationDetails = { amount: 500, name: '', email: '', phone: '', pan: '', message: '', isAnonymous: false };
  /** The donation the server has just recorded; while set, its receipt takes the form's place. */
  donated = signal<RecordedDonation | null>(null);

  donatePanel?: ElementRef<HTMLElement>;
  /** True while the donation form is still further down the page (drives the phone donate bar). */
  showDonateBar = signal(false);
  private panelObserver?: IntersectionObserver;
  private request?: Subscription;

  @ViewChild('donatePanel') set donatePanelRef(ref: ElementRef<HTMLElement> | undefined) {
    this.donatePanel = ref;
    this.panelObserver?.disconnect();
    if (!ref || typeof IntersectionObserver === 'undefined') return;
    this.zone.runOutsideAngular(() => {
      this.panelObserver = new IntersectionObserver(([entry]) => {
        const below = !entry.isIntersecting && entry.boundingClientRect.top > 0;
        if (below !== this.showDonateBar()) this.zone.run(() => this.showDonateBar.set(below));
      }, { threshold: 0.05 });
      this.panelObserver.observe(ref.nativeElement);
    });
  }

  copied = signal(false);
  audit = signal<CampaignAudit | null>(null);

  readonly rupees = rupees;
  readonly placeOf = placeOf;
  readonly beneficiaryOf = beneficiaryOf;
  readonly categoryLabel = categoryLabel;
  readonly ownPhoto = ownPhoto;

  /** Why this fundraiser cannot take donations, or null when it can. */
  readonly blockedReason = computed(() => {
    const c = this.campaign();
    return c && blockedReason(c);
  });

  readonly paragraphs = computed(() => (this.campaign()?.story || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean));
  readonly costs = computed(() => costLines(this.campaign()?.story));

  constructor() {
    // Until a moderator approves it, only its organiser and the moderators may see a fundraiser. So when someone signs
    // in or out, ask again, unless it is one that everybody can open.
    let person = this.authService.currentUser()?.id;
    effect(() => {
      const id = this.authService.currentUser()?.id;
      untracked(() => {
        if (id === person) return;
        person = id;
        const status = this.campaign()?.status;
        if (status !== 'ACTIVE' && status !== 'PAUSED' && status !== 'COMPLETED') this.load();
      });
    });
  }

  ngOnDestroy(): void {
    this.panelObserver?.disconnect();
  }

  scrollToDonate(): void {
    const panel = this.donatePanel?.nativeElement;
    if (!panel) return;
    this.smoothScroll.scrollTo(panel);
    panel.querySelector<HTMLElement>('.amounts button')?.focus({ preventScroll: true });
  }

  ngOnInit() {
    const user = this.authService.currentUser();
    if (user) {
      if (user.full_name) this.details.name = user.full_name;
      if (user.email) this.details.email = user.email;
      if (user.phone_number) this.details.phone = user.phone_number.replace('+91', '').trim();
    }

    this.load();
  }

  load() {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.loading.set(true);
      this.loadError.set('');
      this.request?.unsubscribe();       // an answer meant for someone who has since signed out
      this.request = this.campaignService.getCampaign(+id).subscribe({
        next: (c) => {
          this.campaign.set(c);
          this.loading.set(false);
          this.titleService.setTitle(`${c.title} · SevaFund`);
          this.loadDonors(+id);
          this.campaignService.getCampaignUpdates(+id).subscribe({
            next: (list) => {
              const merged = list?.length ? list : (c.updates ?? []);
              this.updates.set([...merged].sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at)));
            },
            error: () => this.updates.set(c.updates ?? []),
          });
          this.campaignService.getCampaignAudit(+id).subscribe({ next: (a) => this.audit.set(a), error: () => {} });
          if (!this.blockedReason()) this.checkout.warmUp();
        },
        error: (err) => {
          // 404: no such fundraiser. 422: the address isn't a number, so there can't be one.
          const missing = err?.status === 404 || err?.status === 422;
          this.campaign.set(null);
          this.titleService.setTitle(this.route.snapshot.title ?? 'SevaFund');
          this.loadError.set(missing ? '' : apiErrorMessage(err, 'Please try again.'));
          this.loading.set(false);
        }
      });
    }
  }

  loadDonors(id: number) {
    this.donationService.getCampaignDonations(id).subscribe({
      next: (res) => {
        const list = Array.isArray(res) ? res : (res.donations || res.items || []);
        this.donors.set(list);
      },
      error: () => {}
    });
  }

  /** The totals and the list follow at once, without asking the server again. */
  onDonated(gift: RecordedDonation) {
    this.donated.set(gift);
    this.campaign.update((c) => c && { ...c, current_amount: c.current_amount + gift.amount, donor_count: (c.donor_count || 0) + 1 });
    this.donors.update((list) => [gift.donation, ...list]);
  }

  donateAgain() {
    this.donated.set(null);
    this.donatePanel?.nativeElement.focus({ preventScroll: true });
  }

  shareWhatsApp(c: Campaign) {
    const url = window.location.href;
    const text = encodeURIComponent(`${c.title}\n${url}`);
    window.open(`https://wa.me/?text=${text}`, '_blank');
  }

  copyLink() {
    navigator.clipboard.writeText(window.location.href).then(() => {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    });
  }
}
