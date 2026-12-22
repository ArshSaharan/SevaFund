import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CountUpDirective } from '../../animation';
import { AmountFieldComponent } from '../../components/amount-field/amount-field.component';
import { KeepFocusDirective } from '../../components/dialog/keep-focus.directive';
import { Campaign } from '../../models/campaign.model';
import { DonationCheckoutService, DonationDetails, DonationOutcome, MIN_DONATION } from '../../services/donation-checkout.service';
import { gatewayFee, rupees } from '../../shared/campaign-format';

export type RecordedDonation = Extract<DonationOutcome, { kind: 'recorded' }>;

/**
 * The donation form. DonationCheckoutService does the paying; this shows how it went.
 * The page owns `details`, so what the donor typed is still there when they choose to give again.
 */
@Component({
  selector: 'app-donation-form',
  imports: [AmountFieldComponent, CountUpDirective, FormsModule, KeepFocusDirective],
  template: `
    <form (ngSubmit)="submit()">
      <fieldset>
        <legend class="form-label">Amount</legend>
        <div class="amounts">
          @for (amt of quickAmounts; track amt) {
            <button type="button" [class.on]="details.amount === amt" [attr.aria-pressed]="details.amount === amt" (click)="details.amount = amt">{{ rupees(amt) }}</button>
          }
        </div>
        <label class="sr-only" for="give-amount">Another amount in rupees</label>
        <app-amount-field fieldId="give-amount" [min]="minimum" [required]="true" [(amount)]="details.amount"></app-amount-field>
      </fieldset>

      <dl class="fees">
        <div><dt>SevaFund’s fee</dt><dd>₹0</dd></div>
        <div><dt>Razorpay’s fee, 2% plus GST</dt><dd>−{{ rupees(gatewayFee(details.amount)) }}</dd></div>
        <div class="net"><dt>Goes to the fundraiser</dt><dd [appCount]="details.amount - gatewayFee(details.amount)"></dd></div>
      </dl>

      <div class="field">
        <label class="form-label" for="d-name">Your name <span>(optional)</span></label>
        <input id="d-name" type="text" class="input" [(ngModel)]="details.name" name="donor_name" autocomplete="name" />
      </div>
      <label class="check-line">
        <input type="checkbox" [(ngModel)]="details.isAnonymous" name="is_anonymous" />
        Hide my name on this page
      </label>
      <div class="field">
        <label class="form-label" for="d-email">Email <span>(optional)</span></label>
        <input id="d-email" type="email" class="input" [(ngModel)]="details.email" name="donor_email" autocomplete="email" />
      </div>
      <div class="field">
        <label class="form-label" for="d-phone">Mobile number <span>(optional)</span></label>
        <input id="d-phone" type="tel" class="input" [(ngModel)]="details.phone" name="donor_phone" maxlength="10" autocomplete="tel-national" />
      </div>
      @if (campaign.is_80g_tax_exempt) {
        <div class="field">
          <label class="form-label" for="d-pan">PAN <span>(only for a Section 80G receipt)</span></label>
          <input id="d-pan" type="text" class="input pan" [(ngModel)]="details.pan" name="donor_pan" maxlength="10" autocomplete="off" />
          <span class="field-hint">The organiser has marked this fundraiser as eligible for 80G.</span>
        </div>
      }
      <div class="field">
        <label class="form-label" for="d-msg">Message <span>(optional, shown on this page)</span></label>
        <textarea id="d-msg" class="input" [(ngModel)]="details.message" name="message" rows="2"></textarea>
      </div>

      <button type="submit" class="btn btn-primary btn-full" appKeepFocus [disabled]="paying() || details.amount < minimum">
        {{ paying() ? 'Opening Razorpay…' : 'Donate ' + rupees(details.amount) }}
      </button>
      <p class="field-hint">
        You pay in Razorpay’s window, by UPI, card or netbanking. SevaFund never sees your card or bank details.
      </p>
      @if (error()) {
        <p class="notice error mt-3" role="alert">{{ error() }}</p>
      }
    </form>
  `,
  styleUrl: './fees.css',
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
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

    .pan { text-transform: uppercase; }

    @media print { form { display: none; } }
  `],
})
export class DonationFormComponent {
  @Input({ required: true }) campaign!: Campaign;
  @Input({ required: true }) details!: DonationDetails;
  @Output() readonly donated = new EventEmitter<RecordedDonation>();

  private checkout = inject(DonationCheckoutService);

  readonly quickAmounts = [300, 500, 1000, 2500, 5000, 10000];
  readonly minimum = MIN_DONATION;
  readonly paying = signal(false);
  readonly error = signal('');
  readonly rupees = rupees;
  readonly gatewayFee = gatewayFee;

  submit(): void {
    if (this.details.amount < this.minimum) return;
    this.error.set('');
    this.paying.set(true);
    this.checkout.donate(this.campaign, this.details).subscribe((outcome) => {
      this.paying.set(false);
      if (outcome.kind === 'failed') this.error.set(outcome.message);
      if (outcome.kind === 'recorded') this.donated.emit(outcome);
    });
  }
}
