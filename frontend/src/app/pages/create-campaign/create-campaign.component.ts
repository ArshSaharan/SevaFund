import { Component, ElementRef, inject, OnDestroy, OnInit, signal, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Router } from '@angular/router';
import { CampaignService } from '../../services/campaign.service';
import { AiService } from '../../services/ai.service';
import { Subject } from 'rxjs';
import { debounceTime, finalize, takeUntil } from 'rxjs/operators';
import { ProofDocument, VerificationResult } from '../../models/campaign.model';
import { apiErrorMessage } from '../../errors/api-error';
import { AuthService } from '../../services/auth.service';
import { SmoothScrollService } from '../../services/smooth-scroll.service';
import { PageHeadComponent } from '../../components/page-head/page-head.component';
import { CATEGORIES, categoryLabel, rupees } from '../../shared/campaign-format';

const WRITING_TOOL_DOWN = 'The writing tool isn’t available right now. Please write it yourself.';

@Component({
  selector: 'app-create-campaign',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PageHeadComponent],
  template: `
    <app-page-head heading="Start a fundraiser" [weave]="8" [narrow]="true">
      <p class="lede">
        Four short parts. A moderator reads what you send before anything is listed, so clear details and a written
        estimate help the most.
      </p>
    </app-page-head>

    <div class="container narrow body">
      <p class="notice warn" *ngIf="!auth.isAuthenticated()">
        <strong>Sign in first.</strong> You need an account to upload documents and send the form. Use “Sign in” at the top of the page.
      </p>

      <ol class="progress" #progress [style.--part]="(currentStep + 1) / steps.length" aria-label="Parts of the form">
        <li *ngFor="let s of steps; let i = index" [class.done]="currentStep > i" [class.now]="currentStep === i" [attr.aria-current]="currentStep === i ? 'step' : null">
          <span class="sr-only" *ngIf="currentStep > i">Done: </span>{{ i + 1 }}. {{ s }}
        </li>
      </ol>

      <form (ngSubmit)="submitCampaign()" [class.back]="goingBack">
        <!-- 1. Who and how much -->
        <section *ngIf="currentStep === 0" aria-labelledby="s1">
          <h2 id="s1">Who needs help, and how much</h2>

          <div class="field">
            <label class="form-label" for="title">Title</label>
            <input id="title" class="input" type="text" [(ngModel)]="form.title" name="title" required maxlength="255" />
            <span class="field-hint">Say who, what for and where. For example: “Heart surgery for my father at CMC Vellore”.</span>
          </div>

          <div class="pair">
            <div class="field">
              <label class="form-label" for="who">Who is it for?</label>
              <select id="who" class="input" [(ngModel)]="form.beneficiary_type" name="beneficiary_type">
                <option value="FAMILY">A family member</option>
                <option value="SELF">Me</option>
                <option value="FRIEND">A friend or neighbour</option>
                <option value="NGO_TRUST">A charity or a community</option>
              </select>
            </div>
            <div class="field">
              <label class="form-label" for="ben">{{ form.beneficiary_type === 'NGO_TRUST' ? 'Its name' : 'Their full name' }}</label>
              <input id="ben" class="input" type="text" [(ngModel)]="form.beneficiary_name" name="beneficiary_name" required />
            </div>
          </div>

          <div class="field" *ngIf="form.beneficiary_type === 'FAMILY'">
            <label class="form-label" for="rel">They are my…</label>
            <input id="rel" class="input half" type="text" [(ngModel)]="form.relationship" name="relationship" placeholder="son, mother, brother" />
          </div>

          <div class="pair">
            <div class="field">
              <label class="form-label" for="cat">Cause</label>
              <select id="cat" class="input" [(ngModel)]="form.category" name="category">
                <option *ngFor="let c of categories" [value]="c.value">{{ c.label }}</option>
              </select>
            </div>
            <div class="field">
              <label class="form-label" for="goal">Amount needed, in rupees</label>
              <input id="goal" class="input" type="number" inputmode="numeric" [(ngModel)]="form.goal_amount" name="goal_amount" min="1000" required />
              <span class="field-hint" *ngIf="form.goal_amount">{{ rupees(form.goal_amount) }}. This should match the estimate.</span>
            </div>
          </div>

          <div class="pair">
            <div class="field">
              <label class="form-label" for="city">City or town</label>
              <input id="city" class="input" type="text" [(ngModel)]="form.city" name="city" />
            </div>
            <div class="field">
              <label class="form-label" for="state">State</label>
              <input id="state" class="input" type="text" [(ngModel)]="form.state" name="state" />
            </div>
          </div>

          <div class="field">
            <label class="form-label" for="deadline">Closing date <span>(optional)</span></label>
            <input id="deadline" class="input half" type="date" [(ngModel)]="form.deadline" name="deadline" />
          </div>

          <div class="field">
            <label class="form-label" for="short">Summary in one or two sentences</label>
            <textarea id="short" class="input" rows="2" [(ngModel)]="form.short_description" name="short_description" maxlength="200" required></textarea>
            <span class="field-hint">{{ form.short_description.length }} of 200 characters</span>
          </div>
        </section>

        <!-- 2. The story -->
        <section *ngIf="currentStep === 1" aria-labelledby="s2">
          <h2 id="s2">What happened, and what the money will pay for</h2>

          <ng-container *ngIf="form.category === 'MEDICAL' || form.category === 'EMERGENCY'">
            <div class="pair">
              <div class="field">
                <label class="form-label" for="hosp">Hospital</label>
                <input id="hosp" class="input" type="text" [(ngModel)]="form.hospital_name" name="hospital_name" placeholder="Name and city" />
              </div>
              <div class="field">
                <label class="form-label" for="uhid">Hospital ID (UHID)</label>
                <input id="uhid" class="input" type="text" [(ngModel)]="form.hospital_patient_uhid" name="hospital_patient_uhid" />
                <span class="field-hint">It’s printed on the patient’s hospital card and bills.</span>
              </div>
            </div>
            <label class="check-line">
              <input type="checkbox" [(ngModel)]="form.direct_hospital_transfer" name="direct_hospital" />
              Pay the money to the hospital’s bank account, not mine
            </label>
          </ng-container>

          <label class="check-line">
            <input type="checkbox" [(ngModel)]="form.is_80g_tax_exempt" name="is_80g" />
            <span>The money goes to an institution registered under Section 80G <span class="field-hint">Leave this empty if you are raising money for a person.</span></span>
          </label>

          <div class="field">
            <label class="form-label" for="story">Your account</label>
            <textarea id="story" class="input" rows="12" [(ngModel)]="form.story" name="story" (ngModelChange)="onStoryChange($event)" required></textarea>
            <span class="field-hint">
              Include the illness, the doctor’s name, what has been done so far and what comes next. List each cost on its
              own line, like “- ₹2,50,000: ICU stay”, and we’ll show them as a table. This will be public.
            </span>
          </div>

          <p class="notice warn" role="status" *ngIf="hasBlanks()">
            <strong>There are blanks to fill in.</strong> Replace everything in [square brackets], or delete the sentence if you don’t have the answer.
          </p>

          <details class="helper">
            <summary>Help me write a first draft</summary>
            <p>Fill in what you can. An AI writing tool turns it into a draft, which replaces anything in the box above. Check every fact in it before you go on.</p>
            <div class="field">
              <label class="form-label" for="ai1">Illness or problem</label>
              <input id="ai1" class="input" type="text" [(ngModel)]="aiHints.condition" name="ai_condition" />
            </div>
            <div class="field">
              <label class="form-label" for="ai2">Treatment planned</label>
              <input id="ai2" class="input" type="text" [(ngModel)]="aiHints.treatment" name="ai_treatment" />
            </div>
            <div class="field">
              <label class="form-label" for="ai3">About the patient</label>
              <input id="ai3" class="input" type="text" [(ngModel)]="aiHints.patient" name="ai_patient" placeholder="Age, where they live, family" />
            </div>
            <button type="button" class="btn btn-outline" (click)="enhanceStory()" [disabled]="enhancing()">{{ enhancing() ? 'Writing the draft…' : 'Write a draft' }}</button>
            <p class="notice error" role="alert" *ngIf="enhanceError()">{{ enhanceError() }}</p>
          </details>
        </section>

        <!-- 3. Documents -->
        <section *ngIf="currentStep === 2" aria-labelledby="s3">
          <h2 id="s3">Your documents</h2>
          <p class="text">Donors see which kinds of document you supplied. They can’t open them.</p>

          <table class="table">
            <thead><tr><th scope="col">Document</th><th scope="col">Why it helps</th></tr></thead>
            <tbody>
              <tr><td>Hospital estimate or prescription</td><td>Shows that the amount is real. On the hospital’s letterhead if you can.</td></tr>
              <tr><td>Discharge summary or report</td><td>Shows the illness and the treatment so far.</td></tr>
              <tr><td>Government ID</td><td>Shows who the patient or guardian is.</td></tr>
            </tbody>
          </table>

          <div class="pair">
            <div class="field">
              <label class="form-label" for="proof-document-type">Kind of document</label>
              <select id="proof-document-type" class="input" [(ngModel)]="documentType" name="proof_document_type">
                <option value="HOSPITAL_ESTIMATE">Hospital estimate or prescription</option>
                <option value="DISCHARGE_SUMMARY">Discharge summary or report</option>
                <option value="GOVERNMENT_ID">Government ID</option>
                <option value="OTHER">Something else</option>
              </select>
            </div>
            <div class="field">
              <label class="form-label" for="proof-documents">Add files</label>
              <input id="proof-documents" class="input" type="file" accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown" multiple (change)="onDocumentsSelected($event)" />
              <span class="field-hint">PDF or text, up to 20 MB each</span>
            </div>
          </div>
          <p class="text" *ngIf="uploadingDocs()" role="status">Uploading…</p>
          <p class="notice error" role="alert" *ngIf="uploadError()">{{ uploadError() }}</p>
          <ul class="files" *ngIf="uploadedDocuments.length">
            <li *ngFor="let doc of uploadedDocuments">{{ doc.title }} <span class="status-ok">Added</span></li>
          </ul>

          <div class="field">
            <label class="form-label" for="photo">Link to a photo <span>(optional)</span></label>
            <input id="photo" class="input" type="url" [(ngModel)]="form.cover_image_url" name="cover_image_url" />
            <span class="field-hint">Use your own photo of the patient or the place. We don’t show stock pictures.</span>
          </div>

          <div class="pair">
            <div class="field">
              <label class="form-label" for="org">Your full name</label>
              <input id="org" class="input" type="text" [(ngModel)]="form.organizer_name" name="organizer_name" autocomplete="name" required />
            </div>
            <div class="field">
              <label class="form-label" for="orgp">Your mobile number</label>
              <input id="orgp" class="input" type="tel" [(ngModel)]="form.organizer_phone" name="organizer_phone" autocomplete="tel" />
            </div>
          </div>
        </section>

        <!-- 4. Review -->
        <section *ngIf="currentStep === 3" aria-labelledby="s4">
          <h2 id="s4">Check it, then send it</h2>

          <dl class="record">
            <div class="record-row"><dt>Title</dt><dd>{{ form.title || 'Missing' }}</dd></div>
            <div class="record-row"><dt>For</dt><dd>{{ form.beneficiary_name || 'Missing' }}</dd></div>
            <div class="record-row"><dt>Cause</dt><dd>{{ labelOf(form.category) }}</dd></div>
            <div class="record-row"><dt>Amount</dt><dd>{{ rupees(form.goal_amount) }}</dd></div>
            <div class="record-row" *ngIf="form.hospital_name"><dt>Hospital</dt><dd>{{ form.hospital_name }}</dd></div>
            <div class="record-row"><dt>Documents</dt><dd>{{ uploadedDocuments.length || 'None' }}</dd></div>
          </dl>

          <p class="notice warn" *ngIf="hasBlanks()">
            <strong>Your account still has blanks in [square brackets].</strong> Go back and fill them in before you send it.
          </p>

          <p class="text" *ngIf="verifying()" role="status">Running the automatic checks…</p>
          <p class="notice error" role="alert" *ngIf="!verifying() && verifyError()">{{ verifyError() }}</p>

          <div class="result" *ngIf="!verifying() && liveScore() as r">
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

          <button type="button" class="btn btn-outline btn-sm again" (click)="runVerification()" [disabled]="verifying()">Check again</button>
        </section>

        <div class="nav">
          <button type="button" class="btn btn-outline" *ngIf="currentStep > 0" (click)="prevStep()">Back</button>
          <button type="button" class="btn btn-primary" *ngIf="currentStep < 3" (click)="nextStep()">Continue</button>
          <button type="submit" class="btn btn-primary" *ngIf="currentStep === 3" [disabled]="submitting() || hasBlanks()">{{ submitting() ? 'Sending…' : 'Send to a moderator' }}</button>
        </div>

        <p class="notice error" role="alert" *ngIf="submitError()">{{ submitError() }}</p>
      </form>
    </div>
  `,
  styles: [`
    .narrow { max-width: 800px; }
    .body { padding-block: 28px var(--section-y); }

    .progress { display: flex; flex-wrap: wrap; gap: 8px 28px; position: relative; margin-block: 24px 32px; padding-bottom: 16px; border-bottom: 1px solid var(--line); list-style: none; font-size: 1rem; color: var(--ink-3); }
    .progress li { transition: color 0.3s ease; }
    /* The line under the parts fills as they are finished */
    .progress::after { content: ''; position: absolute; inset: auto 0 -2px; height: 3px; background: var(--primary); transform: scaleX(var(--part)); transform-origin: 0 50%; transition: transform 0.8s var(--ease-out); }

    /* Each part comes in from the side it lies on */
    section { animation: from-right 0.6s var(--ease-out); }
    .back section { animation-name: from-left; }
    @keyframes from-right { from { opacity: 0; transform: translateX(36px); } }
    @keyframes from-left { from { opacity: 0; transform: translateX(-36px); } }
    @keyframes settle { from { opacity: 0; transform: translateY(16px); } }
    .files li, .result, .notice { animation: settle 0.5s var(--ease-out); }

    .progress .now { font-weight: 600; color: var(--ink); }
    .progress .done { color: var(--leaf); }

    form, section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; }
    .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; }
    .form-label span { font-weight: 400; color: var(--ink-3); }
    .half { max-width: 368px; }
    .text { max-width: 40em; color: var(--ink-2); }

    .helper { padding: 0 20px; border: 1px solid var(--line); border-radius: var(--radius-md); }
    .helper summary { padding-block: 14px; font-weight: 600; color: var(--primary); cursor: pointer; }
    .helper p { color: var(--ink-2); font-size: 1rem; }
    .helper > * + * { margin-top: 16px; }
    .helper > :last-child { margin-bottom: 20px; }

    .files { list-style: none; }
    .files li { display: flex; justify-content: space-between; gap: 16px; padding-block: 10px; border-bottom: 1px solid var(--line); }

    .result { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; padding: 20px; border: 1px solid var(--line-strong); border-radius: var(--radius-md); }
    .result ul { padding-left: 1.2em; color: var(--ink-2); }
    .result summary { cursor: pointer; font-weight: 600; }

    .again { justify-self: start; }
    .nav { display: flex; gap: 12px; padding-top: 24px; border-top: 1px solid var(--line); }

    @media (max-width: 640px) { .pair { grid-template-columns: minmax(0, 1fr); } }
  `],
})
export class CreateCampaignComponent implements OnInit, OnDestroy {
  @ViewChild('progress') private progressRef!: ElementRef<HTMLElement>;
  readonly auth = inject(AuthService);
  private scroll = inject(SmoothScrollService);
  private campaignService = inject(CampaignService);
  private aiService = inject(AiService);
  private router = inject(Router);
  private destroy$ = new Subject<void>();
  private storyChange$ = new Subject<string>();

