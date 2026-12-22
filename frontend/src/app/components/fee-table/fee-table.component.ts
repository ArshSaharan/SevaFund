import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { gatewayFee, rupees } from '../../shared/campaign-format';

/** What is taken from a donation and what is left, line by line. The rates are the ones the backend records. */
@Component({
  selector: 'app-fee-table',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dl class="record">
      <div class="record-row amount"><dt>You pay</dt><dd>{{ rupees(amount) }}</dd></div>
      <div class="record-row amount"><dt>SevaFund’s fee</dt><dd>₹0</dd></div>
      <div class="record-row amount"><dt>Razorpay’s fee, 2% plus GST</dt><dd>−{{ rupees(fee) }}</dd></div>
      <div class="record-row amount total"><dt>Goes to the fundraiser</dt><dd>{{ rupees(amount - fee) }}</dd></div>
    </dl>
  `,
})
export class FeeTableComponent {
  @Input() amount = 0;
  readonly rupees = rupees;
  get fee(): number { return gatewayFee(this.amount); }
}
