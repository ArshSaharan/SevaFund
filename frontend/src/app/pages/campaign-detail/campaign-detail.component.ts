import { Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { CampaignService } from '../../services/campaign.service';
import { DonationService } from '../../services/donation.service';
import { apiErrorDetail, apiErrorMessage } from '../../errors/api-error';
import { AuthService } from '../../services/auth.service';
import { Campaign, CampaignAudit, CampaignDonation, CampaignUpdate, DonationReceipt } from '../../models/campaign.model';
import { PageHeadComponent } from '../../components/page-head/page-head.component';
import { CountUpDirective, FillDirective, RevealDirective } from '../../animation';
import { SmoothScrollService } from '../../services/smooth-scroll.service';
import { RazorpayCheckout, RazorpayOptions, loadRazorpayCheckout } from '../../services/razorpay-checkout';
import {
  LISTED_MIN_SCORE, beneficiaryOf, categoryLabel, documentLabel, gatewayFee, ownPhoto, percentRaised, placeOf, rupees, scoreOf, summaryOf,
} from '../../shared/campaign-format';

interface CostLine {
  label: string;
  amount: number;
}

const PAYMENTS_DOWN = 'Online payments are unavailable right now.';

@Component({
  selector: 'app-campaign-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PageHeadComponent, CountUpDirective, FillDirective, RevealDirective],
  template: `
    <p class="container state" *ngIf="loading()">Loading the fundraiser…</p>

    <div class="container state" *ngIf="!loading() && !campaign()">
      <ng-container *ngIf="loadError(); else missing">
        <h1>We couldn’t load this fundraiser</h1>
        <p role="alert">{{ loadError() }}</p>
        <button type="button" class="btn btn-primary mt-4" (click)="load()">Try again</button>
      </ng-container>
      <ng-template #missing>
        <h1>We couldn’t find this fundraiser</h1>
        <p>It may have been removed, or the link may be wrong.</p>
        <a routerLink="/campaigns" class="btn btn-primary mt-4">See all fundraisers</a>
      </ng-template>
    </div>

    <ng-container *ngIf="!loading() && campaign() as c">
      <app-page-head class="detail-head" [heading]="c.title" [weave]="3 + (c.id % 5)">
        <a before routerLink="/campaigns" class="text-link back">All fundraisers</a>
        <p class="lede" *ngIf="summaryOf(c) as text">{{ text }}</p>
      </app-page-head>

      <div class="container layout">
        <div class="story-col">
          <!-- Anything that should stop a donor comes first -->
          <p class="notice warn" role="status" *ngIf="blockedReason() as reason"><strong>Donations are off.</strong> {{ reason }}</p>

          <img *ngIf="ownPhoto(c.cover_image_url) as src" class="cover" [src]="src" [alt]="'Photo supplied by the organiser of ' + c.title" />

          <dl class="record" appReveal="wipe">
            <div class="record-row" *ngIf="beneficiaryOf(c) as name"><dt>For</dt><dd>{{ name }}</dd></div>
            <div class="record-row" *ngIf="c.organizer_name"><dt>Organiser</dt><dd>{{ c.organizer_name }}</dd></div>
            <div class="record-row"><dt>Cause</dt><dd>{{ categoryLabel(c.category) }}</dd></div>
            <div class="record-row" *ngIf="c.hospital_name"><dt>Hospital</dt><dd>{{ c.hospital_name }}</dd></div>
            <div class="record-row" *ngIf="placeOf(c) as place"><dt>Place</dt><dd>{{ place }}</dd></div>
            <div class="record-row" *ngIf="c.direct_hospital_transfer"><dt>Payout</dt><dd>To the hospital’s bank account, as requested by the organiser</dd></div>
            <div class="record-row" *ngIf="c.created_at"><dt>Started</dt><dd>{{ c.created_at | date: 'd MMMM y' }}</dd></div>
            <div class="record-row" *ngIf="c.deadline"><dt>Closes</dt><dd>{{ c.deadline | date: 'd MMMM y' }}</dd></div>
          </dl>

          <section aria-labelledby="story-title">
            <h2 id="story-title">In the organiser’s words</h2>
            <div class="story"><p *ngFor="let p of paragraphs()" appReveal>{{ p }}</p></div>
          </section>

          <!-- Read from the organiser's own breakdown; left out when they did not give one -->
          <section aria-labelledby="cost-title" *ngIf="costs().length > 1">
            <h2 id="cost-title">What the money is for</h2>
            <!-- The same figures as widths: each item's share of the total -->
            <div class="split-bar" aria-hidden="true">
              <span *ngFor="let line of costs(); let i = index" [style.flex-grow]="line.amount" [style.--i]="i"><i [appFill]="100" [fillDelay]="i * 0.25"></i></span>
            </div>
            <table class="table">
              <thead><tr><th scope="col">Item</th><th scope="col" class="num">Amount</th></tr></thead>
              <tbody>
                <tr *ngFor="let line of costs(); let i = index"><td><i class="key" [style.--i]="i"></i>{{ line.label }}</td><td class="num" [appCount]="line.amount"></td></tr>
                <tr class="sum"><td>Total</td><td class="num">{{ rupees(costTotal()) }}</td></tr>
              </tbody>
            </table>
            <p class="field-hint">These figures are the organiser’s.</p>
          </section>

          <section aria-labelledby="check-title">
            <h2 id="check-title">What was checked</h2>
            <dl class="record" appReveal="wipe">
              <div class="record-row">
                <dt>Moderator</dt>
                <dd [ngClass]="statusClass(c)">{{ statusText(c) }}</dd>
              </div>
              <div class="record-row" *ngIf="scoreOf(c) as score">
                <dt>Check score</dt>
                <dd>{{ score }} out of 100<ng-container *ngIf="c.ai_verified_at">, on {{ c.ai_verified_at | date: 'd MMMM y' }}</ng-container></dd>
              </div>
              <ng-container *ngIf="audit() as a">
                <div class="record-row"><dt>Cost is realistic</dt><dd class="score"><span>{{ a.dimensions.plausibility | number: '1.0-0' }} out of 100</span><i class="dial" aria-hidden="true"><b [appFill]="a.dimensions.plausibility"></b></i></dd></div>
                <div class="record-row"><dt>Specific details</dt><dd class="score"><span>{{ a.dimensions.specificity | number: '1.0-0' }} out of 100</span><i class="dial" aria-hidden="true"><b [appFill]="a.dimensions.specificity"></b></i></dd></div>
                <div class="record-row"><dt>No scam signs</dt><dd class="score"><span>{{ a.dimensions.red_flag_score | number: '1.0-0' }} out of 100</span><i class="dial" aria-hidden="true"><b [appFill]="a.dimensions.red_flag_score"></b></i></dd></div>
                <div class="record-row"><dt>Documents</dt><dd class="score"><span>{{ a.dimensions.documentation | number: '1.0-0' }} out of 100</span><i class="dial" aria-hidden="true"><b [appFill]="a.dimensions.documentation"></b></i></dd></div>
              </ng-container>
              <div class="record-row">
                <dt>Supplied</dt>
                <dd>
                  <ng-container *ngIf="!c.proof_documents?.length">No documents supplied</ng-container>
                  <ul *ngIf="c.proof_documents?.length"><li *ngFor="let d of c.proof_documents">{{ documentLabel(d.doc_type) }}</li></ul>
                </dd>
              </div>
            </dl>
            <p class="field-hint">
              Documents hold medical and identity details, so donors can’t open them here. The score is worked out by software;
              a moderator makes the decision. <a routerLink="/trust" class="text-link">How we check, and what we can’t check</a>
            </p>
          </section>

          <section aria-labelledby="updates-title">
            <h2 id="updates-title">Updates from the organiser</h2>
            <p class="muted" *ngIf="!updates().length">No updates yet.</p>
            <article class="update" *ngFor="let u of updates()" appReveal>
              <p class="when">{{ u.created_at | date: 'd MMMM y' }}</p>
              <h3 *ngIf="u.title">{{ u.title }}</h3>
              <p>{{ u.content }}</p>
              <img *ngIf="ownPhoto(u.image_url) as src" [src]="src" alt="Photo supplied with this update" loading="lazy" />
            </article>
          </section>

          <section aria-labelledby="donors-title">
            <h2 id="donors-title">Donations</h2>
            <p class="muted" *ngIf="!donors().length">No donations yet.</p>
            <div class="table-wrap" *ngIf="donors().length">
              <table class="table">
                <thead><tr><th scope="col">Donor</th><th scope="col">Date</th><th scope="col" class="num">Amount</th></tr></thead>
                <tbody>
                  <tr *ngFor="let d of donors()">
                    <td>
                      {{ d.donor_name || 'Anonymous Supporter' }}
                      <span class="message" *ngIf="d.message || d.support_message">{{ d.message || d.support_message }}</span>
                    </td>
                    <td class="date">{{ d.created_at | date: 'd MMM y' }}</td>
                    <td class="num">{{ rupees(d.amount) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p class="field-hint" *ngIf="donors().length >= 20">Showing the 20 most recent.</p>
          </section>
        </div>

        <aside class="give" #donatePanel aria-label="Donate">
          <div class="give-card">
            <p class="raised"><strong [appCount]="c.current_amount"></strong> raised</p>
            <div class="bar" role="progressbar" [attr.aria-valuenow]="percentRaised(c)" aria-valuemin="0" aria-valuemax="100" [attr.aria-label]="percentRaised(c) + '% of the goal raised'">
              <span [appFill]="percentRaised(c)"></span>
            </div>
            <p class="of">of {{ rupees(c.goal_amount) }}, from {{ c.donor_count || 0 }} {{ c.donor_count === 1 ? 'donor' : 'donors' }}</p>

            <form (ngSubmit)="submitDonation()" *ngIf="!donationSuccess() && !blockedReason()">
              <fieldset>
                <legend class="form-label">Amount</legend>
                <div class="amounts">
                  <button type="button" *ngFor="let amt of quickAmounts" [class.on]="donationAmount === amt" [attr.aria-pressed]="donationAmount === amt" (click)="donationAmount = amt">{{ rupees(amt) }}</button>
                </div>
                <label class="sr-only" for="give-amount">Another amount in rupees</label>
                <div class="amount-field">
                  <span aria-hidden="true">₹</span>
                  <input id="give-amount" type="number" inputmode="numeric" class="input" [(ngModel)]="donationAmount" name="amount" min="10" required />
                </div>
              </fieldset>

              <dl class="fees">
                <div><dt>SevaFund’s fee</dt><dd>₹0</dd></div>
                <div><dt>Razorpay’s fee, 2% plus GST</dt><dd>−{{ rupees(gatewayFee(donationAmount)) }}</dd></div>
                <div class="net"><dt>Goes to the fundraiser</dt><dd [appCount]="donationAmount - gatewayFee(donationAmount)"></dd></div>
              </dl>

              <div class="field">
                <label class="form-label" for="d-name">Your name <span>(optional)</span></label>
                <input id="d-name" type="text" class="input" [(ngModel)]="donorName" name="donor_name" autocomplete="name" />
              </div>
              <label class="check-line">
                <input type="checkbox" [(ngModel)]="isAnonymous" name="is_anonymous" />
                Hide my name on this page
              </label>
              <div class="field">
                <label class="form-label" for="d-email">Email <span>(optional)</span></label>
                <input id="d-email" type="email" class="input" [(ngModel)]="donorEmail" name="donor_email" autocomplete="email" />
              </div>
              <div class="field">
                <label class="form-label" for="d-phone">Mobile number <span>(optional)</span></label>
                <input id="d-phone" type="tel" class="input" [(ngModel)]="donorPhone" name="donor_phone" maxlength="10" autocomplete="tel-national" />
              </div>
              <div class="field" *ngIf="c.is_80g_tax_exempt">
                <label class="form-label" for="d-pan">PAN <span>(only for a Section 80G receipt)</span></label>
                <input id="d-pan" type="text" class="input pan" [(ngModel)]="donorPan" name="donor_pan" maxlength="10" autocomplete="off" />
                <span class="field-hint">The organiser has marked this fundraiser as eligible for 80G.</span>
              </div>
              <div class="field">
                <label class="form-label" for="d-msg">Message <span>(optional, shown on this page)</span></label>
                <textarea id="d-msg" class="input" [(ngModel)]="donorMessage" name="message" rows="2"></textarea>
              </div>

              <button type="submit" class="btn btn-primary btn-full" [disabled]="donating() || donationAmount < 10">
                {{ donating() ? 'Opening Razorpay…' : 'Donate ' + rupees(donationAmount) }}
              </button>
              <p class="field-hint">
                You pay in Razorpay’s window, by UPI, card or netbanking. SevaFund never sees your card or bank details.
              </p>
              <p class="notice error mt-3" role="alert" *ngIf="donationError()">{{ donationError() }}</p>
            </form>

            <div class="receipt" *ngIf="donationSuccess()" role="status">
              <h2>Thank you. Your donation is recorded.</h2>
              <p>Razorpay confirmed {{ rupees(paidAmount()) }} for {{ c.beneficiary_name || c.title }}.</p>
              <dl class="fees">
                <div><dt>Reference</dt><dd>{{ receipt()?.transaction_ref || receipt()?.transaction_id }}</dd></div>
                <div *ngIf="receipt()?.tax_exemption_80g_number"><dt>80G receipt no.</dt><dd>{{ receipt()?.tax_exemption_80g_number }}</dd></div>
                <div><dt>SevaFund’s fee</dt><dd>₹0</dd></div>
                <div><dt>Razorpay’s fee</dt><dd>−{{ rupees(gatewayFee(paidAmount())) }}</dd></div>
                <div class="net"><dt>Goes to the fundraiser</dt><dd>{{ rupees(paidAmount() - gatewayFee(paidAmount())) }}</dd></div>
              </dl>
              <button class="btn btn-outline btn-full" type="button" (click)="printReceipt()">Print this page</button>
              <button class="btn btn-ghost btn-full" type="button" (click)="donationSuccess.set(false)">Donate again</button>
            </div>
          </div>

          <div class="share" *ngIf="!blockedReason()">
            <button class="btn btn-outline btn-sm" type="button" (click)="shareWhatsApp(c)">Share on WhatsApp</button>
            <button class="btn btn-outline btn-sm" type="button" (click)="copyLink()">{{ copied() ? 'Link copied' : 'Copy link' }}</button>
          </div>
        </aside>
      </div>

      <!-- On phones the form sits below the story, so keep a way to reach it -->
      <div class="give-bar" *ngIf="showDonateBar() && !blockedReason()">
        <p><strong>{{ rupees(c.current_amount) }}</strong> of {{ rupees(c.goal_amount) }}</p>
        <button class="btn btn-primary btn-sm" type="button" (click)="scrollToDonate()">Donate</button>
      </div>
    </ng-container>
  `,
  styles: [`
    .state { min-height: 70vh; padding-block: calc(var(--navbar-height) + 72px) 64px; }
    .state h1 { font-size: clamp(2rem, 1.5rem + 2vw, 3rem); }
    .state h1 + p { margin-top: 12px; }
    .back { display: inline-block; margin-bottom: 20px; font-size: 1rem; }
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

    .sum td { border-bottom: 0; border-top: 2px solid var(--ink); font-weight: 600; color: var(--ink); }
    .record ul { list-style: none; }

    .update + .update { margin-top: 24px; padding-top: 24px; border-top: 1px solid var(--line); }
    .update .when { font-size: 1rem; color: var(--ink-3); }
    .update h3 { margin-block: 2px 6px; }
    .update p:not(.when) { max-width: 40em; color: var(--ink-2); }
    .update img { max-width: 360px; margin-top: 12px; border-radius: var(--radius-sm); }

    .message { display: block; margin-top: 2px; color: var(--ink-3); }
    .date { white-space: nowrap; }

    /* Donation panel */
    .give-card { padding: 24px; border: 1px solid var(--line-strong); border-radius: var(--radius-lg); background: var(--surface); }
    .raised strong { font-family: var(--font-display); font-size: 2.5rem; font-weight: 600; letter-spacing: -0.03em; line-height: 1; }
    .raised, .of { font-variant-numeric: tabular-nums; }
    .bar { margin-block: 10px 8px; }
    .of { font-size: 1rem; color: var(--ink-3); }

    form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; margin-top: 20px; padding-top: 20px; border-top: 1px solid var(--line); }
    form > .field-hint { margin-top: -6px; }
    fieldset { border: 0; min-width: 0; }
    .form-label span { font-weight: 400; color: var(--ink-3); }

    .amounts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 8px; }

    .amounts button {
      min-height: 44px;
      border: 1px solid var(--line-strong);
      border-radius: var(--radius-sm);
      background: var(--surface);
      font-size: 1rem;
      font-variant-numeric: tabular-nums;
      cursor: pointer;
      transition: border-color 0.2s ease, background-color 0.2s ease, transform 0.35s var(--ease-out);
    }

    .amounts button:active { transform: scale(0.95); transition-duration: 0.08s; }

    .amounts button:hover { border-color: var(--ink); }
    .amounts button.on { border-color: var(--primary); box-shadow: inset 0 0 0 1px var(--primary); background: var(--primary-light); font-weight: 600; }

    .amount-field { position: relative; }
    .amount-field span { position: absolute; top: 50%; left: 13px; translate: 0 -50%; color: var(--ink-3); }
    .amount-field .input { padding-left: 30px; font-variant-numeric: tabular-nums; }
    .pan { text-transform: uppercase; }

    .fees { font-size: 1rem; font-variant-numeric: tabular-nums; }
    .fees div { display: flex; justify-content: space-between; gap: 16px; padding-block: 5px; color: var(--ink-2); }
    .fees dd { text-align: right; overflow-wrap: anywhere; }
    .fees .net { margin-top: 4px; padding-top: 8px; border-top: 1px solid var(--ink); font-weight: 600; color: var(--ink); }

    .receipt { display: grid; gap: 12px; margin-top: 20px; padding-top: 20px; border-top: 1px solid var(--line); }
    .receipt h2 { font-size: 1.25rem; }

    .share { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 12px; }
    .share .btn { padding-inline: 8px; }

    .give-bar { display: none; }

    /* The donation stays beside the story when it fits on the screen */
    @media (min-width: 961px) and (min-height: 1000px) { .give { position: sticky; top: 100px; } }

    .split-bar { display: flex; gap: 3px; height: 28px; margin-bottom: 14px; }
    .split-bar span { min-width: 4px; }
    .split-bar i { display: block; height: 100%; border-radius: 4px; }
    .split-bar i, .key { background: color-mix(in oklab, var(--primary), var(--paper) calc(var(--i) * 26%)); }
    .key { display: inline-block; width: 11px; height: 11px; margin-right: 10px; border-radius: 3px; }

    .score { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 20px; }
    .dial { flex: 0 1 160px; height: 6px; border-radius: 3px; background: var(--line-2); }
    .dial b { display: block; height: 100%; border-radius: 3px; background: var(--primary); }

    @keyframes settle { from { opacity: 0; transform: translateY(18px); } }
    .receipt { animation: settle 0.7s var(--ease-out); }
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

    @media print { .give form, .share, .give-bar, .receipt .btn { display: none; } }
  `],
})
export class CampaignDetailComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private campaignService = inject(CampaignService);
  private donationService = inject(DonationService);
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

  donationAmount = 500;
  paymentMethod = 'RAZORPAY';
  upiId = '';
  donorName = '';
  donorEmail = '';
  donorPhone = '';
  donorMessage = '';
  donorPan = '';
  isAnonymous = false;

  donatePanel?: ElementRef<HTMLElement>;
  /** True while the donation form is still further down the page (drives the phone donate bar). */
  showDonateBar = signal(false);
  private panelObserver?: IntersectionObserver;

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
  donating = signal(false);
  donationSuccess = signal(false);
  donationError = signal('');
  receipt = signal<DonationReceipt | null>(null);
  copied = signal(false);

  quickAmounts = [300, 500, 1000, 2500, 5000, 10000];

  audit = signal<CampaignAudit | null>(null);
  /** The amount on the receipt, kept apart from the form's field so editing one never changes the other. */
  paidAmount = signal(0);

  readonly rupees = rupees;
  readonly gatewayFee = gatewayFee;
  readonly percentRaised = percentRaised;
  readonly scoreOf = scoreOf;
  readonly placeOf = placeOf;
  readonly summaryOf = summaryOf;
  readonly beneficiaryOf = beneficiaryOf;
  readonly categoryLabel = categoryLabel;
  readonly documentLabel = documentLabel;
  readonly ownPhoto = ownPhoto;

  /** Why this fundraiser cannot take donations, or null when it can. */
  readonly blockedReason = computed<string | null>(() => {
    const c = this.campaign();
    if (!c) return null;
    if (c.status === 'REJECTED') return 'A moderator rejected this fundraiser.';
    if (c.status === 'PAUSED') return 'This fundraiser is paused.';
    if (c.status === 'COMPLETED') return 'This fundraiser has closed.';
    if (c.status !== 'ACTIVE') return 'A moderator has not approved this fundraiser yet.';
    if (scoreOf(c) < LISTED_MIN_SCORE) return 'It scored too low on our checks to be listed. Please don’t send money to anyone named here.';
    return null;
  });

  readonly paragraphs = computed(() => (this.campaign()?.story || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean));

  /** Lines such as "- ₹7,50,000: Chemotherapy medications" from the organiser's story. */
  readonly costs = computed<CostLine[]>(() =>
    (this.campaign()?.story || '').split(/\r?\n/).flatMap((line) => {
      const m = line.match(/^\s*[-•*]\s*₹\s?([\d,]+(?:\.\d+)?)\s*[:\-–—]\s*(.+?)\s*$/);
      const amount = m ? Number(m[1].replace(/,/g, '')) : 0;
      return m && amount > 0 ? [{ label: m[2], amount }] : [];
    }),
  );
  readonly costTotal = computed(() => this.costs().reduce((sum, line) => sum + line.amount, 0));

  statusText(c: Campaign): string {
    switch (c.status) {
      case 'ACTIVE':
        return scoreOf(c) < LISTED_MIN_SCORE ? 'Not listed, because of its score' : 'Approved';
      case 'COMPLETED':
        return 'Approved';
      case 'PAUSED':
        return 'Paused';
      case 'REJECTED':
        return 'Rejected';
      case 'FLAGGED':
        return 'Held for a closer look';
      default:
        return 'Waiting for a decision';
    }
  }

  statusClass(c: Campaign): string {
    const text = this.statusText(c);
    return text === 'Approved' ? 'status-ok' : text === 'Rejected' ? 'status-bad' : 'status-warn';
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
      if (user.full_name) this.donorName = user.full_name;
      if (user.email) this.donorEmail = user.email;
      if (user.phone_number) this.donorPhone = user.phone_number.replace('+91', '').trim();
    }

    this.load();
  }

  load() {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.loading.set(true);
      this.loadError.set('');
      this.campaignService.getCampaign(+id).subscribe({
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
          if (!this.blockedReason()) loadRazorpayCheckout().catch(() => { /* retried when the donor presses Donate */ });
        },
        error: (err) => {
          // 404: no such fundraiser. 422: the address isn't a number, so there can't be one.
          const missing = err?.status === 404 || err?.status === 422;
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

  submitDonation() {
    const c = this.campaign();
    if (!c || this.blockedReason() || this.donationAmount < 10) return;
    this.donationError.set('');

    // UPI, cards and netbanking are all completed inside Razorpay Checkout. The server records the donation only
    // after it verifies the Razorpay payment (signature, order, amount and captured status).
    this.donating.set(true);
    loadRazorpayCheckout().then(
      (rzp) => this.zone.run(() => this.openCheckout(rzp, c)),
      () => this.zone.run(() => {
        this.donating.set(false);
        this.donationError.set('Online payment is unavailable right now (Razorpay Checkout could not load). No payment was taken.');
      }),
    );
  }

  private openCheckout(rzp: RazorpayCheckout, c: Campaign) {
    // The order is created for this amount; the same amount is sent when recording it (the server checks they match).
    const amount = this.donationAmount;
    this.donationService.createGatewayOrder(c.id, amount).subscribe({
      next: (order) => {
        const options: RazorpayOptions = {
          key: order.key_id,
          amount: order.amount,
          currency: order.currency,
          name: 'SevaFund',
          description: `Donation for ${c.beneficiary_name || c.title}`,
          order_id: order.order_id,
          prefill: {
            name: this.donorName || undefined,
            email: this.donorEmail || undefined,
            contact: this.donorPhone ? (this.donorPhone.startsWith('+91') ? this.donorPhone : `+91${this.donorPhone}`) : undefined
          },
          theme: { color: '#443AC0' },
          handler: (response) => this.zone.run(() => {
            if (!response?.razorpay_order_id || !response?.razorpay_payment_id || !response?.razorpay_signature) {
              this.donating.set(false);
              this.donationError.set('The payment could not be confirmed. If money was debited, it will be reconciled by Razorpay.');
              return;
            }
            this.completeDonation({
              gateway_order_id: response.razorpay_order_id,
              gateway_payment_id: response.razorpay_payment_id,
              gateway_signature: response.razorpay_signature
            }, amount);
          }),
          modal: {
            ondismiss: () => this.zone.run(() => this.donating.set(false))
          }
        };

        try {
          const rzpInstance = new rzp(options);
          rzpInstance.open();
        } catch {
          this.donating.set(false);
          this.donationError.set('Could not open Razorpay Checkout. No payment was taken.');
        }
      },
      error: (err) => {
        this.donating.set(false);
        this.donationError.set(`${apiErrorMessage(err, PAYMENTS_DOWN, PAYMENTS_DOWN)} No payment was taken.`);
      }
    });
  }

  completeDonation(gatewayData: { gateway_order_id: string; gateway_payment_id: string; gateway_signature: string },
                   amount: number = this.donationAmount) {
    const c = this.campaign();
    if (!c) return;

    this.donationService.donate(c.id, {
      amount: amount,
      payment_method: this.paymentMethod,
      upi_id: this.upiId || undefined,
      donor_name: this.donorName || 'Kind Supporter',
      donor_email: this.donorEmail || undefined,
      donor_phone: this.donorPhone || undefined,
      donor_pan: this.donorPan || undefined,
      message: this.donorMessage || undefined,
      support_message: this.donorMessage || undefined,
      is_anonymous: this.isAnonymous,
      gateway_order_id: gatewayData.gateway_order_id,
      gateway_payment_id: gatewayData.gateway_payment_id,
      gateway_signature: gatewayData.gateway_signature
    }).subscribe({
      next: (res) => {
        this.receipt.set(res);
        this.paidAmount.set(amount);
        this.donationSuccess.set(true);
        this.donating.set(false);

        this.campaign.update(camp => {
          if (!camp) return null;
          return {
            ...camp,
            current_amount: camp.current_amount + amount,
            donor_count: (camp.donor_count || 0) + 1
          };
        });

        const newDonor = {
          donor_name: this.isAnonymous ? 'Anonymous Supporter' : (this.donorName || 'Kind Supporter'),
          amount: amount,
          message: this.donorMessage,
          created_at: new Date().toISOString()
        };
        this.donors.update(prev => [newDonor, ...prev]);
      },
      error: (err) => {
        // The donor has already paid at this point, so never suggest paying again.
        const detail = apiErrorDetail(err);
        const reason = detail ? ` (${detail})` : '';
        this.donationError.set(`We could not confirm payment ${gatewayData.gateway_payment_id}${reason}. `
          + 'If money was debited, please do not pay again; share this payment ID with support so it can be reconciled.');
        this.donating.set(false);
      }
    });
  }

  printReceipt() {
    window.print();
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
