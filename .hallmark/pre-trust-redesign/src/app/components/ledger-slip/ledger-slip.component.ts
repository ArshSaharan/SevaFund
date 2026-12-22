import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { NgFor, NgIf } from '@angular/common';
import { LogoComponent } from '../logo/logo.component';

export interface LedgerGift {
  name: string;
  initial: string;
  /** Formatted for display, e.g. "10,000" */
  amount: string;
  /** Whole rupees, for the total */
  value: number;
  campaign: string;
  message?: string;
  when: string;
  /** 0–4: which tint the avatar wears */
  tint: number;
}

/**
 * Recent gifts as a ledger slip: a receipt with a torn edge, one line per gift and the total underneath.
 * The shadow sits on the host so the torn-edge mask cannot clip it.
 *
 *   <app-ledger-slip [gifts]="feed()"></app-ledger-slip>
 */
@Component({
  selector: 'app-ledger-slip',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgFor, NgIf, LogoComponent],
  template: `
    <div class="slip">
      <div class="head">
        <app-logo [wordmark]="false" [size]="26"></app-logo>
        <div>
          <p class="title">SevaFund ledger</p>
          <p class="sub">Recent gifts to verified fundraisers</p>
        </div>
      </div>

      <ul class="list" aria-label="Recent gifts">
        <li class="gift" *ngFor="let g of gifts">
          <span class="avatar" [attr.data-tint]="g.tint" aria-hidden="true">{{ g.initial }}</span>
          <div class="body">
            <p class="name">{{ g.name }}</p>
            <p class="to">to {{ g.campaign }}</p>
            <p class="msg" *ngIf="g.message">“{{ g.message }}”</p>
          </div>
          <div class="side">
            <p class="amt">₹{{ g.amount }}</p>
            <p class="when">{{ g.when }}</p>
          </div>
        </li>
      </ul>

      <p class="foot">
        <span>{{ gifts.length }} recent {{ gifts.length === 1 ? 'gift' : 'gifts' }}</span>
        <strong>₹{{ total }}</strong>
      </p>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      filter: drop-shadow(0 30px 34px color-mix(in oklab, var(--shadow-tint) 20%, transparent))
              drop-shadow(0 1px 1px color-mix(in oklab, var(--shadow-tint) 12%, transparent));
    }

    .slip {
      --zz: 10px;
      padding: 26px 28px calc(24px + var(--zz));
      border-radius: 20px 20px 0 0;
      background: var(--surface);
      -webkit-mask:
        linear-gradient(#000 0 0) top / 100% calc(100% - var(--zz)) no-repeat,
        conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) bottom / calc(2 * var(--zz)) var(--zz) repeat-x;
      mask:
        linear-gradient(#000 0 0) top / 100% calc(100% - var(--zz)) no-repeat,
        conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) bottom / calc(2 * var(--zz)) var(--zz) repeat-x;
    }

    .head {
      display: flex;
      align-items: center;
      gap: 12px;
      padding-bottom: 18px;
      border-bottom: 1.5px dashed var(--line);
    }

    .title { font-size: 16px; font-weight: 750; color: var(--ink); }
    .sub { font-size: 13px; color: var(--ink-3); }

    .list { list-style: none; }

    .gift {
      display: grid;
      grid-template-columns: 40px minmax(0, 1fr) auto;
      align-items: start;
      gap: 14px;
      padding-block: 15px;
      border-bottom: 1px dashed var(--line);
    }

    .avatar {
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      border-radius: 50%;
      background: var(--primary-light);
      color: var(--primary);
      font-size: 16px;
      font-weight: 750;
    }

    .avatar[data-tint='1'] { background: color-mix(in oklab, var(--accent) 24%, transparent); color: var(--accent-ink); }
    .avatar[data-tint='2'] { background: var(--leaf-soft); color: var(--leaf); }
    .avatar[data-tint='3'] { background: color-mix(in oklab, var(--danger) 14%, transparent); color: var(--danger); }
    .avatar[data-tint='4'] { background: var(--slate-100); color: var(--ink-2); }

    .body { min-width: 0; }
    .name { font-size: 15px; font-weight: 700; color: var(--ink); }

    .to,
    .msg {
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    .to { font-size: 13px; color: var(--ink-3); }
    .msg { margin-top: 4px; font-size: 13.5px; font-style: italic; color: var(--ink-2); }
    .side { text-align: right; }
    .amt { font-size: 16px; font-weight: 750; font-variant-numeric: tabular-nums; color: var(--ink); }
    .when { font-size: 12px; white-space: nowrap; color: var(--ink-3); }

    .foot {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 16px;
      margin-top: 6px;
      padding-top: 14px;
      border-top: 3px double var(--line);
      font-size: 14px;
      color: var(--ink-3);
    }

    .foot strong {
      font-size: 20px;
      font-weight: 800;
      letter-spacing: -0.02em;
      font-variant-numeric: tabular-nums;
      color: var(--ink);
    }

    @media (max-width: 640px) {
      .slip { padding-inline: 20px; }
      .gift { grid-template-columns: 36px minmax(0, 1fr) auto; gap: 12px; }
      .avatar { width: 36px; height: 36px; font-size: 15px; }
    }
  `],
})
export class LedgerSlipComponent {
  @Input({ required: true }) gifts: LedgerGift[] = [];

  get total(): string {
    return this.gifts.reduce((sum, g) => sum + g.value, 0).toLocaleString('en-IN');
  }
}
