import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { NgIf } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CountUpDirective, FillDirective } from '../../animation';
import { Campaign } from '../../models/campaign.model';
import { beneficiaryOf, categoryLabel, ownPhoto, percentRaised, placeOf, rupees, summaryOf } from '../../shared/campaign-format';

/**
 * One fundraiser as a ruled row: who and where on the left, the money on the right.
 * A photo appears only when the organiser supplied one (see ownPhoto).
 */
@Component({
  selector: 'app-campaign-row',
  standalone: true,
  imports: [NgIf, RouterLink, CountUpDirective, FillDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="row" [class.has-photo]="photo">
      <img *ngIf="photo as src" class="photo" [src]="src" alt="" loading="lazy" width="200" height="150" />

      <div class="main">
        <p class="where">{{ category }}<ng-container *ngIf="where"> · {{ where }}</ng-container></p>
        <h3><a [routerLink]="['/campaigns', campaign.id]">{{ campaign.title }}</a></h3>
        <p class="summary" *ngIf="summary">{{ summary }}</p>
        <p class="facts">
          <span *ngIf="beneficiary">For {{ beneficiary }}</span>
          <span>{{ docs }}</span>
          <span class="status-ok" *ngIf="campaign.status === 'ACTIVE'">Approved by a moderator</span>
        </p>
      </div>

      <div class="money">
        <p class="raised"><strong [appCount]="campaign.current_amount"></strong> raised</p>
        <div class="bar" role="progressbar" [attr.aria-valuenow]="percent" aria-valuemin="0" aria-valuemax="100" [attr.aria-label]="percent + '% of the goal raised'">
          <span [appFill]="percent"></span>
        </div>
        <p class="goal">of {{ rupees(campaign.goal_amount) }}, from {{ campaign.donor_count || 0 }} {{ campaign.donor_count === 1 ? 'donor' : 'donors' }}</p>
      </div>
    </article>
  `,
  styles: [`
    :host { display: block; border-top: 1px solid var(--line); }
    :host:last-child { border-bottom: 1px solid var(--line); }

    .row {
      position: relative;
      display: grid;
      grid-template-columns: minmax(0, 1fr) 280px;
      gap: 16px 56px;
      padding-block: 32px;
    }

    /* A marker slides down the edge of the row under the pointer */
    .row::before {
      content: '';
      position: absolute;
      inset: -1px auto -1px -20px;
      width: 3px;
      background: var(--primary);
      transform: scaleY(0);
      transform-origin: 50% 100%;
      transition: transform 0.5s var(--ease-out);
    }

    .row:hover::before, .row:focus-within::before { transform: scaleY(1); transform-origin: 50% 0; }

    .row.has-photo { grid-template-columns: 200px minmax(0, 1fr) 280px; column-gap: 28px; }

    .photo { width: 200px; aspect-ratio: 4 / 3; object-fit: cover; border-radius: var(--radius-sm); }

    .where { font-size: 1rem; color: var(--ink-3); }

    h3 { margin-top: 6px; max-width: 22em; font-size: clamp(1.375rem, 1.1rem + 1vw, 1.875rem); letter-spacing: -0.02em; line-height: 1.12; }
    h3 a { transition: color 0.2s ease; }
    /* The whole row is clickable; only the title is announced as the link */
    h3 a::after { content: ''; position: absolute; inset: 0; }
    .row:hover h3 a { color: var(--primary); }

    .summary { margin-top: 6px; max-width: 40em; font-size: 1.0625rem; line-height: 1.45; color: var(--ink-2); }

    .facts { display: flex; flex-wrap: wrap; gap: 2px 20px; margin-top: 10px; font-size: 1rem; color: var(--ink-3); }

    .money { padding-top: 24px; font-variant-numeric: tabular-nums; }
    .raised strong { font-family: var(--font-display); font-size: 1.875rem; font-weight: 600; letter-spacing: -0.025em; line-height: 1.1; }
    .bar { margin-block: 8px; }
    .goal { font-size: 1rem; color: var(--ink-3); }

    @media (max-width: 860px) {
      .row, .row.has-photo { grid-template-columns: minmax(0, 1fr); padding-block: 20px; }
      .photo { width: 100%; aspect-ratio: 16 / 9; }
      .money { max-width: 420px; padding-top: 0; }
    }
  `],
})
export class CampaignRowComponent {
  @Input({ required: true }) campaign!: Campaign;

  readonly rupees = rupees;

  get photo(): string | null { return ownPhoto(this.campaign.cover_image_url); }
  get category(): string { return categoryLabel(this.campaign.category); }
  get where(): string { return this.campaign.hospital_name || placeOf(this.campaign); }
  get summary(): string { return summaryOf(this.campaign); }
  get beneficiary(): string { return beneficiaryOf(this.campaign); }
  get percent(): number { return percentRaised(this.campaign); }

  get docs(): string {
    const n = this.campaign.proof_documents?.length ?? 0;
    return n ? `${n} ${n === 1 ? 'document' : 'documents'} supplied` : 'No documents supplied';
  }
}
