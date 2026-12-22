import { ChangeDetectionStrategy, Component, OnInit, ViewChild, effect, inject, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { rupees } from '../../shared/campaign-format';
import { ActivityLogComponent } from './activity-log.component';
import { AdminQueueComponent } from './admin-queue.component';
import { DonationsLedgerService } from './donations-ledger.service';
import { DonationsTableComponent } from './donations-table.component';
import { ModerationQueueService } from './moderation-queue.service';

/**
 * The moderators' page: the totals and the tabs. What isAdmin() hides here is convenience; the API itself refuses every
 * request on this page from anyone who isn't a moderator.
 */
@Component({
  selector: 'app-admin',
  imports: [ActivityLogComponent, AdminQueueComponent, DonationsTableComponent],
  providers: [DonationsLedgerService, ModerationQueueService],
  template: `
    <div class="admin-page container">
      <!-- Admin Top Header -->
      <div class="admin-header-strip">
        <div>
          <h1 class="portal-heading">Moderation</h1>
          <p class="portal-desc">Decide on fundraisers, look up donations and see the log of past decisions.</p>
        </div>

      </div>

      <!-- Admin Portal Workspace -->
      @if (authService.isAdmin()) {
        <div class="portal-workspace">
          <!-- Moderation Stats Bar -->
          <div class="stats-overview-grid">
            <div class="metric-card card">
              <span class="m-val warning">{{ queue.withStatus('PENDING_VERIFICATION').length }}</span>
              <span class="m-lbl">Waiting for a decision</span>
            </div>
            <div class="metric-card card">
              <span class="m-val danger">{{ queue.withStatus('FLAGGED').length }}</span>
              <span class="m-lbl">Flagged by the checks</span>
            </div>
            <div class="metric-card card">
              <span class="m-val">{{ queue.campaigns().length }}</span>
              <span class="m-lbl">In the queue</span>
            </div>
            <button type="button" class="metric-card card" (click)="setTab('donations')">
              <span class="m-val">{{ rupees(ledger.summary()?.total_amount_raised || 0) }}</span>
              <span class="m-lbl">{{ ledger.summary()?.total_donations_count || 0 }} donations</span>
            </button>
          </div>
          <!-- Filter Tabs -->
          <div class="tabs-toolbar" role="group" aria-label="What to show">
            @for (tab of tabs; track tab) {
              <button
                class="filter-pill"
                type="button"
                [class.active]="activeTab === tab.value"
                [attr.aria-pressed]="activeTab === tab.value"
                (click)="setTab(tab.value)"
                >
                {{ tab.label }}
              </button>
            }
          </div>
          @if (activeTab === 'audit_logs') {
            <app-activity-log></app-activity-log>
          }
          @if (activeTab === 'donations') {
            <app-donations-table [campaigns]="queue.campaigns()"></app-donations-table>
          }
          @if (activeTab !== 'audit_logs' && activeTab !== 'donations') {
            <app-admin-queue [status]="activeTab"></app-admin-queue>
          }
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .admin-page { min-height: 80vh; padding-block: calc(var(--navbar-height) + 60px) var(--section-y); }
    .admin-page h1 { font-size: clamp(2.25rem, 1.8rem + 1.6vw, 3.25rem); }

    /* A working tool: content settles quickly and nothing waits for scrolling */
    @keyframes settle { from { opacity: 0; transform: translateY(12px); } }
    .stats-overview-grid > * { animation: settle 0.5s var(--ease-out) backwards; }
    .stats-overview-grid > :nth-child(2) { animation-delay: 0.05s; }
    .stats-overview-grid > :nth-child(3) { animation-delay: 0.1s; }
    .stats-overview-grid > :nth-child(4) { animation-delay: 0.15s; }
    .admin-header-strip { margin-bottom: 28px; }
    .portal-desc { margin-top: 6px; color: var(--ink-2); }

    .card { border: 1px solid var(--line); border-radius: var(--radius-md); background: var(--surface); }

    .stats-overview-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 24px; }
    .metric-card { display: grid; padding: 16px 18px; text-align: left; }
    button.metric-card { cursor: pointer; font: inherit; }
    button.metric-card:hover { border-color: var(--ink-3); }
    .m-val { font-size: 1.625rem; font-weight: 600; line-height: 1.2; font-variant-numeric: tabular-nums; }
    .m-lbl { font-size: 1rem; color: var(--ink-3); }

    .tabs-toolbar { display: flex; gap: 24px; margin-bottom: 24px; overflow-x: auto; border-bottom: 1px solid var(--line); }
    .filter-pill { min-height: 44px; border: 0; border-bottom: 3px solid transparent; background: none; font-size: 1.0625rem; color: var(--ink-3); white-space: nowrap; cursor: pointer; }
    .filter-pill:hover { color: var(--ink); }
    .filter-pill.active { border-bottom-color: var(--primary); font-weight: 600; color: var(--ink); }
  `],
})
export class AdminComponent implements OnInit {
  readonly authService = inject(AuthService);
  readonly queue = inject(ModerationQueueService);
  readonly ledger = inject(DonationsLedgerService);
  private router = inject(Router);

  /** There only while its tab is open. */
  @ViewChild(ActivityLogComponent) private log?: ActivityLogComponent;

  activeTab = 'all';
  tabs = [
    { label: 'All', value: 'all' },
    { label: 'Waiting', value: 'PENDING_VERIFICATION' },
    { label: 'Flagged', value: 'FLAGGED' },
    { label: 'Approved', value: 'ACTIVE' },
    { label: 'Rejected', value: 'REJECTED' },
    { label: 'Donations', value: 'donations' },
    { label: 'Decision log', value: 'audit_logs' }
  ];

  readonly rupees = rupees;

  constructor() {
    // Signed out, or the session ended: run the route again, and the guard shows the sign-in page instead.
    effect(() => {
      if (this.authService.isAdmin()) return;
      untracked(() => this.router.navigateByUrl(this.router.url, { onSameUrlNavigation: 'reload' }));
    });
  }

  ngOnInit(): void {
    if (!this.authService.isAdmin()) return;
    this.ledger.load();
    this.queue.load();
  }

  /** Pressing a tab always shows its latest data, even the tab that is already open. */
  setTab(tab: string): void {
    this.activeTab = tab;
    if (tab === 'donations') this.ledger.load();
    if (tab === 'audit_logs') this.log?.load(); // a log that is only now opening loads itself
  }
}
