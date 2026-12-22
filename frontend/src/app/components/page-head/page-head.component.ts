import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { RevealDirective, SplitTextDirective } from '../../animation';
import { GuillocheComponent } from '../guilloche/guilloche.component';

/**
 * The band at the top of every inner page: the title, then whatever is projected (usually a .lede).
 *
 *   <app-page-head heading="Fundraisers" [weave]="5"><p class="lede">…</p></app-page-head>
 */
@Component({
  selector: 'app-page-head',
  standalone: true,
  imports: [GuillocheComponent, RevealDirective, SplitTextDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="night head">
      <app-guilloche [weave]="weave" [at]="0.62" [spread]="0.62"></app-guilloche>
      <div class="container" [style.max-width]="narrow ? '800px' : null">
        <ng-content select="[before]"></ng-content>
        <h1 appSplit [class.long]="heading.length > 45">{{ heading }}</h1>
        <div class="rest" appReveal [revealDelay]="0.25"><ng-content></ng-content></div>
      </div>
    </header>
  `,
  styles: [`
    .head { position: relative; overflow: clip; padding-block: calc(var(--navbar-height) + clamp(56px, 8vw, 112px)) clamp(44px, 6vw, 80px); }
    app-guilloche { color: oklch(78% 0.1 285 / 0.17); mask-image: linear-gradient(90deg, transparent 20%, #000 75%); }
    .container { position: relative; }
    h1 { max-width: 15em; }
    h1.long { max-width: 17em; font-size: clamp(2.125rem, 1.45rem + 2.8vw, 4rem); line-height: 1.03; }
    .rest { margin-top: 18px; }
  `],
})
export class PageHeadComponent {
  @Input({ required: true }) heading = '';
  @Input() weave = 3;
  @Input() narrow = false;
}
