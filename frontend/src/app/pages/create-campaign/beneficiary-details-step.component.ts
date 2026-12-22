import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CreateFormService } from './create-form.service';

/** Who the money is for. Sits inside part 1. */
@Component({
  selector: 'app-beneficiary-details-step',
  imports: [FormsModule],
  template: `
    <div class="pair">
      <div class="field">
        <label class="form-label" for="who">Who is it for?</label>
        <select id="who" class="input" [(ngModel)]="state.form.beneficiary_type" [ngModelOptions]="{ standalone: true }" name="beneficiary_type">
          <option value="FAMILY">A family member</option>
          <option value="SELF">Me</option>
          <option value="FRIEND">A friend or neighbour</option>
          <option value="NGO_TRUST">A charity or a community</option>
        </select>
      </div>
      <div class="field">
        <label class="form-label" for="ben">{{ state.form.beneficiary_type === 'NGO_TRUST' ? 'Its name' : 'Their full name' }}</label>
        <input id="ben" class="input" type="text" [(ngModel)]="state.form.beneficiary_name" [ngModelOptions]="{ standalone: true }" name="beneficiary_name" required />
      </div>
    </div>

    @if (state.form.beneficiary_type === 'FAMILY') {
      <div class="field">
        <label class="form-label" for="rel">They are my…</label>
        <input id="rel" class="input half" type="text" [(ngModel)]="state.form.relationship" [ngModelOptions]="{ standalone: true }" name="relationship" placeholder="son, mother, brother" />
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './form-part.css',
})
export class BeneficiaryDetailsStepComponent {
  readonly state = inject(CreateFormService);
}
