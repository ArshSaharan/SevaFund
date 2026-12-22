import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { NgFor } from '@angular/common';
import { CountUpDirective, FillDirective } from '../../animation';
import { CostLine, rupees } from '../../shared/campaign-format';

/** The organiser's own costs, as a bar split by share and as a table with the total. */
@Component({
  selector: 'app-cost-breakdown',
  standalone: true,
  imports: [CountUpDirective, FillDirective, NgFor],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="cost-title">
      <h2 id="cost-title">What the money is for</h2>
      <!-- The same figures as widths: each item's share of the total -->
      <div class="split-bar" aria-hidden="true">
        <span *ngFor="let line of lines; let i = index" [style.flex-grow]="line.amount" [style.--i]="i"><i [appFill]="100" [fillDelay]="i * 0.25"></i></span>
      </div>
      <table class="table">
        <thead><tr><th scope="col">Item</th><th scope="col" class="num">Amount</th></tr></thead>
        <tbody>
          <tr *ngFor="let line of lines; let i = index"><td><i class="key" [style.--i]="i"></i>{{ line.label }}</td><td class="num" [appCount]="line.amount"></td></tr>
          <tr class="sum"><td>Total</td><td class="num">{{ rupees(total) }}</td></tr>
        </tbody>
      </table>
      <p class="field-hint">These figures are the organiser’s.</p>
    </section>
  `,
  styles: [`
    :host { display: block; }
    h2 { margin-bottom: 14px; }
    .sum td { border-bottom: 0; border-top: 2px solid var(--ink); font-weight: 600; color: var(--ink); }

    .split-bar { display: flex; gap: 3px; height: 28px; margin-bottom: 14px; }
    .split-bar span { min-width: 4px; }
    .split-bar i { display: block; height: 100%; border-radius: 4px; }
    .split-bar i, .key { background: color-mix(in oklab, var(--primary), var(--paper) calc(var(--i) * 26%)); }
    .key { display: inline-block; width: 11px; height: 11px; margin-right: 10px; border-radius: 3px; }
  `],
})
export class CostBreakdownComponent {
  @Input({ required: true }) lines: CostLine[] = [];
  readonly rupees = rupees;

  get total(): number {
    return this.lines.reduce((sum, line) => sum + line.amount, 0);
  }
}
