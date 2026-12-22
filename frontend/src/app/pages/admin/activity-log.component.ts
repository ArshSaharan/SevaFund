import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { apiErrorMessage } from '../../errors/api-error';
import { AuditLogEntry } from '../../models/campaign.model';
import { CampaignService } from '../../services/campaign.service';
import { plain } from './plain-words';

/** Every past decision, newest first as the server sends them. Reads the log each time it is opened. */
@Component({
  selector: 'app-activity-log',
  imports: [DatePipe],
  template: `
    <div class="audit-trail-card card">
      <div class="card-header-row">
        <div>
          <h2>Decision log</h2>
          <p class="card-subhead">Every decision, with its time and reason.</p>
        </div>
      </div>

      @if (loading()) {
        <div class="loading-state" role="status">
          <p>Loading the log…</p>
        </div>
      }

      @if (!loading() && entries().length > 0) {
        <div class="table-responsive" tabindex="0" role="region" aria-label="Decision log">
          <table class="portal-table">
            <thead>
              <tr>
                <th scope="col">Time (UTC)</th>
                <th scope="col">Fundraiser</th>
                <th scope="col">Change</th>
                <th scope="col">Note</th>
                <th scope="col">IP address</th>
              </tr>
            </thead>
            <tbody>
              @for (log of entries(); track log.id) {
                <tr>
                  <td>{{ log.created_at | date:'d MMM y, h:mm a' }}</td>
                  <td>#{{ log.target_id }}</td>
                  <td>{{ plain(log.previous_status) }} to <strong>{{ plain(log.new_status) }}</strong></td>
                  <td>{{ log.reason || '-' }}</td>
                  <td><code>{{ log.ip_address || 'not recorded' }}</code></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      @if (error()) {
        <p class="notice error" role="alert">{{ error() }}</p>
      }
      @if (!loading() && !error() && entries().length === 0) {
        <div class="empty-state">
          <p>No decisions yet.</p>
        </div>
      }
    </div>
  `,
  styleUrl: './admin-panels.css',
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    .audit-trail-card { padding: 22px; animation: settle 0.5s var(--ease-out) backwards; }
    .card-header-row { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 16px 32px; margin-bottom: 18px; }
  `],
})
export class ActivityLogComponent implements OnInit {
  private campaigns = inject(CampaignService);

  readonly entries = signal<AuditLogEntry[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly plain = plain;

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.campaigns.getAuditLogs().subscribe({
      next: (res) => {
        this.entries.set(res || []);
        this.loading.set(false);
      },
      error: (err) => {
        this.entries.set([]);
        this.error.set(apiErrorMessage(err, 'The log could not be loaded.'));
        this.loading.set(false);
      },
    });
  }
}
