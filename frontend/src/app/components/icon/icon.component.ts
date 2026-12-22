import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/** Drawn in a 24 × 24 box, as lines. */
const ICONS = {
  arrow: 'M4 12h15M13 6l6 6-6 6',
  close: 'M18 6 6 18M6 6l12 12',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  sun: 'M7.8 12a4.2 4.2 0 1 0 8.4 0a4.2 4.2 0 1 0-8.4 0M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
};

/**
 * A line icon in the colour of the text around it. Always decoration: the control it sits in carries the name.
 *
 *   <button aria-label="Close"><app-icon name="close" [size]="16"></app-icon></button>
 *   <app-icon name="arrow" class="arrow"></app-icon>      sized and animated by .arrow in styles.css
 */
@Component({
  selector: 'app-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', '[style.width.px]': 'size', '[style.height.px]': 'size' },
  template: `<svg viewBox="0 0 24 24" focusable="false"><path [attr.d]="icons[name]"></path></svg>`,
  styles: [`
    :host { display: block; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    svg { display: block; width: 100%; height: 100%; }
  `],
})
export class IconComponent {
  @Input({ required: true }) name!: keyof typeof ICONS;
  /** In pixels. Leave it out when a class sets the size. */
  @Input() size?: number;
  readonly icons = ICONS;
}
