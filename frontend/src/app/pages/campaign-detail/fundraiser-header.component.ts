import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { NgIf } from '@angular/common';
import { RouterLink } from '@angular/router';
import { PageHeadComponent } from '../../components/page-head/page-head.component';
import { Campaign } from '../../models/campaign.model';
import { summaryOf } from '../../shared/campaign-format';

/** The band at the top: the way back to the list, the title and the summary. */
@Component({
  selector: 'app-fundraiser-header',
  standalone: true,
  imports: [NgIf, PageHeadComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-head [heading]="campaign.title" [weave]="3 + (campaign.id % 5)">
      <a before routerLink="/campaigns" class="text-link back">All fundraisers</a>
      <p class="lede" *ngIf="summaryOf(campaign) as text">{{ text }}</p>
    </app-page-head>
  `,
  styles: [`
    :host { display: block; }
    .back { display: inline-block; margin-bottom: 20px; font-size: 1rem; }
  `],
})
export class FundraiserHeaderComponent {
  @Input({ required: true }) campaign!: Campaign;
  readonly summaryOf = summaryOf;
}
