import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { KeepFocusDirective } from '../../components/dialog/keep-focus.directive';
import { CreateFormService } from './create-form.service';

/** Part 2: the hospital, the story, and help with writing it. */
@Component({
  selector: 'app-story-step',
  imports: [FormsModule, KeepFocusDirective],
  template: `
    <section aria-labelledby="s2">
      <h2 id="s2">What happened, and what the money will pay for</h2>

      @if (state.form.category === 'MEDICAL' || state.form.category === 'EMERGENCY') {
        <div class="pair">
          <div class="field">
            <label class="form-label" for="hosp">Hospital</label>
            <input id="hosp" class="input" type="text" [(ngModel)]="state.form.hospital_name" [ngModelOptions]="{ standalone: true }" name="hospital_name" placeholder="Name and city" />
          </div>
          <div class="field">
            <label class="form-label" for="uhid">Hospital ID (UHID)</label>
            <input id="uhid" class="input" type="text" [(ngModel)]="state.form.hospital_patient_uhid" [ngModelOptions]="{ standalone: true }" name="hospital_patient_uhid" />
            <span class="field-hint">It’s printed on the patient’s hospital card and bills.</span>
          </div>
        </div>
        <label class="check-line">
          <input type="checkbox" [(ngModel)]="state.form.direct_hospital_transfer" [ngModelOptions]="{ standalone: true }" name="direct_hospital" />
          Pay the money to the hospital’s bank account, not mine
        </label>
      }

      <label class="check-line">
        <input type="checkbox" [(ngModel)]="state.form.is_80g_tax_exempt" [ngModelOptions]="{ standalone: true }" name="is_80g" />
        <span>The money goes to an institution registered under Section 80G <span class="field-hint">Leave this empty if you are raising money for a person.</span></span>
      </label>

      <div class="field">
        <label class="form-label" for="story">Your account</label>
        <textarea id="story" class="input" rows="12" [(ngModel)]="state.form.story" [ngModelOptions]="{ standalone: true }" name="story" required></textarea>
        <span class="field-hint">
          Include the illness, the doctor’s name, what has been done so far and what comes next. List each cost on its
          own line, like “- ₹2,50,000: ICU stay”, and we’ll show them as a table. This will be public.
        </span>
      </div>

      @if (state.hasBlanks()) {
        <p class="notice warn" role="status">
          <strong>There are blanks to fill in.</strong> Replace everything in [square brackets], or delete the sentence if you don’t have the answer.
        </p>
      }

      <details class="helper">
        <summary>Help me write a first draft</summary>
        <p>Fill in what you can. An AI writing tool turns it into a draft, which replaces anything in the box above. Check every fact in it before you go on.</p>
        <div class="field">
          <label class="form-label" for="ai1">Illness or problem</label>
          <input id="ai1" class="input" type="text" [(ngModel)]="state.aiHints.condition" [ngModelOptions]="{ standalone: true }" name="ai_condition" />
        </div>
        <div class="field">
          <label class="form-label" for="ai2">Treatment planned</label>
          <input id="ai2" class="input" type="text" [(ngModel)]="state.aiHints.treatment" [ngModelOptions]="{ standalone: true }" name="ai_treatment" />
        </div>
        <div class="field">
          <label class="form-label" for="ai3">About the patient</label>
          <input id="ai3" class="input" type="text" [(ngModel)]="state.aiHints.patient" [ngModelOptions]="{ standalone: true }" name="ai_patient" placeholder="Age, where they live, family" />
        </div>
        <button type="button" class="btn btn-outline" appKeepFocus (click)="state.writeStory()" [disabled]="state.enhancing()">{{ state.enhancing() ? 'Writing the draft…' : 'Write a draft' }}</button>
        @if (state.enhanceError()) {
          <p class="notice error" role="alert">{{ state.enhanceError() }}</p>
        }
      </details>
    </section>
  `,
  styleUrl: './form-part.css',
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .helper { padding: 0 20px; border: 1px solid var(--line); border-radius: var(--radius-md); }
    .helper summary { padding-block: 14px; font-weight: 600; color: var(--primary); cursor: pointer; }
    .helper p { color: var(--ink-2); font-size: 1rem; }
    .helper > * + * { margin-top: 16px; }
    .helper > :last-child { margin-bottom: 20px; }
  `],
})
export class StoryStepComponent {
  readonly state = inject(CreateFormService);
}
