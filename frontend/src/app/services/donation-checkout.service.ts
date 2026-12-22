import { Injectable, NgZone, inject } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { apiErrorDetail, apiErrorMessage } from '../errors/api-error';
import { Campaign, CampaignDonation, DonationReceipt } from '../models/campaign.model';
import { DonationService } from './donation.service';
import { RazorpayCheckout, RazorpayPayment, loadRazorpayCheckout } from './razorpay-checkout';

/** What the donor fills in. */
export interface DonationDetails {
  amount: number;
  name: string;
  email: string;
  phone: string;
  /** Sent to the server with the donation and kept nowhere in this browser. */
  pan: string;
  message: string;
  isAnonymous: boolean;
}

export type DonationOutcome =
  | { kind: 'recorded'; amount: number; receipt: DonationReceipt; donation: CampaignDonation }
  | { kind: 'closed' }
  | { kind: 'failed'; message: string };

/** The smallest donation, in rupees. */
export const MIN_DONATION = 10;

const PAYMENTS_DOWN = 'Online payments are unavailable right now.';

/**
 * One donation from start to finish: an order from our server, payment in Razorpay's window, then our server checks the
 * payment (signature, order, amount, captured) and records it. Nothing here decides that a payment is good.
 */
@Injectable({ providedIn: 'root' })
export class DonationCheckoutService {
  private donations = inject(DonationService);
  private zone = inject(NgZone);

  /** Fetches Razorpay early, so its window opens at once. A failure is tried again when the donor presses Donate. */
  warmUp(): void {
    loadRazorpayCheckout().catch(() => undefined);
  }

  /**
   * Starts straight away and keeps going whoever is listening: a donor who leaves the page after paying must still have
   * the payment recorded. It can report more than once, because a payment can still succeed after its window was closed.
   */
  donate(campaign: Campaign, details: DonationDetails): Observable<DonationOutcome> {
    const outcome = new Subject<DonationOutcome>();
    // A copy, so what is recorded is what was paid for, even if the form changes meanwhile.
    const gift = { ...details };
    loadRazorpayCheckout().then(
      (razorpay) => this.zone.run(() => this.createOrder(razorpay, campaign, gift, outcome)),
      () => this.zone.run(() => fail(outcome, 'Online payment is unavailable right now (Razorpay Checkout could not load). No payment was taken.')),
    );
    return outcome.asObservable();
  }

  private createOrder(razorpay: RazorpayCheckout, campaign: Campaign, gift: DonationDetails, outcome: Subject<DonationOutcome>): void {
    this.donations.createGatewayOrder(campaign.id, gift.amount).subscribe({
      next: (order) => {
        try {
          new razorpay({
            key: order.key_id,
            amount: order.amount,
            currency: order.currency,
            name: 'SevaFund',
            description: `Donation for ${campaign.beneficiary_name || campaign.title}`,
            order_id: order.order_id,
            prefill: { name: gift.name || undefined, email: gift.email || undefined, contact: indianNumber(gift.phone) },
            theme: { color: '#443AC0' },
            handler: (payment) => this.zone.run(() => this.record(campaign, gift, payment, outcome)),
            modal: { ondismiss: () => this.zone.run(() => outcome.next({ kind: 'closed' })) },
          }).open();
        } catch {
          fail(outcome, 'Could not open Razorpay Checkout. No payment was taken.');
        }
      },
      error: (err) => fail(outcome, `${apiErrorMessage(err, PAYMENTS_DOWN, PAYMENTS_DOWN)} No payment was taken.`),
    });
  }

  private record(campaign: Campaign, gift: DonationDetails, payment: RazorpayPayment | undefined, outcome: Subject<DonationOutcome>): void {
    if (!payment?.razorpay_order_id || !payment.razorpay_payment_id || !payment.razorpay_signature) {
      fail(outcome, 'The payment could not be confirmed. If money was debited, it will be reconciled by Razorpay.');
      return;
    }
    const donorName = gift.name || 'Kind Supporter';
    this.donations.donate(campaign.id, {
      amount: gift.amount,
      payment_method: 'RAZORPAY',
      donor_name: donorName,
      donor_email: gift.email || undefined,
      donor_phone: gift.phone || undefined,
      donor_pan: gift.pan || undefined,
      message: gift.message || undefined,
      support_message: gift.message || undefined,
      is_anonymous: gift.isAnonymous,
      gateway_order_id: payment.razorpay_order_id,
      gateway_payment_id: payment.razorpay_payment_id,
      gateway_signature: payment.razorpay_signature,
    }).subscribe({
      next: (receipt) => outcome.next({
        kind: 'recorded',
        amount: gift.amount,
        receipt,
        donation: {
          donor_name: gift.isAnonymous ? 'Anonymous Supporter' : donorName,
          amount: gift.amount,
          message: gift.message,
          created_at: new Date().toISOString(),
        },
      }),
      error: (err) => {
        // The donor has already paid at this point, so never suggest paying again.
        const detail = apiErrorDetail(err);
        fail(outcome, `We could not confirm payment ${payment.razorpay_payment_id}${detail ? ` (${detail})` : ''}. `
          + 'If money was debited, please do not pay again; share this payment ID with support so it can be reconciled.');
      },
    });
  }
}

function fail(outcome: Subject<DonationOutcome>, message: string): void {
  outcome.next({ kind: 'failed', message });
}

function indianNumber(phone: string): string | undefined {
  if (!phone) return undefined;
  return phone.startsWith('+91') ? phone : `+91${phone}`;
}
