import { ChangeDetectionStrategy, Component, Input, inject } from '@angular/core';
import { DatePipe, DecimalPipe, SlicePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Campaign } from '../../models/campaign.model';
import { DonationsLedgerService } from './donations-ledger.service';
import { plain } from './plain-words';

/** Every recorded donation, searched on the server. Shows personal details, which the API gives to moderators only. */
@Component({
  selector: 'app-donations-table',
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink, SlicePipe],
  template: `
    <div class="donations-ledger-card card">
      <div class="ledger-header-row">
        <div>
          <h2>Donations</h2>
          <p class="card-subhead">Every recorded donation, with its payment reference.</p>
        </div>

        @if (!ledger.error() && ledger.summary(); as sum) {
          <div class="ledger-stats-cluster">
            <div class="cluster-stat">
              <span>Collected</span>
              <strong>₹{{ sum.total_amount_raised | number:'1.2-2' }}</strong>
            </div>
            <div class="cluster-stat highlight">
              <span>After Razorpay’s fee</span>
              <strong>₹{{ sum.total_net_amount | number:'1.2-2' }}</strong>
            </div>
            <div class="cluster-stat">
              <span>SevaFund’s fee</span>
              <strong>₹0</strong>
            </div>
          </div>
        }
      </div>

      <!-- Search & Filter Controls -->
      <div class="ledger-filter-controls">
        <div class="search-wrap">
          <input
            type="text"
            class="input search-input"
            placeholder="Search by donor, phone, PAN, reference or patient"
            aria-label="Search by donor, phone, PAN, reference or patient"
            [(ngModel)]="ledger.search"
            (input)="ledger.searchChanged()"
            />
        </div>
        <select class="input campaign-select" aria-label="Fundraiser" [(ngModel)]="ledger.campaignId" (change)="ledger.load()">
          <option [value]="0">All fundraisers</option>
          @for (camp of campaigns; track camp.id) {
            <option [value]="camp.id">
              #{{ camp.id }} - {{ camp.title | slice:0:35 }}…
            </option>
          }
        </select>
      </div>

      <p class="sr-only" role="status">{{ outcome() }}</p>
      @if (ledger.loading()) {
        <div class="loading-state">
          <p>Loading donations…</p>
        </div>
      }

      @if (!ledger.loading() && ledger.items().length > 0) {
        <div class="table-responsive" tabindex="0" role="region" aria-label="Donations">
          <table class="portal-table">
            <thead>
              <tr>
                <th scope="col">Date (UTC) and reference</th>
                <th scope="col">For</th>
                <th scope="col">Donor</th>
                <th scope="col">Amount</th>
                <th scope="col">Payment</th>
                <th scope="col">80G receipt</th>
              </tr>
            </thead>
            <tbody>
              @for (d of ledger.items(); track d.id) {
                <tr>
                  <td>
                    <div class="date-txt">{{ d.created_at | date:'d MMM y, h:mm a' }}</div>
                    <code class="ref-code">{{ d.transaction_ref }}</code>
                  </td>
                  <td>
                    <div class="patient-cell">
                      <strong>{{ d.beneficiary_name || 'Patient' }}</strong>
                      @if (d.hospital_name) {
                        <span class="hospital-sub">{{ d.hospital_name }}</span>
                      }
                      <a class="camp-link" [routerLink]="['/campaigns', d.campaign_id]">
                        #{{ d.campaign_id }}: {{ d.campaign_title | slice:0:30 }}…
                      </a>
                    </div>
                  </td>
                  <td>
                    <div class="donor-cell">
                      <div class="donor-title">
                        <strong>{{ d.donor_name }}</strong>
                        @if (d.is_anonymous) {
                          <span class="anon-pill">Anonymous</span>
                        }
                      </div>
                      @if (d.donor_email) {
                        <span class="contact-txt">{{ d.donor_email }}</span>
                      }
                      @if (d.donor_phone) {
                        <span class="contact-txt">{{ d.donor_phone }}</span>
                      }
                      @if (d.donor_pan) {
                        <span class="pan-txt">PAN: {{ d.donor_pan }}</span>
                      }
                    </div>
                  </td>
                  <td>
                    <div class="amount-cell">
                      <span class="amount-val">₹{{ d.amount | number:'1.2-2' }}</span>
                      <span class="net-val">Net: ₹{{ d.net_amount | number:'1.2-2' }}</span>
                    </div>
                  </td>
                  <td>
                    <span class="status-chip chip-success">{{ plain(d.payment_status) }}</span>
                    <span class="method-sub">{{ plain(d.payment_method) }}</span>
                  </td>
                  <td>
                    @if (d.tax_exemption_80g_number) {
                      <span class="tax-80g-chip">
                        {{ d.tax_exemption_80g_number }}
                      </span>
                    }
                    @if (!d.tax_exemption_80g_number) {
                      <span class="text-muted">-</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      @if (ledger.error()) {
        <p class="notice error" role="alert">{{ ledger.error() }}</p>
      }
      @if (!ledger.loading() && !ledger.error() && ledger.items().length === 0) {
        <div class="empty-state">
          <p>No donations match.</p>
        </div>
      }
    </div>
  `,
  styleUrl: './admin-panels.css',
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    .donations-ledger-card { padding: 22px; animation: settle 0.5s var(--ease-out) backwards; }
    .ledger-header-row { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 16px 32px; margin-bottom: 18px; }
    .ledger-stats-cluster { display: flex; flex-wrap: wrap; gap: 8px 32px; }
    .cluster-stat { display: grid; font-size: 1rem; color: var(--ink-3); }
    .cluster-stat strong { font-size: 1.125rem; color: var(--ink); font-variant-numeric: tabular-nums; }
    .ledger-filter-controls { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 18px; }
    .ledger-filter-controls .search-wrap { flex: 1 1 280px; }
    .campaign-select { flex: 0 1 300px; }

    .patient-cell, .donor-cell, .amount-cell { display: grid; }
    .hospital-sub, .contact-txt, .pan-txt, .net-val, .method-sub, .anon-pill { font-size: 0.9375rem; color: var(--ink-3); }
    .donor-title { display: flex; flex-wrap: wrap; gap: 0 8px; }
    .camp-link { color: var(--primary); text-decoration: underline; text-underline-offset: 3px; }
    .amount-val { font-weight: 600; color: var(--ink); }
    .amount-cell { font-variant-numeric: tabular-nums; }
    .method-sub { display: block; }
  `],
})
export class DonationsTableComponent {
  /** The choices in the "All fundraisers" filter. */
  @Input({ required: true }) campaigns: Campaign[] = [];
  readonly ledger = inject(DonationsLedgerService);
  readonly plain = plain;

  /** Read out by screen readers when a search has finished. An error is an alert already. */
  outcome(): string {
    if (this.ledger.loading() || this.ledger.error()) return '';
    const found = this.ledger.items().length;
    return found ? `${found} ${found === 1 ? 'donation' : 'donations'} listed` : 'No donations match.';
  }
}