  readonly steps = ['Who and how much', 'What happened', 'Documents', 'Check and send'];
  currentStep = 0;
  /** Which way the last move went, so a part slides in from the matching side. */
  goingBack = false;
  readonly categories = CATEGORIES;
  readonly labelOf = categoryLabel;
  readonly rupees = rupees;

  form = {
    title: '', category: 'MEDICAL', city: '', state: '',
    beneficiary_type: 'FAMILY', beneficiary_name: '', relationship: '',
    goal_amount: 500000, deadline: '', short_description: '', story: '',
    hospital_name: '', hospital_patient_uhid: '',
    is_80g_tax_exempt: false, direct_hospital_transfer: false,
    cover_image_url: '', organizer_name: '', organizer_phone: '',
  };
  aiHints = { condition: '', treatment: '', patient: '' };

  enhancing = signal(false);
  enhanceError = signal('');
  verifying = signal(false);
  verifyError = signal('');
  liveScore = signal<VerificationResult | null>(null);
  uploadedDocuments: ProofDocument[] = [];
  documentType = 'HOSPITAL_ESTIMATE';
  uploadingDocs = signal(false);
  uploadError = signal('');
  submitting = signal(false);
  submitError = signal('');

  ngOnInit() {
    this.storyChange$.pipe(
      debounceTime(1500),
      takeUntil(this.destroy$)
    ).subscribe(() => {
      if (this.currentStep === 3) this.runVerification();
    });
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onStoryChange(val: string) {
    this.form.story = val;
  }

  enhanceStory() {
    this.enhancing.set(true);
    this.enhanceError.set('');
    this.aiService.enhanceStory({
      title: this.form.title,
      category: this.form.category,
      goal_amount: this.form.goal_amount,
      city: this.form.city,
      state: this.form.state,
      hospital_name: this.form.hospital_name,
      beneficiary_name: this.form.beneficiary_name || undefined,
      story: this.aiHints.condition + ' ' + this.aiHints.treatment + ' ' + this.aiHints.patient,
    }).subscribe({
      next: (res) => {
        const draft = res.structured_story || res.enhanced_story;
        if (draft) this.form.story = draft;
        else this.enhanceError.set('The writing tool sent back nothing. Please write it yourself.');
        this.enhancing.set(false);
      },
      error: (err) => {
        this.enhanceError.set(apiErrorMessage(err, WRITING_TOOL_DOWN, WRITING_TOOL_DOWN));
        this.enhancing.set(false);
      }
    });
  }

  runVerification() {
    if (this.uploadingDocs()) {
      this.uploadError.set('Wait for document uploads to finish before running verification.');
      return;
    }
    this.verifying.set(true);
    this.verifyError.set('');
    this.aiService.preCheckVerification({
      title: this.form.title,
      category: this.form.category,
      goal_amount: this.form.goal_amount,
      story: this.form.story,
      hospital_name: this.form.hospital_name,
      beneficiary_name: this.form.beneficiary_name || undefined,
      beneficiary_type: this.form.beneficiary_type,
      city: this.form.city || undefined,
      state: this.form.state || undefined,
      documents: this.uploadedDocuments,
    }).subscribe({
      next: (res) => {
        this.liveScore.set(res);
        this.verifying.set(false);
      },
      error: (err) => {
        this.liveScore.set(null);
        this.verifyError.set(apiErrorMessage(err, 'The automatic check could not run.'));
        this.verifying.set(false);
      }
    });
  }

  onDocumentsSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files || []);
    if (!files.length) return;
    this.uploadError.set('');
    this.uploadingDocs.set(true);
    let remaining = files.length;
    for (const file of files) {
      this.aiService.uploadProofDocument(file, this.documentType).pipe(finalize(() => {
        remaining--;
        if (remaining === 0) this.uploadingDocs.set(false);
      })).subscribe({
        next: (document) => this.uploadedDocuments.push(document),
        error: (err) => this.uploadError.set(apiErrorMessage(err, `Could not upload ${file.name}.`)),
      });
    }
    input.value = '';
  }

  getDimensions(): { label: string; value: number }[] {
    const ds = this.liveScore()?.dimension_scores;
    if (!ds) return [];
    const rows: [string, number | undefined][] = [
      ['Is the amount realistic?', ds.plausibility ?? ds.benchmark_score],
      ['Are there details someone could check?', ds.specificity ?? ds.specificity_score],
      ['Does it read like a known scam? (100 means no signs)', ds.red_flag_score],
      ['Is there paperwork?', ds.documentation ?? ds.documentation_score],
    ];
    return rows.flatMap(([label, value]) => (value == null ? [] : [{ label, value }]));
  }

  /** Each part starts at its heading, not wherever the last one was scrolled to. */
  private showTop(): void {
    this.scroll.scrollTo(this.progressRef.nativeElement);
  }

  /** Same bands as the "How we check" page. The software only advises, so none of these say "approved". */
  scoreMeaning(score: number): string {
    if (score >= 80) return 'The software found nothing that needs a closer look. A moderator still decides.';
    if (score >= 50) return 'The software will ask the moderator to look closely. Adding what is listed below can raise the score.';
    if (score >= 35) return 'This is too low to be listed. The moderator is likely to ask for hospital bills or other proof.';
    return 'The software recommends rejecting this. Check that the amount, the details and the documents are right.';
  }

  /** Drafts mark what they don't know as [blanks]; those must never be published. */
  hasBlanks(): boolean {
    return /\[[^\]\n]+\]/.test(this.form.story);
  }

  nextStep() {
    if (this.currentStep < 3) {
      if (this.currentStep === 2 && this.uploadingDocs()) {
        this.uploadError.set('Wait for document uploads to finish before continuing.');
        return;
      }
      this.goingBack = false;
      this.currentStep++;
      this.showTop();
      if (this.currentStep === 3) this.runVerification();
    }
  }

  prevStep() {
    if (this.currentStep > 0) {
      this.goingBack = true;
      this.currentStep--;
      this.showTop();
    }
  }

  submitCampaign() {
    if (this.uploadingDocs()) {
      this.uploadError.set('Wait for document uploads to finish before submitting.');
      return;
    }
    this.submitting.set(true);
    this.submitError.set('');
    this.campaignService.createCampaign({
      title: this.form.title,
      category: this.form.category,
      subtitle: this.form.short_description || undefined,
      story: this.form.story,
      goal_amount: this.form.goal_amount,
      beneficiary_type: this.form.beneficiary_type,
      beneficiary_name: this.form.beneficiary_name || undefined,
      relationship_to_beneficiary: (this.form.beneficiary_type === 'FAMILY' && this.form.relationship) || undefined,
      deadline: this.form.deadline || undefined,
      city: this.form.city || undefined,
      state: this.form.state || undefined,
      cover_image_url: this.form.cover_image_url || undefined,
      organizer_name: this.form.organizer_name || undefined,
      organizer_phone: this.form.organizer_phone || undefined,
      hospital_name: this.form.hospital_name || undefined,
      hospital_patient_uhid: this.form.hospital_patient_uhid || undefined,
      is_80g_tax_exempt: this.form.is_80g_tax_exempt,
      direct_hospital_transfer: this.form.direct_hospital_transfer,
      proof_documents: this.uploadedDocuments,
    }).subscribe({
      next: (c) => {
        this.submitting.set(false);
        this.router.navigate(['/campaigns', c.id]);
      },
      error: (err) => {
        this.submitError.set(apiErrorMessage(err, 'Submission failed. Please try again.'));
        this.submitting.set(false);
      }
    });
  }
}
