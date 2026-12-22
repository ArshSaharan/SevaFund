import { Component, inject } from '@angular/core';
import { DecimalPipe, NgFor, NgIf } from '@angular/common';
import { KeepFocusDirective } from '../../components/dialog/keep-focus.directive';
import { categoryLabel, rupees } from '../../shared/campaign-format';
import { CreateFormService } from './create-form.service';

/** Part 4: a last look, with the result of the automatic check. */
@Component({
  selector: 'app-review-step',
  standalone: true,
  imports: [DecimalPipe, KeepFocusDirective, NgFor, NgIf],
  template: `
    <section aria-labelledby="s4">
      <h2 id="s4">Check it, then send it</h2>

      <dl class="record">
        <div class="record-row"><dt>Title</dt><dd>{{ state.form.title || 'Missing' }}</dd></div>
        <div class="record-row"><dt>For</dt><dd>{{ state.form.beneficiary_name || 'Missing' }}</dd></div>
        <div class="record-row"><dt>Cause</dt><dd>{{ labelOf(state.form.category) }}</dd></div>
        <div class="record-row"><dt>Amount</dt><dd>{{ rupees(state.form.goal_amount) }}</dd></div>
        <div class="record-row" *ngIf="state.form.hospital_name"><dt>Hospital</dt><dd>{{ state.form.hospital_name }}</dd></div>
        <div class="record-row"><dt>Documents</dt><dd>{{ state.documents().length || 'None' }}</dd></div>
      </dl>

      <p class="notice warn" *ngIf="state.hasBlanks()">
        <strong>Your account still has blanks in [square brackets].</strong> Go back and fill them in before you send it.
      </p>

      <p class="text" *ngIf="state.verifying()" role="status">Running the automatic checks…</p>
      <p class="notice error" role="alert" *ngIf="!state.verifying() && state.verifyError()">{{ state.verifyError() }}</p>

      <div class="result" *ngIf="!state.verifying() && state.checkResult() as r">
        <h3>Automatic check: {{ (r.authenticity_score ?? r.overall_score) | number: '1.0-0' }} out of 100</h3>
        <p class="text">{{ scoreMeaning(r.authenticity_score ?? r.overall_score) }}</p>
        <ng-container *ngIf="(r.missing_requirements || r.suggestions)?.length">
          <h4>What would help</h4>
          <ul><li *ngFor="let m of r.missing_requirements || r.suggestions">{{ m }}</li></ul>
        </ng-container>
        <table class="table" *ngIf="getDimensions().length">
          <tbody><tr *ngFor="let d of getDimensions()"><td>{{ d.label }}</td><td class="num">{{ d.value | number: '1.0-0' }} out of 100</td></tr></tbody>
        </table>
        <details *ngIf="r.supporting_evidence?.length">
          <summary>Passages read from your documents</summary>
          <ul><li *ngFor="let e of r.supporting_evidence"><strong>{{ e.document_title }}</strong><ng-container *ngIf="e.page">, page {{ e.page }}</ng-container>: {{ e.excerpt }}</li></ul>
        </details>
        <p class="field-hint">This score is advice for the moderator. It doesn’t approve or reject anything by itself.</p>
      </div>

      <button type="button" class="btn btn-outline btn-sm again" appKeepFocus (click)="state.runCheck()" [disabled]="state.verifying()">Check again</button>
    </section>
  `,
  styleUrl: './form-part.css',
  styles: [`
    .result { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; padding: 20px; border: 1px solid var(--line-strong); border-radius: var(--radius-md); }
    .result ul { padding-left: 1.2em; color: var(--ink-2); }
    .result summary { cursor: pointer; font-weight: 600; }

    .again { justify-self: start; }
  `],
})
export class ReviewStepComponent {
  readonly state = inject(CreateFormService);
  readonly labelOf = categoryLabel;
  readonly rupees = rupees;

  getDimensions(): { label: string; value: number }[] {
    const ds = this.state.checkResult()?.dimension_scores;
    if (!ds) return [];
    const rows: [string, number | undefined][] = [
      ['Is the amount realistic?', ds.plausibility ?? ds.benchmark_score],
      ['Are there details someone could check?', ds.specificity ?? ds.specificity_score],
      ['Does it read like a known scam? (100 means no signs)', ds.red_flag_score],
      ['Is there paperwork?', ds.documentation ?? ds.documentation_score],
    ];
    return rows.flatMap(([label, value]) => (value == null ? [] : [{ label, value }]));
  }

  /** Same bands as the "How we check" page. The software only advises, so none of these say "approved". */
  scoreMeaning(score: number): string {
    if (score >= 80) return 'The software found nothing that needs a closer look. A moderator still decides.';
    if (score >= 50) return 'The software will ask the moderator to look closely. Adding what is listed below can raise the score.';
    if (score >= 35) return 'This is too low to be listed. The moderator is likely to ask for hospital bills or other proof.';
    return 'The software recommends rejecting this. Check that the amount, the details and the documents are right.';
  }
}
