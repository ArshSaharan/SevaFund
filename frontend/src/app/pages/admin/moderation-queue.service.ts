import { Injectable, inject, signal } from '@angular/core';
import { apiErrorMessage } from '../../errors/api-error';
import { Campaign } from '../../models/campaign.model';
import { AuthService } from '../../services/auth.service';
import { CampaignService } from '../../services/campaign.service';
import { DonationsLedgerService } from './donations-ledger.service';

export type Decision = 'APPROVE' | 'REQUEST_MORE_INFO' | 'REJECT';

const DONE: Record<Decision, string> = {
  APPROVE: 'Approved.',
  REQUEST_MORE_INFO: 'Sent back for more information.',
  REJECT: 'Rejected.',
};

/** The fundraisers to decide on. The page provides it, so half-written reasons survive a change of tab. */
@Injectable()
export class ModerationQueueService {
  private campaignService = inject(CampaignService);
  private auth = inject(AuthService);
  private ledger = inject(DonationsLedgerService);

  /** Lowest score first. */
  readonly campaigns = signal<Campaign[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  /** By fundraiser: a decision is being saved, what was decided, and the reason being written. */
  readonly saving = signal<Record<number, boolean>>({});
  readonly decided = signal<Record<number, string>>({});
  notes: Record<number, string> = {};

  /** 'all', or one status. Fundraisers saved under the older name PENDING are waiting too. */
  withStatus(status: string): Campaign[] {
    if (status === 'all') return this.campaigns();
    return this.campaigns().filter((c) => c.status === status || (status === 'PENDING_VERIFICATION' && c.status === 'PENDING'));
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.campaignService.getAdminQueue().subscribe({
      next: (res) => {
        const list: Campaign[] = Array.isArray(res) ? res : (res.campaigns || res.items || []);
        this.campaigns.set([...list].sort((a, b) => (a.ai_trust_score ?? a.authenticity_score ?? 0) - (b.ai_trust_score ?? b.authenticity_score ?? 0)));
        this.loading.set(false);
      },
      error: (err) => {
        // 401 signs the moderator out centrally (error.interceptor.ts); 403 means the account is no longer a moderator.
        if (err?.status === 403) this.auth.endSession();
        this.error.set(apiErrorMessage(err, 'The queue could not be loaded.'));
        this.loading.set(false);
      },
    });
  }

  /** The server checks again that this person is a moderator, and writes the decision to the log. */
  decide(campaign: Campaign, decision: Decision): void {
    const { id } = campaign;
    this.saving.update((v) => ({ ...v, [id]: true }));
    this.campaignService.adminDecision(id, decision, this.notes[id] || `Admin decision: ${decision}`).subscribe({
      next: () => {
        this.decided.update((v) => ({ ...v, [id]: DONE[decision] }));
        this.saving.update((v) => ({ ...v, [id]: false }));
        // Long enough to read the confirmation before the list changes.
        setTimeout(() => {
          this.ledger.load();
          this.load();
        }, 1200);
      },
      error: (err) => {
        this.saving.update((v) => ({ ...v, [id]: false }));
        alert(apiErrorMessage(err, 'Your decision could not be saved. Please try again.'));
      },
    });
  }
}
