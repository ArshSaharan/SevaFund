import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BeneficiaryDetailsStepComponent } from './beneficiary-details-step.component';
import { FundraisingGoalStepComponent } from './fundraising-goal-step.component';
import { CreateFormService } from './create-form.service';

/** Part 1: the title and summary, with who it is for and how much is needed between them. */
@Component({
  selector: 'app-basic-information-step',
  imports: [BeneficiaryDetailsStepComponent, FormsModule, FundraisingGoalStepComponent],
  template: `
    <section aria-labelledby="s1">
      <h2 id="s1">Who needs help, and how much</h2>

      <div class="field">
        <label class="form-label" for="title">Title</label>
        <input id="title" class="input" type="text" [(ngModel)]="state.form.title" [ngModelOptions]="{ standalone: true }" name="title" required maxlength="255" />
        <span class="field-hint">Say who, what for and where. For example: “Heart surgery for my father at CMC Vellore”.</span>
      </div>

      <app-beneficiary-details-step></app-beneficiary-details-step>
      <app-fundraising-goal-step></app-fundraising-goal-step>

      <div class="field">
        <label class="form-label" for="short">Summary in one or two sentences</label>
        <textarea id="short" class="input" rows="2" [(ngModel)]="state.form.short_description" [ngModelOptions]="{ standalone: true }" name="short_description" maxlength="200" required></textarea>
        <span class="field-hint">{{ state.form.short_description.length }} of 200 characters</span>
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './form-part.css',
})
export class BasicInformationStepComponent {
  readonly state = inject(CreateFormService);
}
