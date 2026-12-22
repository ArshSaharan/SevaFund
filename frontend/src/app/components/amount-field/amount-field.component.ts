import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';

/**
 * A number field with the rupee sign inside it. Whoever uses it supplies the label.
 *
 *   <label for="give">Amount</label>
 *   <app-amount-field fieldId="give" [(amount)]="amount" [min]="10"></app-amount-field>
 */
@Component({
  selector: 'app-amount-field',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span aria-hidden="true">₹</span>
    <input
      class="input"
      type="number"
      inputmode="numeric"
      name="amount"
      [id]="fieldId"
      [attr.min]="min"
      [attr.max]="max"
      [required]="required"
      [ngModel]="amount"
      [ngModelOptions]="{ standalone: true }"
      (ngModelChange)="amountChange.emit($event)"
    />
  `,
  styles: [`
    :host { display: block; position: relative; }
    span { position: absolute; top: 50%; left: 13px; translate: 0 -50%; color: var(--ink-3); }
    .input { padding-left: 30px; font-variant-numeric: tabular-nums; }
  `],
})
export class AmountFieldComponent {
  @Input({ required: true }) fieldId = '';
  @Input({ required: true }) amount: number | null = null;
  @Input() min = 0;
  @Input() max?: number;
  @Input() required = false;
  /** An empty field is null, as from any number input. */
  @Output() readonly amountChange = new EventEmitter<number>();
}
