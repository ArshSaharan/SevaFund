import { Injectable, OnDestroy, effect, inject, signal, untracked } from '@angular/core';
import { Observable, Subject, finalize, takeUntil, tap } from 'rxjs';
import { apiErrorMessage } from '../../errors/api-error';
import { Campaign, ProofDocument, VerificationResult } from '../../models/campaign.model';
import { AiService } from '../../services/ai.service';
import { AuthService } from '../../services/auth.service';
import { CampaignService } from '../../services/campaign.service';
import { BLANK_DRAFT, DraftSaveService, FundraiserDraft } from '../../services/draft-save.service';

const WRITING_TOOL_DOWN = 'The writing tool isn’t available right now. Please write it yourself.';
/** How long typing must pause before the draft is saved. */
const SAVE_AFTER = 800;

const emptyForm = () => ({
  ...BLANK_DRAFT,
  title: '', city: '', state: '', beneficiary_name: '', relationship: '', short_description: '', story: '',
  hospital_name: '', hospital_patient_uhid: '', cover_image_url: '', organizer_name: '', organizer_phone: '',
});
const emptyHints = () => ({ condition: '', treatment: '', patient: '' });

/** How the notice names the answers that came back, in the order of the form. */
const ANSWER_NAMES: Record<keyof FundraiserDraft, string> = {
  beneficiary_type: 'who it’s for',
  category: 'the cause',
  goal_amount: 'the amount',
  deadline: 'the closing date',
  direct_hospital_transfer: 'paying the hospital directly',
  is_80g_tax_exempt: 'the Section 80G box',
};
const listed = new Intl.ListFormat('en', { type: 'conjunction' });

/**
 * Everything the "Start a fundraiser" form knows, and what it asks of the server.
 * The page provides it, so each visit gets its own and the parts can come and go without losing anything.
 * It holds the answers, not Angular's form, so the fields in each part are marked `standalone`.
 */
@Injectable()
export class CreateFormService implements OnDestroy {
  private ai = inject(AiService);
  private campaigns = inject(CampaignService);
  private auth = inject(AuthService);
  private drafts = inject(DraftSaveService);

  form = emptyForm();
  aiHints = emptyHints();

  readonly enhancing = signal(false);
  readonly enhanceError = signal('');

  documentType = 'HOSPITAL_ESTIMATE';
  readonly documents = signal<ProofDocument[]>([]);
  readonly uploading = signal(false);
  readonly uploadError = signal('');

  readonly verifying = signal(false);
  readonly verifyError = signal('');
  readonly checkResult = signal<VerificationResult | null>(null);

  readonly submitting = signal(false);
  readonly submitError = signal('');

