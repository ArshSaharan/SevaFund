import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { NgIf } from '@angular/common';
import { MARK_COIN, MARK_HOOKS_PATH, TILE_MARK_TRANSFORM, TILE_RADIUS } from './brand-mark';

/**
 * The SevaFund logo: the mark on its indigo tile (a white S cradling a marigold coin), and the
 * wordmark beside it in one weight. The tile keeps its own colours on every surface; only the
 * wordmark follows the text colour.
 *
 *   <app-logo></app-logo>                    tile + wordmark
 *   <app-logo [wordmark]="false" size="40">  tile only
 *   <app-logo tone="light">                  wordmark in white, for dark surfaces
 */
@Component({
  selector: 'app-logo',
  standalone: true,
  imports: [NgIf],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg class="mark" viewBox="0 0 100 100" [attr.width]="size" [attr.height]="size" aria-hidden="true" focusable="false">
      <rect class="tile" width="100" height="100" [attr.rx]="tileRadius"></rect>
      <g [attr.transform]="markTransform">
        <path class="glyph" [attr.d]="hooks"></path>
        <circle class="coin" [attr.cx]="coin.cx" [attr.cy]="coin.cy" [attr.r]="coin.r"></circle>
      </g>
    </svg>
    <span class="word" *ngIf="wordmark">SevaFund</span>
  `,
  styles: [`
    :host {
      /* Fixed brand colours, so the tile looks the same in both themes and on the dark bands */
      --logo-tile: oklch(45% 0.2 278);
      --logo-glyph: #fff;
      --logo-coin: oklch(81% 0.165 75);
      display: inline-flex;
      align-items: center;
      gap: 10px;
      color: var(--ink);
    }

    :host([tone='light']) { color: #fff; }

    .mark { flex: none; display: block; }
    .tile { fill: var(--logo-tile); }
    .glyph { fill: var(--logo-glyph); }
    .coin { fill: var(--logo-coin); }

    .word {
      font-family: var(--font-display);
      font-size: var(--logo-size, 22px);
      font-weight: 700;
      letter-spacing: -0.025em;
      line-height: 1;
      white-space: nowrap;
      color: inherit;
    }
  `],
})
export class LogoComponent {
  @Input() wordmark = true;
  @Input() size: number | string = 32;
  @Input() tone: 'dark' | 'light' = 'dark';

  readonly hooks = MARK_HOOKS_PATH;
  readonly coin = MARK_COIN;
  readonly tileRadius = TILE_RADIUS;
  readonly markTransform = TILE_MARK_TRANSFORM;
}
