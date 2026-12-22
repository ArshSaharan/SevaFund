import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Campaign } from '../../models/campaign.model';
import { CountUpDirective, FillDirective } from '../../animation';
import { IconComponent } from '../icon/icon.component';
import { beneficiaryOf, categoryLabel, documentLabel, ownPhoto, percentRaised, placeOf, rupees, summaryOf } from '../../shared/campaign-format';

/** A fundraiser at full size, for the home page: the person and the money first, then the facts to check. */
@Component({
  selector: 'app-campaign-panel',
  imports: [IconComponent, RouterLink, CountUpDirective, FillDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="panel">
      <div class="main">
        <p class="where">{{ category }}@if (place) { in {{ place }}}</p>
        <h3><a [routerLink]="['/campaigns', campaign.id]">{{ campaign.title }}</a></h3>
        @if (summary) {
          <p class="summary">{{ summary }}</p>
        }

        <div class="money">
          <p class="raised"><strong [appCount]="campaign.current_amount"></strong> raised</p>
          <div class="bar" role="progressbar" [attr.aria-valuenow]="percent" aria-valuemin="0" aria-valuemax="100" [attr.aria-label]="percent + '% of the goal raised'">
            <span [appFill]="percent"></span>
          </div>
          <p class="goal">of {{ rupees(campaign.goal_amount) }}, from {{ campaign.donor_count || 0 }} {{ campaign.donor_count === 1 ? 'donor' : 'donors' }}</p>
        </div>
      </div>

      <div class="side">
        @if (photo; as src) {
          <img [src]="src" alt="" loading="lazy" />
        }
        <dl>
          @if (beneficiary) {
            <div><dt>For</dt><dd>{{ beneficiary }}</dd></div>
          }
          @if (campaign.hospital_name) {
            <div><dt>Hospital</dt><dd>{{ campaign.hospital_name }}</dd></div>
          }
          <div><dt>Documents</dt><dd>{{ documents }}</dd></div>
          @if (campaign.direct_hospital_transfer) {
            <div><dt>Payout</dt><dd>To the hospital’s bank account, as requested by the organiser</dd></div>
          }
          @if (campaign.status === 'ACTIVE') {
            <div><dt>Status</dt><dd class="status-ok">Approved by a moderator</dd></div>
          }
        </dl>
        <span class="go" aria-hidden="true">Read the story
          <app-icon name="arrow" class="arrow"></app-icon>
        </span>
      </div>
    </article>
  `,
  styles: [`
    :host { display: block; }

    .panel {
      position: relative;
      display: grid;
      grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
      overflow: clip;
      border: 1px solid var(--line);
      border-radius: var(--radius-lg);
      background: var(--surface);
      transition: border-color 0.3s ease;
    }

    .panel:hover { border-color: var(--primary); }

    .main { display: flex; flex-direction: column; padding: clamp(24px, 3.4vw, 48px); }
    .where { color: var(--ink-3); }
    h3 { margin-top: 8px; font-size: clamp(1.625rem, 1.2rem + 1.5vw, 2.5rem); letter-spacing: -0.024em; line-height: 1.06; }
    /* The whole panel is clickable; only the title is announced as the link */
    h3 a::after { content: ''; position: absolute; inset: 0; z-index: 1; }
    .summary { max-width: 34em; margin-top: 14px; color: var(--ink-2); }

    .money { margin-top: auto; padding-top: 40px; font-variant-numeric: tabular-nums; }
    .raised { color: var(--ink-2); }
    .raised strong { font-family: var(--font-display); font-size: clamp(2.25rem, 1.6rem + 2.2vw, 3.5rem); font-weight: 600; letter-spacing: -0.03em; line-height: 1; color: var(--ink); }
    .bar { margin-block: 14px 10px; }
    .goal { font-size: 1rem; color: var(--ink-3); }

    .side { display: flex; flex-direction: column; padding: clamp(24px, 3.4vw, 48px); background: var(--paper-2); }
    img { width: 100%; aspect-ratio: 16 / 9; object-fit: cover; margin-bottom: 20px; border-radius: var(--radius-sm); }
    dl div { display: grid; grid-template-columns: 6.5em minmax(0, 1fr); gap: 12px; padding-block: 12px; border-bottom: 1px solid var(--line); font-size: 1rem; }
    dt { color: var(--ink-3); }
    .go { display: flex; align-items: center; gap: 8px; margin-top: auto; padding-top: 28px; font-weight: 600; color: var(--primary); }
    .panel:hover .arrow { transform: translateX(6px); }

    @media (max-width: 860px) { .panel { grid-template-columns: minmax(0, 1fr); } }
  `],
})
export class CampaignPanelComponent {
  @Input({ required: true }) campaign!: Campaign;
  readonly rupees = rupees;

  get photo(): string | null { return ownPhoto(this.campaign.cover_image_url); }
  get category(): string { return categoryLabel(this.campaign.category); }
  get place(): string { return placeOf(this.campaign); }
  get summary(): string { return summaryOf(this.campaign); }
  get beneficiary(): string { return beneficiaryOf(this.campaign); }
  get percent(): number { return percentRaised(this.campaign); }

  get documents(): string {
    const labels = (this.campaign.proof_documents ?? []).map((d) => documentLabel(d.doc_type));
    return labels.length ? [...new Set(labels)].join(', ') : 'None supplied';
  }
}
