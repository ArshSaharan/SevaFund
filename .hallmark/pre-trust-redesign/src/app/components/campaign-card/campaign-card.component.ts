import { AfterViewInit, Component, ElementRef, Input, NgZone, OnDestroy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { Campaign } from '../../models/campaign.model';
import { isBrowser, prefersReducedMotion } from '../../animation';

@Component({
  selector: 'app-campaign-card',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <article class="campaign-card">
      <div class="card-image-wrap">
        <img
          [src]="campaign.cover_image_url || '/assets/default-campaign.jpg'"
          alt=""
          class="card-img"
          loading="lazy"
          onerror="this.src='/assets/default-campaign.jpg'"
        />
        <span class="category-pill">{{ categoryLabel }}</span>
        <span class="verified-pill" *ngIf="trustScore >= 80">
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v6c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6zM9 12l2 2 4-4"/></svg>
          Verified
        </span>
      </div>

      <div class="card-body">
        <p class="place" *ngIf="campaign.hospital_name || campaign.city">
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><path d="M12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"/></svg>
          <span>{{ campaign.hospital_name || campaign.city }}</span>
        </p>

        <h3 class="campaign-title">
          <!-- Stretched link: the whole card is clickable, but only the title is announced -->
          <a [routerLink]="['/campaigns', campaign.id]" class="card-link">{{ campaign.title }}</a>
        </h3>
        <p class="campaign-desc">{{ shortDescription }}</p>

        <div class="progress-section">
          <div class="progress-track" role="progressbar" [attr.aria-valuenow]="progress" aria-valuemin="0" aria-valuemax="100" [attr.aria-label]="progress + '% funded'">
            <div class="progress-fill" [style.width.%]="filled() ? progress : 0"></div>
          </div>
          <p class="funding">
            <span class="raised">₹{{ formatINR(campaign.current_amount) }} raised</span>
            <span class="goal">of ₹{{ formatINR(campaign.goal_amount) }}</span>
          </p>
        </div>

        <div class="card-footer">
          <span class="meta"><strong>{{ campaign.donor_count || 0 }}</strong> {{ campaign.donor_count === 1 ? 'donor' : 'donors' }}</span>
          <span class="meta trust" *ngIf="trustScore > 0" [class.low]="trustScore < 50">Trust score <strong>{{ trustScore | number: '1.0-0' }}</strong></span>
          <span class="tax-tag" *ngIf="campaign.is_80g_tax_exempt">80G</span>
        </div>
      </div>
    </article>
  `,
  styles: [`
    :host { display: block; height: 100%; }

    .campaign-card {
      position: relative;
      display: flex;
      flex-direction: column;
      height: 100%;
      overflow: hidden;
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: var(--radius-xl);
      box-shadow: 0 1px 2px color-mix(in oklab, var(--shadow-tint) 5%, transparent);
      transition: transform 0.35s var(--ease-out), box-shadow 0.35s var(--ease-out);
    }

    .campaign-card:hover,
    .campaign-card:focus-within {
      transform: translateY(-4px);
      box-shadow: 0 24px 48px -24px color-mix(in oklab, var(--shadow-tint) 40%, transparent), 0 2px 6px -2px color-mix(in oklab, var(--shadow-tint) 8%, transparent);
    }

    .card-image-wrap {
      position: relative;
      aspect-ratio: 16 / 10;
      overflow: hidden;
      background: var(--slate-100);
    }

    .card-img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      transition: transform 0.7s var(--ease-out);
    }

    .campaign-card:hover .card-img { transform: scale(1.04); }

    .category-pill,
    .verified-pill {
      position: absolute;
      top: 12px;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 5px 11px;
      border-radius: var(--radius-full);
      font-size: 12.5px;
      font-weight: 650;
      line-height: 1.2;
    }

    .category-pill {
      left: 12px;
      background: oklch(100% 0 0 / 0.94);
      color: oklch(25% 0.05 272);
    }

    .verified-pill {
      right: 12px;
      background: oklch(50% 0.12 160);
      color: #fff;
    }

    .verified-pill svg {
      fill: none;
      stroke: currentColor;
      stroke-width: 2.2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .card-body {
      display: flex;
      flex-direction: column;
      flex: 1;
      gap: 8px;
      padding: 18px 20px 20px;
    }

    .place {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      font-size: 13.5px;
      font-weight: 500;
      color: var(--ink-3);
    }

    .place span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }

    .place svg {
      flex: none;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.9;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .campaign-title {
      font-size: 18px;
      font-weight: 700;
      line-height: 1.3;
      letter-spacing: -0.015em;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .card-link { color: var(--ink); }

    .card-link::after {
      content: '';
      position: absolute;
      inset: 0;
      z-index: 1;
    }

    .card-link:focus-visible { outline: none; }

    .campaign-card:has(.card-link:focus-visible) {
      outline: 2px solid var(--primary);
      outline-offset: 3px;
    }

    .campaign-desc {
      font-size: 14.5px;
      line-height: 1.5;
      color: var(--ink-2);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .progress-section {
      display: grid;
      gap: 10px;
      margin-top: auto;
      padding-top: 8px;
    }

    .progress-track {
      height: 8px;
      overflow: hidden;
      border-radius: var(--radius-full);
      background: var(--slate-100);
    }

    .progress-fill {
      height: 100%;
      border-radius: inherit;
      background: var(--leaf);
      transition: width 1.4s var(--ease-out) 0.1s;
    }

    .funding {
      display: flex;
      align-items: baseline;
      flex-wrap: wrap;
      gap: 6px;
    }

    .raised {
      font-size: 16px;
      font-weight: 750;
      color: var(--ink);
      font-variant-numeric: tabular-nums;
    }

    .goal {
      font-size: 14px;
      color: var(--ink-3);
      font-variant-numeric: tabular-nums;
    }

    .card-footer {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px 16px;
      margin-top: 6px;
      padding-top: 14px;
      border-top: 1px solid var(--line-2);
      font-size: 13.5px;
      color: var(--ink-3);
    }

    .meta strong { font-weight: 700; color: var(--ink); }
    .trust strong { color: var(--leaf); }
    .trust.low strong { color: var(--danger); }

    .tax-tag {
      margin-left: auto;
      padding: 3px 9px;
      border-radius: var(--radius-full);
      background: var(--primary-light);
      color: var(--primary);
      font-size: 12px;
      font-weight: 700;
    }

    @media (prefers-reduced-motion: reduce) {
      .campaign-card, .card-img, .progress-fill { transition: none; }
    }
  `]
})
export class CampaignCardComponent implements AfterViewInit, OnDestroy {
  @Input({ required: true }) campaign!: Campaign;

  /** The progress bar fills when the card first scrolls into view. */
  filled = signal(false);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private zone = inject(NgZone);
  private observer?: IntersectionObserver;

  ngAfterViewInit(): void {
    if (!isBrowser || prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      this.filled.set(true);
      return;
    }
    this.zone.runOutsideAngular(() => {
      this.observer = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          this.observer?.disconnect();
          this.zone.run(() => this.filled.set(true));
        }
      }, { threshold: 0.35 });
      this.observer.observe(this.host.nativeElement);
    });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }

  get categoryLabel(): string {
    const labels: Record<string, string> = {
      MEDICAL: 'Medical', EMERGENCY: 'Accident & ICU', EDUCATION: 'Education',
      COMMUNITY: 'Community', MEMORIAL: 'Memorial', ANIMALS: 'Animal rescue',
    };
    return labels[this.campaign.category] ?? (this.campaign.category || 'Cause').toLowerCase().replace(/^./, (c) => c.toUpperCase());
  }

  get trustScore(): number {
    return this.campaign.ai_trust_score ?? this.campaign.authenticity_score ?? 0;
  }

  get shortDescription(): string {
    const desc = this.campaign.short_description || this.campaign.subtitle || this.campaign.story || '';
    return desc.length > 110 ? desc.slice(0, 110) + '…' : desc;
  }

  get progress(): number {
    if (!this.campaign.goal_amount) return 0;
    return Math.min(100, Math.round((this.campaign.current_amount / this.campaign.goal_amount) * 100));
  }

  formatINR(amount: number): string {
    if (!amount) return '0';
    if (amount >= 10_000_000) return (amount / 10_000_000).toFixed(1) + 'Cr';
    if (amount >= 100_000) return (amount / 100_000).toFixed(1) + 'L';
    if (amount >= 1000) return (amount / 1000).toFixed(1) + 'K';
    return amount.toString();
  }
}