  /** Which answers on screen came from an earlier visit, in words, and when they were saved. */
  readonly restored = signal<{ savedAt: number; answers: string } | null>(null);
  /** The form was emptied. Replies still on their way belong to the old answers and are ignored. */
  readonly emptied = new Subject<void>();
  private userId = this.auth.currentUser()?.id;
  /** Whose answers are on screen. It outlasts a session the server ended, so nobody else is shown them. */
  private owner = this.userId;
  private touched = false;
  private saveTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.restoreDraft();
    effect(() => {
      const id = this.auth.currentUser()?.id;
      untracked(() => this.personChanged(id));
    });
  }

  /**
   * Someone who signs in part-way keeps what they have typed; otherwise their saved draft appears. Signing out, here or
   * in another tab, empties the form. When only the session ran out, the answers wait for the same person.
   */
  private personChanged(id: number | undefined): void {
    if (id === this.userId) return;
    this.cancelSave();
    this.userId = id;
    const stays = id === undefined ? this.auth.endedByServer() : this.owner === undefined || this.owner === id;
    if (!stays) this.empty();
    if (id === undefined) return;
    this.owner = id;
    if (this.touched) this.scheduleSave();
    else this.restoreDraft();
  }

  ngOnDestroy(): void {
    this.saveNow();
  }

  // ---- The draft in this browser ----

  /** Call after any answer changes. */
  changed(): void {
    this.touched = true;
    this.scheduleSave();
  }

  /** Saves at once if something is waiting to be saved: the visitor is leaving. */
  saveNow(): void {
    if (this.saveTimer === undefined) return;
    this.cancelSave();
    // Not after signing out, which has just removed the draft.
    if (this.userId !== undefined && this.userId === this.auth.currentUser()?.id) this.drafts.save(this.userId, this.form);
  }

  startAgain(): void {
    this.forgetDraft();
    this.empty();
  }

  private empty(): void {
    this.touched = false;
    this.owner = this.userId;
    this.form = emptyForm();
    this.aiHints = emptyHints();
    this.documents.set([]);
    this.checkResult.set(null);
    this.restored.set(null);
    for (const busy of [this.enhancing, this.verifying]) busy.set(false);
    for (const message of [this.enhanceError, this.uploadError, this.verifyError, this.submitError]) message.set('');
    this.emptied.next();
  }

  private scheduleSave(): void {
    this.cancelSave();
    if (this.userId !== undefined) this.saveTimer = setTimeout(() => this.saveNow(), SAVE_AFTER);
  }

  private cancelSave(): void {
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
  }

  private restoreDraft(): void {
    const saved = this.userId === undefined ? null : this.drafts.load(this.userId);
    if (!saved) return;
    Object.assign(this.form, saved.draft);
    const fields = (Object.keys(ANSWER_NAMES) as (keyof FundraiserDraft)[]).filter((field) => field in saved.draft);
    this.restored.set({ savedAt: saved.savedAt, answers: listed.format(fields.map((field) => ANSWER_NAMES[field])) });
  }

  private forgetDraft(): void {
    this.cancelSave();
    this.touched = false;
    this.restored.set(null);
    if (this.userId !== undefined) this.drafts.clear(this.userId);
  }

  // ---- The story ----

  /** Drafts mark what they don't know as [blanks]; those must never be published. */
  hasBlanks(): boolean {
    return /\[[^\]\n]+\]/.test(this.form.story);
  }

  /** Asks the AI writing tool for a first draft, which replaces the story. */
  writeStory(): void {
    this.enhancing.set(true);
    this.enhanceError.set('');
    this.ai.enhanceStory({
      title: this.form.title,
      category: this.form.category,
      goal_amount: this.form.goal_amount,
      city: this.form.city,
      state: this.form.state,
      hospital_name: this.form.hospital_name,
      beneficiary_name: this.form.beneficiary_name || undefined,
      story: this.aiHints.condition + ' ' + this.aiHints.treatment + ' ' + this.aiHints.patient,
    }).pipe(takeUntil(this.emptied)).subscribe({
      next: (res) => {
        const draft = res.structured_story || res.enhanced_story;
        if (draft) {
          this.form.story = draft;
          this.changed();
        } else this.enhanceError.set('The writing tool sent back nothing. Please write it yourself.');
        this.enhancing.set(false);
      },
      error: (err) => {
        this.enhanceError.set(apiErrorMessage(err, WRITING_TOOL_DOWN, WRITING_TOOL_DOWN));
        this.enhancing.set(false);
      },
    });
  }

  // ---- Documents: sent straight to the server, never kept in this browser ----

  upload(files: File[]): void {
    if (!files.length) return;
    this.uploadError.set('');
    this.uploading.set(true);
    let remaining = files.length;
    for (const file of files) {
      this.ai.uploadProofDocument(file, this.documentType).pipe(takeUntil(this.emptied), finalize(() => {
        remaining--;
        if (remaining === 0) this.uploading.set(false);
      })).subscribe({
        next: (document) => this.documents.update((list) => [...list, document]),
        error: (err) => this.uploadError.set(apiErrorMessage(err, `Could not upload ${file.name}.`)),
      });
    }
  }

  /** False, with a message beside the files, while any upload is still running. */
  uploadsFinished(before: string): boolean {
    if (this.uploading()) this.uploadError.set(`Wait for document uploads to finish before ${before}.`);
    return !this.uploading();
  }

  // ---- Checking and sending ----

  /** The automatic check. It advises; a moderator decides. */
  runCheck(): void {
    if (!this.uploadsFinished('running verification')) return;
    this.verifying.set(true);
    this.verifyError.set('');
    this.ai.preCheckVerification({
      title: this.form.title,
      category: this.form.category,
      goal_amount: this.form.goal_amount,
      story: this.form.story,
      hospital_name: this.form.hospital_name,
      beneficiary_name: this.form.beneficiary_name || undefined,
      beneficiary_type: this.form.beneficiary_type,
      city: this.form.city || undefined,
      state: this.form.state || undefined,
      documents: this.documents(),
    }).pipe(takeUntil(this.emptied)).subscribe({
      next: (res) => {
        this.checkResult.set(res);
        this.verifying.set(false);
      },
      error: (err) => {
        this.checkResult.set(null);
        this.verifyError.set(apiErrorMessage(err, 'The automatic check could not run.'));
        this.verifying.set(false);
      },
    });
  }

  /** Sends it to a moderator. Emits the new fundraiser; a failure is shown on the form and emits nothing. */
  send(): Observable<Campaign> {
    this.submitting.set(true);
    this.submitError.set('');
    const form = this.form;
    return this.campaigns.createCampaign({
      title: form.title,
      category: form.category,
      subtitle: form.short_description || undefined,
      story: form.story,
      goal_amount: form.goal_amount,
      beneficiary_type: form.beneficiary_type,
      beneficiary_name: form.beneficiary_name || undefined,
      relationship_to_beneficiary: (form.beneficiary_type === 'FAMILY' && form.relationship) || undefined,
      deadline: form.deadline || undefined,
      city: form.city || undefined,
      state: form.state || undefined,
      cover_image_url: form.cover_image_url || undefined,
      organizer_name: form.organizer_name || undefined,
      organizer_phone: form.organizer_phone || undefined,
      hospital_name: form.hospital_name || undefined,
      hospital_patient_uhid: form.hospital_patient_uhid || undefined,
      is_80g_tax_exempt: form.is_80g_tax_exempt,
      direct_hospital_transfer: form.direct_hospital_transfer,
      proof_documents: this.documents(),
    }).pipe(
      takeUntil(this.emptied),
      tap({
        next: () => this.forgetDraft(),
        error: (err) => this.submitError.set(apiErrorMessage(err, 'Submission failed. Please try again.')),
      }),
      finalize(() => this.submitting.set(false)),
    );
  }
}
