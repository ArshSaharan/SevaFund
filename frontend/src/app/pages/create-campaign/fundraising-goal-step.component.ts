import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CATEGORIES, rupees } from '../../shared/campaign-format';
import { CreateFormService } from './create-form.service';

/** The cause, the amount, the place and the closing date. Sits inside part 1. */
@Component({
  selector: 'app-fundraising-goal-step',
  imports: [FormsModule],
  template: `
    <div class="pair">
      <div class="field">
        <label class="form-label" for="cat">Cause</label>
        <select id="cat" class="input" [(ngModel)]="state.form.category" [ngModelOptions]="{ standalone: true }" name="category">
          @for (c of categories; track c) {
            <option [value]="c.value">{{ c.label }}</option>
          }
        </select>
      </div>
      <div class="field">
        <label class="form-label" for="goal">Amount needed, in rupees</label>
        <input id="goal" class="input" type="number" inputmode="numeric" [(ngModel)]="state.form.goal_amount" [ngModelOptions]="{ standalone: true }" name="goal_amount" min="1000" required />
        @if (state.form.goal_amount) {
          <span class="field-hint">{{ rupees(state.form.goal_amount) }}. This should match the estimate.</span>
        }
      </div>
    </div>

    <div class="pair">
      <div class="field">
        <label class="form-label" for="city">City or town</label>
        <input id="city" class="input" type="text" [(ngModel)]="state.form.city" [ngModelOptions]="{ standalone: true }" name="city" />
      </div>
      <div class="field">
        <label class="form-label" for="state">State</label>
        <input id="state" class="input" type="text" [(ngModel)]="state.form.state" [ngModelOptions]="{ standalone: true }" name="state" />
      </div>
    </div>

    <div class="field">
      <label class="form-label" for="deadline">Closing date <span>(optional)</span></label>
      <input id="deadline" class="input half" type="date" [(ngModel)]="state.form.deadline" [ngModelOptions]="{ standalone: true }" name="deadline" />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './form-part.css',
})
export class FundraisingGoalStepComponent {
  readonly state = inject(CreateFormService);
  readonly categories = CATEGORIES;
  readonly rupees = rupees;
}
