import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FillDirective, RevealDirective } from '../../animation';
import { Campaign, CampaignAudit } from '../../models/campaign.model';
import { documentLabel, moderatorDecision, scoreOf } from '../../shared/campaign-format';

/** What was checked: the moderator's decision, the software's scores and the kinds of document supplied. */
@Component({
  selector: 'app-verification-record',
  imports: [DatePipe, DecimalPipe, FillDirective, RevealDirective, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="check-title">
      <h2 id="check-title">What was checked</h2>
      <dl class="record" appReveal="wipe">
        <div class="record-row">
          <dt>Moderator</dt>
          <dd [class]="decision.tone">{{ decision.text }}</dd>
        </div>
        @if (scoreOf(campaign); as score) {
          <div class="record-row">
            <dt>Check score</dt>
            <dd>{{ score }} out of 100@if (campaign.ai_verified_at) {, on {{ campaign.ai_verified_at | date: 'd MMMM y' }}}</dd>
          </div>
        }
        @for (check of checks; track check) {
          <div class="record-row">
            <dt>{{ check.label }}</dt>
            <dd class="score"><span>{{ check.score | number: '1.0-0' }} out of 100</span><i class="dial" aria-hidden="true"><b [appFill]="check.score"></b></i></dd>
          </div>
        }
        <div class="record-row">
          <dt>Supplied</dt>
          <dd>
            @if (!campaign.proof_documents?.length) {
              No documents supplied
            }
            @if (campaign.proof_documents?.length) {
              <ul>@for (d of campaign.proof_documents; track d) {
                <li>{{ documentLabel(d.doc_type) }}</li>
              }</ul>
            }
          </dd>
        </div>
      </dl>
      <p class="field-hint">
        Documents hold medical and identity details, so donors can’t open them here. The score is worked out by software;
        a moderator makes the decision. <a routerLink="/trust" class="text-link">How we check, and what we can’t check</a>
      </p>
    </section>
  `,
  styles: [`
    :host { display: block; }
    h2 { margin-bottom: 14px; }
    .record ul { list-style: none; }
    .score { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 20px; }
    .dial { flex: 0 1 160px; height: 6px; border-radius: 3px; background: var(--line-2); }
    .dial b { display: block; height: 100%; border-radius: 3px; background: var(--primary); }
  `],
})
export class VerificationRecordComponent {
  @Input({ required: true }) campaign!: Campaign;
  /** The score behind each check. Null when there is none on record. */
  @Input() set audit(audit: CampaignAudit | null) {
    const d = audit?.dimensions;
    this.checks = d
      ? [
          { label: 'Cost is realistic', score: d.plausibility },
          { label: 'Specific details', score: d.specificity },
          { label: 'No scam signs', score: d.red_flag_score },
          { label: 'Documents', score: d.documentation },
        ]
      : [];
  }

  checks: { label: string; score: number }[] = [];
  readonly scoreOf = scoreOf;
  readonly documentLabel = documentLabel;

  get decision() {
    return moderatorDecision(this.campaign);
  }
}
