import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { CampaignService } from '../../services/campaign.service';
import { DonationService } from '../../services/donation.service';
import { AuthService } from '../../services/auth.service';
import { Campaign, AdminDonationItem, AdminDonationsSummary, AuditLogEntry } from '../../models/campaign.model';

import { categoryLabel, rupees } from '../../shared/campaign-format';
@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="admin-page container">
      <!-- Admin Top Header -->
      <div class="admin-header-strip">
        <div>
          <h1 class="portal-heading">Moderation</h1>
          <p class="portal-desc">Decide on fundraisers, look up donations and see the log of past decisions.</p>
        </div>

      </div>

      <!-- Auth Required Gate -->
      <div class="admin-gate-card card" *ngIf="!authService.isAdmin()">
        <h2>Moderator sign-in</h2>
        <p class="gate-desc">This area is for SevaFund moderators.</p>

        <form (ngSubmit)="loginAsAdmin()" class="gate-form">
          <div class="form-group">
            <label class="form-label" for="mod-email">Email</label>
            <input
              id="mod-email"
              type="email"
              class="input"
              [(ngModel)]="loginEmail"
              name="email"
              autocomplete="username"
              required
              placeholder="you@organisation.in"
            />
          </div>
          <div class="form-group mt-3">
            <label class="form-label" for="mod-password">Password</label>
            <input
              id="mod-password"
              type="password"
              class="input"
              [(ngModel)]="loginPassword"
              name="password"
              autocomplete="current-password"
              required
              placeholder="••••••••"
            />
          </div>
          <button type="submit" class="btn btn-primary btn-full mt-4" [disabled]="loginLoading()">
            {{ loginLoading() ? 'Signing in…' : 'Sign in' }}
          </button>
          <div class="notice error mt-3" role="alert" *ngIf="loginError()">{{ loginError() }}</div>
        </form>
      </div>

      <!-- Admin Portal Workspace -->
      <div *ngIf="authService.isAdmin()" class="portal-workspace">
        <!-- Moderation Stats Bar -->
        <div class="stats-overview-grid">
          <div class="metric-card card">
            <span class="m-val warning">{{ pendingCampaigns.length }}</span>
            <span class="m-lbl">Waiting for a decision</span>
          </div>
          <div class="metric-card card">
            <span class="m-val danger">{{ flaggedCampaigns.length }}</span>
            <span class="m-lbl">Flagged by the checks</span>
          </div>
          <div class="metric-card card">
            <span class="m-val">{{ allCampaigns().length }}</span>
            <span class="m-lbl">In the queue</span>
          </div>
          <button type="button" class="metric-card card" (click)="setTab('donations')">
            <span class="m-val">{{ rupees(donationSummary()?.total_amount_raised || 0) }}</span>
            <span class="m-lbl">{{ donationSummary()?.total_donations_count || 0 }} donations</span>
          </button>
        </div>

        <!-- Filter Tabs -->
        <div class="tabs-toolbar">
          <button
            class="filter-pill"
            *ngFor="let tab of tabs"
            [class.active]="activeTab === tab.value"
            (click)="setTab(tab.value)"
          >
            {{ tab.label }}
          </button>
        </div>

        <!-- Audit Logs View -->
        <div class="audit-trail-card card" *ngIf="activeTab === 'audit_logs'">
          <div class="card-header-row">
            <div>
              <h3>Decision log</h3>
              <p class="card-subhead">Every decision, with its time and reason.</p>
            </div>
          </div>

          <div class="loading-state" *ngIf="loadingAuditLogs()">
            <p>Loading the log…</p>
          </div>

          <div class="table-responsive" *ngIf="!loadingAuditLogs() && auditLogs().length > 0">
            <table class="portal-table">
              <thead>
                <tr>
                  <th>Time (UTC)</th>
                  <th>Fundraiser</th>
                  <th>Change</th>
                  <th>Note</th>
                  <th>IP address</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let log of auditLogs()">
                  <td>{{ log.created_at | date:'d MMM y, h:mm a' }}</td>
                  <td>#{{ log.target_id }}</td>
                  <td>{{ plain(log.previous_status) }} to <strong>{{ plain(log.new_status) }}</strong></td>
                  <td>{{ log.reason || '-' }}</td>
                  <td><code>{{ log.ip_address || 'not recorded' }}</code></td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="empty-state" *ngIf="!loadingAuditLogs() && auditLogs().length === 0">
            <p>No decisions yet.</p>
          </div>
        </div>

        <!-- Donations & Payment Ledger View -->
        <div class="donations-ledger-card card" *ngIf="activeTab === 'donations'">
          <div class="ledger-header-row">
            <div>
              <h3>Donations</h3>
              <p class="card-subhead">Every recorded donation, with its payment reference.</p>
            </div>

            <div class="ledger-stats-cluster" *ngIf="donationSummary() as sum">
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
          </div>

          <!-- Search & Filter Controls -->
          <div class="ledger-filter-controls">
            <div class="search-wrap">
              <input
                type="text"
                class="input search-input"
                placeholder="Search by donor, phone, PAN, reference or patient"
                [(ngModel)]="donationSearch"
                (input)="onSearchDonations()"
              />
            </div>
            <select class="input campaign-select" [(ngModel)]="selectedCampaignFilter" (change)="loadAdminDonations()">
              <option [value]="0">All fundraisers</option>
              <option *ngFor="let camp of allCampaigns()" [value]="camp.id">
                #{{ camp.id }} - {{ camp.title | slice:0:35 }}…
              </option>
            </select>
          </div>

          <div class="loading-state" *ngIf="loadingDonations()">
            <p>Loading donations…</p>
          </div>

          <div class="table-responsive" *ngIf="!loadingDonations() && adminDonations().length > 0">
            <table class="portal-table">
              <thead>
                <tr>
                  <th>Date (UTC) and reference</th>
                  <th>For</th>
                  <th>Donor</th>
                  <th>Amount</th>
                  <th>Payment</th>
                  <th>80G receipt</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let d of adminDonations()">
                  <td>
                    <div class="date-txt">{{ d.created_at | date:'d MMM y, h:mm a' }}</div>
                    <code class="ref-code">{{ d.transaction_ref }}</code>
                  </td>
                  <td>
                    <div class="patient-cell">
                      <strong>{{ d.beneficiary_name || 'Patient' }}</strong>
                      <span class="hospital-sub" *ngIf="d.hospital_name">{{ d.hospital_name }}</span>
                      <a class="camp-link" [routerLink]="['/campaigns', d.campaign_id]">
                        #{{ d.campaign_id }}: {{ d.campaign_title | slice:0:30 }}…
                      </a>
                    </div>
                  </td>
                  <td>
                    <div class="donor-cell">
                      <div class="donor-title">
                        <strong>{{ d.donor_name }}</strong>
                        <span class="anon-pill" *ngIf="d.is_anonymous">Anonymous</span>
                      </div>
                      <span class="contact-txt" *ngIf="d.donor_email">{{ d.donor_email }}</span>
                      <span class="contact-txt" *ngIf="d.donor_phone">{{ d.donor_phone }}</span>
                      <span class="pan-txt" *ngIf="d.donor_pan">PAN: {{ d.donor_pan }}</span>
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
                    <span class="tax-80g-chip" *ngIf="d.tax_exemption_80g_number">
                      {{ d.tax_exemption_80g_number }}
                    </span>
                    <span *ngIf="!d.tax_exemption_80g_number" class="text-muted">-</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="empty-state" *ngIf="!loadingDonations() && adminDonations().length === 0">
            <p>No donations match.</p>
          </div>
        </div>

        <!-- Campaign Moderation Queue View -->
        <div *ngIf="activeTab !== 'audit_logs' && activeTab !== 'donations'">
          <div class="loading-state" *ngIf="loading()">
            <p>Loading the queue…</p>
          </div>

          <div class="empty-state card" *ngIf="!loading() && filteredCampaigns().length === 0">
            <h3>Nothing here</h3>
            <p>There are no fundraisers in this list.</p>
          </div>

          <!-- Queue List -->
          <div class="queue-stack" *ngIf="!loading()">
            <div class="queue-card card" *ngFor="let c of filteredCampaigns()">
              <div class="queue-card-top">
                <div class="queue-primary-info">
                  <div class="queue-headline-row">
                    <h3>{{ c.title }}</h3>
                    <span class="status-chip" [ngClass]="'chip-' + (c.status || '').toLowerCase()">
                      {{ plain(c.status) }}
                    </span>
                  </div>

                  <div class="queue-meta-row">
                    <span>Cause: <strong>{{ categoryLabel(c.category) }}</strong></span>
                    <span>Place: <strong>{{ c.city }}, {{ c.state }}</strong></span>
                    <span *ngIf="c.hospital_name">Hospital: <strong>{{ c.hospital_name }}</strong></span>
                    <span>Goal: <strong>{{ rupees(c.goal_amount) }}</strong></span>
                  </div>

                  <p class="queue-excerpt">{{ c.short_description || c.subtitle || c.story }}</p>
                </div>

                <!-- AI Score Dial -->
                <div
                  class="score-ring"
                  [class.ring-green]="((c.ai_trust_score ?? c.authenticity_score) || 0) >= 80"
                  [class.ring-amber]="((c.ai_trust_score ?? c.authenticity_score) || 0) >= 50 && ((c.ai_trust_score ?? c.authenticity_score) || 0) < 80"
                  [class.ring-red]="((c.ai_trust_score ?? c.authenticity_score) || 0) < 50"
                >
                  <span class="ring-score">{{ (c.ai_trust_score ?? c.authenticity_score) !== undefined ? (c.ai_trust_score ?? c.authenticity_score) : '?' }}</span>
                  <span class="ring-lbl">Check score</span>
                </div>
              </div>

              <!-- AI Dimension Scores Breakdown -->
              <div class="ai-dims-bar" *ngIf="c.ai_dimension_scores">
                <div class="dim-pill-item" *ngFor="let dim of getDimensions(c)">
                  <span>{{ dim.label }}: <strong>{{ dim.value | number:'1.0-0' }}%</strong></span>
                </div>
              </div>

              <!-- Red Flags Alert -->
              <div class="red-flags-alert" *ngIf="c.ai_red_flags && c.ai_red_flags.length > 0">
                <div class="flag-line" *ngFor="let f of c.ai_red_flags">
                  {{ f }}
                </div>
              </div>

              <!-- Moderation Decision Action Bar -->
              <div class="decision-action-bar">
                <input
                  class="input decision-input"
                  [(ngModel)]="notes[c.id]"
                  placeholder="Reason for your decision (kept in the log)"
                />

                <div class="btn-group">
                  <a [routerLink]="['/campaigns', c.id]" class="btn btn-outline btn-sm">Open its page</a>

                  <button
                    class="btn btn-sm btn-primary"
                    (click)="decide(c, 'APPROVE')"
                    [disabled]="actionLoading()[c.id]"
                  >
                    Approve
                  </button>

                  <button
                    class="btn btn-sm btn-outline"
                    (click)="decide(c, 'REQUEST_MORE_INFO')"
                    [disabled]="actionLoading()[c.id]"
                  >
                    Ask for more
                  </button>

                  <button
                    class="btn btn-sm btn-reject"
                    (click)="decide(c, 'REJECT')"
                    [disabled]="actionLoading()[c.id]"
                  >
                    Reject
                  </button>
                </div>
              </div>

              <div class="decision-feedback mt-2" *ngIf="decisions()[c.id]">
                {{ decisions()[c.id] }}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .admin-page { min-height: 80vh; padding-block: calc(var(--navbar-height) + 60px) var(--section-y); }
    .admin-page h1 { font-size: clamp(2.25rem, 1.8rem + 1.6vw, 3.25rem); }

    /* A working tool: content settles quickly and nothing waits for scrolling */
    @keyframes settle { from { opacity: 0; transform: translateY(12px); } }
    .admin-gate-card, .stats-overview-grid > *, .queue-card, .audit-trail-card, .donations-ledger-card { animation: settle 0.5s var(--ease-out) backwards; }
    .stats-overview-grid > :nth-child(2) { animation-delay: 0.05s; }
    .stats-overview-grid > :nth-child(3) { animation-delay: 0.1s; }
    .stats-overview-grid > :nth-child(4) { animation-delay: 0.15s; }
    .admin-header-strip { margin-bottom: 28px; }
    .portal-desc { margin-top: 6px; color: var(--ink-2); }

    .card { border: 1px solid var(--line); border-radius: var(--radius-md); background: var(--surface); }
    .admin-gate-card { max-width: 440px; padding: 28px; }
    .gate-desc { margin-block: 6px 20px; color: var(--ink-3); }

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

    .audit-trail-card, .donations-ledger-card { padding: 22px; }
    .card-subhead { margin-top: 2px; font-size: 1rem; color: var(--ink-3); }
    .card-header-row, .ledger-header-row { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 16px 32px; margin-bottom: 18px; }
    .ledger-stats-cluster { display: flex; flex-wrap: wrap; gap: 8px 32px; }
    .cluster-stat { display: grid; font-size: 1rem; color: var(--ink-3); }
    .cluster-stat strong { font-size: 1.125rem; color: var(--ink); font-variant-numeric: tabular-nums; }
    .ledger-filter-controls { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 18px; }
    .ledger-filter-controls .search-wrap { flex: 1 1 280px; }
    .campaign-select { flex: 0 1 300px; }

    .table-responsive { overflow-x: auto; }
    .portal-table { width: 100%; font-size: 1rem; text-align: left; }
    .portal-table th { padding: 10px 16px 10px 0; border-bottom: 2px solid var(--ink); font-weight: 600; white-space: nowrap; }
    .portal-table td { padding: 12px 16px 12px 0; border-bottom: 1px solid var(--line); vertical-align: top; color: var(--ink-2); }
    .patient-cell, .donor-cell, .amount-cell { display: grid; }
    .hospital-sub, .contact-txt, .pan-txt, .net-val, .method-sub, .anon-pill { font-size: 0.9375rem; color: var(--ink-3); }
    .donor-title { display: flex; flex-wrap: wrap; gap: 0 8px; }
    .camp-link { color: var(--primary); text-decoration: underline; text-underline-offset: 3px; }
    .amount-val { font-weight: 600; color: var(--ink); }
    .amount-cell { font-variant-numeric: tabular-nums; }
    code { font-family: var(--font-mono); font-size: 0.875rem; overflow-wrap: anywhere; }
    .method-sub { display: block; }

    .status-chip { font-size: 1rem; font-weight: 600; color: var(--ink-2); }
    .chip-active, .chip-success { color: var(--leaf); }
    .chip-pending_verification, .chip-flagged { color: var(--warning); }
    .chip-rejected { color: var(--danger); }

    .queue-stack { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
    .queue-card { padding: 22px; }
    .queue-card-top { display: flex; justify-content: space-between; gap: 24px; }
    .queue-headline-row { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 16px; }
    .queue-meta-row { display: flex; flex-wrap: wrap; gap: 2px 20px; margin-block: 6px 8px; font-size: 1rem; color: var(--ink-3); }
    .queue-meta-row strong { font-weight: 400; color: var(--ink); }
    .queue-excerpt { max-width: 46em; color: var(--ink-2); }

    .score-ring { flex: none; text-align: right; }
    .ring-score { display: block; font-size: 1.75rem; font-weight: 600; line-height: 1.1; }
    .ring-lbl { font-size: 0.9375rem; color: var(--ink-3); white-space: nowrap; }
    .ring-green .ring-score { color: var(--leaf); }
    .ring-amber .ring-score { color: var(--warning); }
    .ring-red .ring-score { color: var(--danger); }

    .ai-dims-bar { display: flex; flex-wrap: wrap; gap: 4px 24px; margin-top: 14px; font-size: 1rem; color: var(--ink-3); }
    .red-flags-alert { margin-top: 14px; padding: 12px 16px; border: 1px solid var(--warning-border); border-radius: var(--radius-sm); background: var(--warning-light); font-size: 1rem; }

    .decision-action-bar { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 18px; padding-top: 18px; border-top: 1px solid var(--line-2); }
    .decision-input { flex: 1 1 300px; min-height: 40px; padding-block: 6px; font-size: 1rem; }
    .btn-group { display: flex; flex-wrap: wrap; gap: 8px; }
    .btn-reject { border-color: var(--danger); color: var(--danger); }
    .btn-reject:hover:not(:disabled) { background: var(--danger-light); }
    .decision-feedback { font-weight: 600; color: var(--leaf); }

    .loading-state, .empty-state { padding: 32px 22px; color: var(--ink-3); }
  `]
})
export class AdminComponent implements OnInit {
  private campaignService = inject(CampaignService);
  private donationService = inject(DonationService);
  private http = inject(HttpClient);
  public authService = inject(AuthService);

  allCampaigns = signal<Campaign[]>([]);
  loading = signal(false);
  actionLoading = signal<Record<number, boolean>>({});
  decisions = signal<Record<number, string>>({});
  notes: Record<number, string> = {};

  loginEmail = '';
  loginPassword = '';
  loginLoading = signal(false);
  loginError = signal('');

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

  auditLogs = signal<AuditLogEntry[]>([]);
  loadingAuditLogs = signal(false);

  adminDonations = signal<AdminDonationItem[]>([]);
  donationSummary = signal<AdminDonationsSummary | null>(null);
  loadingDonations = signal(false);
  donationSearch = '';
  selectedCampaignFilter = 0;

  get pendingCampaigns() {
    return this.allCampaigns().filter(c => c.status === 'PENDING' || c.status === 'PENDING_VERIFICATION');
  }
  get flaggedCampaigns() {
    return this.allCampaigns().filter(c => c.status === 'FLAGGED');
  }

  filteredCampaigns = signal<Campaign[]>([]);

  ngOnInit() {
    if (this.authService.isAdmin()) {
      this.loadAll();
    }
  }

  loginAsAdmin() {
    this.loginLoading.set(true);
    this.loginError.set('');
    this.authService.login(this.loginEmail, this.loginPassword).subscribe({
      next: () => {
        this.loginLoading.set(false);
        this.loadAll();
      },
      error: (err) => {
        this.loginLoading.set(false);
        this.loginError.set(err?.error?.detail || 'That email and password don’t match a moderator account.');
      }
    });
  }

  setTab(tabValue: string) {
    this.activeTab = tabValue;
    if (tabValue === 'audit_logs') {
      this.loadAuditLogs();
    } else if (tabValue === 'donations') {
      this.loadAdminDonations();
    } else {
      this.updateFilter();
    }
  }

  loadAdminDonations() {
    this.loadingDonations.set(true);
    this.donationService.getAdminDonations({
      campaign_id: this.selectedCampaignFilter > 0 ? this.selectedCampaignFilter : undefined,
      search: this.donationSearch.trim() || undefined
    }).subscribe({
      next: (res) => {
        this.adminDonations.set(res.items || []);
        this.donationSummary.set(res.summary);
        this.loadingDonations.set(false);
      },
      error: () => this.loadingDonations.set(false)
    });
  }

  onSearchDonations() {
    this.loadAdminDonations();
  }

  loadAuditLogs() {
    this.loadingAuditLogs.set(true);
    this.http.get<AuditLogEntry[]>(`${environment.apiUrl}/admin/audit-logs`).subscribe({
      next: (res) => {
        this.auditLogs.set(res || []);
        this.loadingAuditLogs.set(false);
      },
      error: () => this.loadingAuditLogs.set(false)
    });
  }

  loadAll() {
    this.loading.set(true);
    this.loadAdminDonations();
    this.campaignService.getAdminQueue().subscribe({
      next: (res) => {
        const list: Campaign[] = Array.isArray(res) ? res : (res.campaigns || res.items || []);
        const sorted = [...list].sort((a: Campaign, b: Campaign) =>
          ((a.ai_trust_score ?? a.authenticity_score ?? 0) - (b.ai_trust_score ?? b.authenticity_score ?? 0))
        );
        this.allCampaigns.set(sorted);
        this.updateFilter();
        this.loading.set(false);
      },
      error: (err) => {
        if (err?.status === 401 || err?.status === 403) {
          this.authService.logout();
        }
        this.loading.set(false);
      }
    });
  }

  updateFilter() {
    if (this.activeTab === 'all') {
      this.filteredCampaigns.set(this.allCampaigns());
    } else if (this.activeTab === 'PENDING_VERIFICATION') {
      this.filteredCampaigns.set(this.allCampaigns().filter(c => c.status === 'PENDING' || c.status === 'PENDING_VERIFICATION'));
    } else {
      this.filteredCampaigns.set(this.allCampaigns().filter(c => c.status === this.activeTab));
    }
  }

  decide(campaign: Campaign, decision: string) {
    this.actionLoading.update(v => ({ ...v, [campaign.id]: true }));
    const noteText = this.notes[campaign.id] || `Admin decision: ${decision}`;

    this.campaignService.adminDecision(campaign.id, decision, noteText).subscribe({
      next: () => {
        const done = decision === 'APPROVE' ? 'Approved.' : decision === 'REJECT' ? 'Rejected.' : 'Sent back for more information.';
        this.decisions.update(v => ({
          ...v,
          [campaign.id]: done
        }));
        this.actionLoading.update(v => ({ ...v, [campaign.id]: false }));
        setTimeout(() => this.loadAll(), 1200);
      },
      error: (err) => {
        this.actionLoading.update(v => ({ ...v, [campaign.id]: false }));
        alert(err?.error?.detail || 'Failed to submit decision.');
      }
    });
  }

  getDimensions(c: Campaign): { label: string; value: number }[] {
    const ds = c.ai_dimension_scores;
    if (!ds) return [];
    return [
      { label: 'Specificity',   value: ds.specificity_score   || 0 },
      { label: 'Benchmark Fit', value: ds.benchmark_score     || 0 },
      { label: 'Documentation', value: ds.documentation_score || 0 },
      { label: 'Urgency',       value: ds.urgency_score       || 0 },
    ];
  }

  readonly rupees = rupees;
  readonly categoryLabel = categoryLabel;

  /** Database codes in words a moderator would use. */
  plain(code?: string): string {
    const words: Record<string, string> = {
      ACTIVE: 'Approved', PENDING_VERIFICATION: 'Waiting', FLAGGED: 'Flagged', REJECTED: 'Rejected', PAUSED: 'Paused',
      COMPLETED: 'Completed', DRAFT: 'Draft', UPI: 'UPI', RAZORPAY: 'Razorpay', NETBANKING: 'Netbanking', CARD: 'Card',
    };
    return code ? words[code.toUpperCase()] ?? code : '';
  }
}
