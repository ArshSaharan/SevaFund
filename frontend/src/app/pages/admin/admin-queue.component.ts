import { ChangeDetectionStrategy, Component, Input, inject } from '@angular/core';
import { DecimalPipe, NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { KeepFocusDirective } from '../../components/dialog/keep-focus.directive';
import { Campaign } from '../../models/campaign.model';
import { categoryLabel, rupees } from '../../shared/campaign-format';
import { ModerationQueueService } from './moderation-queue.service';
import { plain } from './plain-words';

/** The fundraisers in one list, each with its score, its warnings and the moderator’s decision. */
@Component({
  selector: 'app-admin-queue',
  imports: [DecimalPipe, FormsModule, KeepFocusDirective, NgClass, RouterLink],
  template: `
    <h2 class="sr-only">Fundraisers in this list</h2>
    @if (queue.loading()) {
      <div class="loading-state" role="status">
        <p>Loading the queue…</p>
      </div>
    }

    @if (queue.error()) {
      <p class="notice error" role="alert">{{ queue.error() }}</p>
    }
    @if (!queue.loading() && !queue.error() && queue.withStatus(status).length === 0) {
      <div class="empty-state card">
        <h3>Nothing here</h3>
        <p>There are no fundraisers in this list.</p>
      </div>
    }

    <!-- Queue List -->
    @if (!queue.loading()) {
      <div class="queue-stack">
        @for (c of queue.withStatus(status); track c.id) {
          <div class="queue-card card">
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
                  @if (c.hospital_name) {
                    <span>Hospital: <strong>{{ c.hospital_name }}</strong></span>
                  }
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
            @if (c.ai_dimension_scores) {
              <div class="ai-dims-bar">
                @for (dim of getDimensions(c); track dim.label) {
                  <div class="dim-pill-item">
                    <span>{{ dim.label }}: <strong>{{ dim.value | number:'1.0-0' }}%</strong></span>
                  </div>
                }
              </div>
            }
            <!-- Red Flags Alert -->
            @if (c.ai_red_flags && c.ai_red_flags.length > 0) {
              <div class="red-flags-alert">
                @for (f of c.ai_red_flags; track $index) {
                  <div class="flag-line">
                    {{ f }}
                  </div>
                }
              </div>
            }
            <!-- Moderation Decision Action Bar -->
            <div class="decision-action-bar">
              <input
                class="input decision-input"
                [(ngModel)]="queue.notes[c.id]"
                placeholder="Reason for your decision (kept in the log)"
                [attr.aria-label]="'Reason for your decision about ' + c.title + ' (kept in the log)'"
                />
              <div class="btn-group">
                <a [routerLink]="['/campaigns', c.id]" class="btn btn-outline btn-sm" [attr.aria-label]="'Open its page: ' + c.title">Open its page</a>
                <button
                  type="button"
                  class="btn btn-sm btn-primary"
                  appKeepFocus
                  [attr.aria-label]="'Approve ' + c.title"
                  (click)="queue.decide(c, 'APPROVE')"
                  [disabled]="queue.saving()[c.id]"
                  >
                  Approve
                </button>
                <button
                  type="button"
                  class="btn btn-sm btn-outline"
                  appKeepFocus
                  [attr.aria-label]="'Ask for more about ' + c.title"
                  (click)="queue.decide(c, 'REQUEST_MORE_INFO')"
                  [disabled]="queue.saving()[c.id]"
                  >
                  Ask for more
                </button>
                <button
                  type="button"
                  class="btn btn-sm btn-reject"
                  appKeepFocus
                  [attr.aria-label]="'Reject ' + c.title"
                  (click)="queue.decide(c, 'REJECT')"
                  [disabled]="queue.saving()[c.id]"
                  >
                  Reject
                </button>
              </div>
            </div>
            @if (queue.decided()[c.id]) {
              <div class="decision-feedback mt-2" role="status">
                {{ queue.decided()[c.id] }}
              </div>
            }
          </div>
        }
      </div>
    }
  `,
  styleUrl: './admin-panels.css',
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    .queue-card { animation: settle 0.5s var(--ease-out) backwards; }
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
  `],
})
export class AdminQueueComponent {
  /** Which fundraisers to list: 'all', or a status. */
  @Input({ required: true }) status = 'all';
  readonly queue = inject(ModerationQueueService);
  readonly plain = plain;
  readonly rupees = rupees;
  readonly categoryLabel = categoryLabel;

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
}
