import { Injectable, inject, signal } from '@angular/core';
import { apiErrorMessage } from '../../errors/api-error';
import { AdminDonationItem, AdminDonationsSummary } from '../../models/campaign.model';
import { DonationService } from '../../services/donation.service';

/** The donations a moderator is looking at. The page provides it, so the search survives a change of tab. */
@Injectable()
export class DonationsLedgerService {
  private donations = inject(DonationService);

  readonly items = signal<AdminDonationItem[]>([]);
  readonly summary = signal<AdminDonationsSummary | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  search = '';
  /** 0 means every fundraiser. */
  campaignId = 0;

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.donations.getAdminDonations({
      campaign_id: this.campaignId > 0 ? this.campaignId : undefined,
      search: this.search.trim() || undefined,
    }).subscribe({
      next: (res) => {
        this.items.set(res.items || []);
        this.summary.set(res.summary);
        this.loading.set(false);
      },
      error: (err) => {
        this.items.set([]);
        this.error.set(apiErrorMessage(err, 'The donations could not be loaded.'));
        this.loading.set(false);
      },
    });
  }
}
