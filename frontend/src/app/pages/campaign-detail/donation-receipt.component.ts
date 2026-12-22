import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { NgIf } from '@angular/common';
import { DonationReceipt } from '../../models/campaign.model';
import { gatewayFee, rupees } from '../../shared/campaign-format';

/** Shown in place of the form once the server has recorded a donation. */
@Component({
  selector: 'app-donation-receipt',
  standalone: true,
  imports: [NgIf],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="receipt" role="status" #slip tabindex="-1">
      <h2>Thank you. Your donation is recorded.</h2>
      <p>Razorpay confirmed {{ rupees(amount) }} for {{ recipient }}.</p>
      <dl class="fees">
        <div><dt>Reference</dt><dd>{{ receipt.transaction_ref || receipt.transaction_id }}</dd></div>
        <div *ngIf="receipt.tax_exemption_80g_number as number"><dt>80G receipt no.</dt><dd>{{ number }}</dd></div>
        <div><dt>SevaFund’s fee</dt><dd>₹0</dd></div>
        <div><dt>Razorpay’s fee</dt><dd>−{{ rupees(gatewayFee(amount)) }}</dd></div>
        <div class="net"><dt>Goes to the fundraiser</dt><dd>{{ rupees(amount - gatewayFee(amount)) }}</dd></div>
      </dl>
      <button class="btn btn-outline btn-full" type="button" (click)="print()">Print this page</button>
      <button class="btn btn-ghost btn-full" type="button" (click)="again.emit()">Donate again</button>
    </div>
  `,
  styleUrl: './fees.css',
  styles: [`
    .receipt { display: grid; gap: 12px; margin-top: 20px; padding-top: 20px; border-top: 1px solid var(--line); animation: settle 0.7s var(--ease-out); }
    .receipt h2 { font-size: 1.25rem; }
    @keyframes settle { from { opacity: 0; transform: translateY(18px); } }
    @media print { .btn { display: none; } }
  `],
})
export class DonationReceiptComponent implements AfterViewInit {
  @ViewChild('slip') private slip!: ElementRef<HTMLElement>;
  @Input({ required: true }) receipt!: DonationReceipt;
  /** What was paid. Kept apart from the form's field, so editing one never changes the other. */
  @Input({ required: true }) amount = 0;
  @Input({ required: true }) recipient = '';
  @Output() readonly again = new EventEmitter<void>();

  /** The form and its button are gone; the keyboard and screen readers go on from here. */
  ngAfterViewInit(): void {
    this.slip.nativeElement.focus({ preventScroll: true });
  }

  readonly rupees = rupees;
  readonly gatewayFee = gatewayFee;

  print(): void {
    window.print();
  }
}
