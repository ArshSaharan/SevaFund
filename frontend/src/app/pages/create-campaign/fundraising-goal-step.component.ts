import { Component, inject } from '@angular/core';
import { NgFor, NgIf } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CATEGORIES, rupees } from '../../shared/campaign-format';
import { CreateFormService } from './create-form.service';

/** The cause, the amount, the place and the closing date. Sits inside part 1. */
@Component({
  selector: 'app-fundraising-goal-step',
  standalone: true,
  imports: [FormsModule, NgFor, NgIf],
  template: `
    <div class="pair">
      <div class="field">
        <label class="form-label" for="cat">Cause</label>
        <select id="cat" class="input" [(ngModel)]="state.form.category" name="category">
          <option *ngFor="let c of categories" [value]="c.value">{{ c.label }}</option>
        </select>
      </div>
      <div class="field">
        <label class="form-label" for="goal">Amount needed, in rupees</label>
        <input id="goal" class="input" type="number" inputmode="numeric" [(ngModel)]="state.form.goal_amount" name="goal_amount" min="1000" required />
        <span class="field-hint" *ngIf="state.form.goal_amount">{{ rupees(state.form.goal_amount) }}. This should match the estimate.</span>
      </div>
    </div>

    <div class="pair">
      <div class="field">
        <label class="form-label" for="city">City or town</label>
        <input id="city" class="input" type="text" [(ngModel)]="state.form.city" name="city" />
      </div>
      <div class="field">
        <label class="form-label" for="state">State</label>
        <input id="state" class="input" type="text" [(ngModel)]="state.form.state" name="state" />
      </div>
    </div>

    <div class="field">
      <label class="form-label" for="deadline">Closing date <span>(optional)</span></label>
      <input id="deadline" class="input half" type="date" [(ngModel)]="state.form.deadline" name="deadline" />
    </div>
  `,
  styleUrl: './form-part.css',
})
export class FundraisingGoalStepComponent {
  readonly state = inject(CreateFormService);
  readonly categories = CATEGORIES;
  readonly rupees = rupees;
}
