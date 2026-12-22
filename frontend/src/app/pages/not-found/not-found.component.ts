import { ChangeDetectionStrategy, Component, OnDestroy, inject } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { RevealDirective, SplitTextDirective } from '../../animation';
import { GuillocheComponent } from '../../components/guilloche/guilloche.component';
import { MARK_COIN, MARK_HOOKS_PATH } from '../../components/logo/brand-mark';

/**
 * Shown for any address that isn't a page. The coin has come out of the S; pointing at the way home puts it back.
 */
@Component({
  selector: 'app-not-found',
  standalone: true,
  imports: [GuillocheComponent, RevealDirective, RouterLink, SplitTextDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="night lost" aria-labelledby="lost-title">
      <app-guilloche [weave]="4" [at]="0.7" [spread]="0.46"></app-guilloche>
      <div class="container grid">
        <div>
          <h1 id="lost-title" appSplit>This page doesn’t exist</h1>
          <p class="lede" appReveal [revealDelay]="0.25">
            The link may be mistyped or out of date. If it was meant to open a fundraiser, you can look for it by name.
          </p>
          <div class="actions" appReveal [revealDelay]="0.35">
            <a routerLink="/" class="btn btn-lg btn-primary home">Go to the home page</a>
            <a routerLink="/campaigns" class="btn btn-lg btn-outline">Find a fundraiser</a>
          </div>
          <p class="aside" appReveal [revealDelay]="0.45">Error 404: page not found</p>
        </div>

        <svg class="mark" viewBox="18 4 92 92" aria-hidden="true" focusable="false">
          <path class="hooks" [attr.d]="hooks"></path>
          <circle class="slot" [attr.cx]="coin.cx" [attr.cy]="coin.cy" [attr.r]="coin.r"></circle>
          <circle class="coin" [attr.cx]="coin.cx" [attr.cy]="coin.cy" [attr.r]="coin.r"></circle>
        </svg>
      </div>
    </section>
  `,
  styles: [`
    .lost { position: relative; overflow: clip; }
    app-guilloche { color: oklch(78% 0.1 285 / 0.2); mask-image: linear-gradient(90deg, rgb(0 0 0 / 0.3) 30%, #000 65%); }
    .grid {
      position: relative;
      display: grid;
      grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr);
      gap: 32px clamp(32px, 5vw, 88px);
      align-items: center;
      min-height: max(100vh, 600px);
      min-height: max(100svh, 600px);
      padding-block: calc(var(--navbar-height) + 40px) 48px;
    }
    .lede { max-width: 29em; margin-top: 26px; }
    .actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 36px; }
    .aside { margin-top: 28px; font-size: 1rem; color: var(--ink-3); }

    .mark { width: min(100%, 62svh, 480px); margin-inline: auto; }
    .hooks { fill: var(--ink); }
    .slot { fill: none; stroke: var(--line-strong); stroke-width: 0.5; }
    /* Resting on the line the S stands on, just clear of it */
    .coin { fill: var(--coin); transform: translate(46px, 33px); transition: transform 0.7s var(--ease-out); }
    .lost:has(.home:hover, .home:focus-visible) .coin { transform: none; }

    @media (max-width: 860px) {
      .grid { grid-template-columns: minmax(0, 1fr); align-content: center; }
      .mark { width: 168px; margin-inline: 0; order: -1; }
    }
    @media (prefers-reduced-motion: reduce) { .coin { transition: none; } }
  `],
})
export class NotFoundComponent implements OnDestroy {
  private meta = inject(Meta);
  readonly hooks = MARK_HOOKS_PATH;
  readonly coin = MARK_COIN;

  /** index.html invites search engines in. Every address answers with that same HTML, so this page has to opt out. */
  private robots = this.meta.getTag('name="robots"')?.content ?? 'index, follow';

  constructor() {
    this.meta.updateTag({ name: 'robots', content: 'noindex' });
  }

  ngOnDestroy(): void {
    this.meta.updateTag({ name: 'robots', content: this.robots });
  }
}
