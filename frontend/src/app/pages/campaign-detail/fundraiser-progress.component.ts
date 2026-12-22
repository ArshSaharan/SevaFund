import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { CountUpDirective, FillDirective } from '../../animation';
import { Campaign } from '../../models/campaign.model';
import { percentRaised, rupees } from '../../shared/campaign-format';

/** How much has been raised, as a figure and as a bar. Both glide to the new total after a donation. */
@Component({
  selector: 'app-fundraiser-progress',
  standalone: true,
  imports: [CountUpDirective, FillDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="raised"><strong [appCount]="campaign.current_amount"></strong> raised</p>
    <div class="bar" role="progressbar" [attr.aria-valuenow]="percentRaised(campaign)" aria-valuemin="0" aria-valuemax="100" [attr.aria-label]="percentRaised(campaign) + '% of the goal raised'">
      <span [appFill]="percentRaised(campaign)"></span>
    </div>
    <p class="of">of {{ rupees(campaign.goal_amount) }}, from {{ campaign.donor_count || 0 }} {{ campaign.donor_count === 1 ? 'donor' : 'donors' }}</p>
  `,
  styles: [`
    :host { display: block; }
    .raised strong { font-family: var(--font-display); font-size: 2.5rem; font-weight: 600; letter-spacing: -0.03em; line-height: 1; }
    .raised, .of { font-variant-numeric: tabular-nums; }
    .bar { margin-block: 10px 8px; }
    .of { font-size: 1rem; color: var(--ink-3); }
  `],
})
export class FundraiserProgressComponent {
  @Input({ required: true }) campaign!: Campaign;
  readonly percentRaised = percentRaised;
  readonly rupees = rupees;
}
