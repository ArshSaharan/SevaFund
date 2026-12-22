import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CreateFormService } from './create-form.service';

/** Part 3: documents, which go straight to the server, a photo, and the organiser. */
@Component({
  selector: 'app-supporting-documents-step',
  imports: [FormsModule],
  template: `
    <section aria-labelledby="s3">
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
          <select id="proof-document-type" class="input" [(ngModel)]="state.documentType" [ngModelOptions]="{ standalone: true }" name="proof_document_type">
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
      @if (state.uploading()) {
        <p class="text" role="status">Uploading…</p>
      }
      @if (state.uploadError()) {
        <p class="notice error" role="alert">{{ state.uploadError() }}</p>
      }
      @if (state.documents().length) {
        <ul class="files">
          @for (doc of state.documents(); track doc) {
            <li>{{ doc.title }} <span class="status-ok">Added</span></li>
          }
        </ul>
      }

      <div class="field">
        <label class="form-label" for="photo">Link to a photo <span>(optional)</span></label>
        <input id="photo" class="input" type="url" [(ngModel)]="state.form.cover_image_url" [ngModelOptions]="{ standalone: true }" name="cover_image_url" />
        <span class="field-hint">Use your own photo of the patient or the place. We don’t show stock pictures.</span>
      </div>

      <div class="pair">
        <div class="field">
          <label class="form-label" for="org">Your full name</label>
          <input id="org" class="input" type="text" [(ngModel)]="state.form.organizer_name" [ngModelOptions]="{ standalone: true }" name="organizer_name" autocomplete="name" required />
        </div>
        <div class="field">
          <label class="form-label" for="orgp">Your mobile number</label>
          <input id="orgp" class="input" type="tel" [(ngModel)]="state.form.organizer_phone" [ngModelOptions]="{ standalone: true }" name="organizer_phone" autocomplete="tel" />
        </div>
      </div>
    </section>
  `,
  styleUrl: './form-part.css',
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .files { list-style: none; }
    .files li { display: flex; justify-content: space-between; gap: 16px; padding-block: 10px; border-bottom: 1px solid var(--line); }
  `],
})
export class SupportingDocumentsStepComponent {
  readonly state = inject(CreateFormService);

  onDocumentsSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.state.upload(Array.from(input.files || []));
    input.value = ''; // so the same file can be chosen again
  }
}
