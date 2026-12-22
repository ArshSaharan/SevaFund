import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { NgFor } from '@angular/common';
import { RouterLink } from '@angular/router';
import { RevealDirective } from '../../animation/reveal.directive';

export interface CauseTile {
  title: string;
  blurb: string;
  /** 24 × 24 stroked path data */
  icon: string;
  image: string;
  /** object-position for the photograph, so the subject stays in frame at every tile shape */
  focus: string;
  link: string;
  query?: Record<string, string>;
}

/**
 * A photographic mosaic of causes: the first tile stands tall beside a 2 × 2 grid of the rest.
 * Each tile is a link into the fundraiser list, filtered to that cause.
 *
 *   <app-cause-mosaic [items]="causes"></app-cause-mosaic>
 */
@Component({
  selector: 'app-cause-mosaic',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgFor, RouterLink, RevealDirective],
  template: `
    <ul class="grid" appReveal="scale" [revealStagger]="0.08">
      <li *ngFor="let c of items; let i = index" [class.lead]="i === 0">
        <a [routerLink]="c.link" [queryParams]="c.query" class="tile">
          <img class="img" [src]="c.image" alt="" loading="lazy" [style.object-position]="c.focus" />
          <span class="shade" aria-hidden="true"></span>
          <span class="icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20"><path [attr.d]="c.icon" /></svg>
          </span>
          <span class="body">
            <span class="title">{{ c.title }}</span>
            <span class="blurb">{{ c.blurb }}</span>
          </span>
          <span class="go" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18"><path d="M7 17 17 7M8 7h9v9" /></svg>
          </span>
        </a>
      </li>
    </ul>
  `,
  styles: [`
    :host { display: block; }

    .grid {
      display: grid;
      grid-template-columns: minmax(0, 1.3fr) repeat(2, minmax(0, 1fr));
      grid-template-rows: repeat(2, clamp(230px, 21vw, 290px));
      gap: 16px;
      list-style: none;
    }

    .lead { grid-row: span 2; }

    .tile {
      position: relative;
      isolation: isolate;
      display: block;
      height: 100%;
      overflow: hidden;
      border-radius: 24px;
      background: var(--night);
      color: oklch(100% 0 0);
    }

    .img {
      position: absolute;
      inset: 0;
      z-index: -2;
      width: 100%;
      height: 100%;
      object-fit: cover;
      transition: transform 0.9s var(--ease-out);
    }

    .shade {
      position: absolute;
      inset: 0;
      z-index: -1;
      background: linear-gradient(to top, oklch(15% 0.05 276 / 0.9), oklch(15% 0.05 276 / 0.45) 40%, transparent 68%);
    }

    svg {
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .icon {
      position: absolute;
      top: 16px;
      left: 16px;
      display: grid;
      place-items: center;
      width: 42px;
      height: 42px;
      border-radius: 50%;
      background: oklch(100% 0 0 / 0.92);
      color: oklch(32% 0.13 280);
    }

    .body {
      position: absolute;
      left: 22px;
      right: 76px;
      bottom: 20px;
      display: grid;
      gap: 4px;
    }

    .title {
      font-size: clamp(1.25rem, 1.7vw, 1.5rem);
      font-weight: 750;
      line-height: 1.15;
      letter-spacing: -0.02em;
    }

    .lead .title { font-size: clamp(1.75rem, 2.6vw, 2.375rem); }

    .blurb {
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      max-width: 32ch;
      font-size: 14.5px;
      line-height: 1.45;
      color: oklch(100% 0 0 / 0.82);
    }

    .lead .blurb { font-size: 16px; }

    .go {
      position: absolute;
      right: 18px;
      bottom: 20px;
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border: 1px solid oklch(100% 0 0 / 0.35);
      border-radius: 50%;
      background: oklch(100% 0 0 / 0.14);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      transition: background-color 0.3s ease, color 0.3s ease, border-color 0.3s ease, transform 0.45s var(--ease-out);
    }

    .tile:hover .img,
    .tile:focus-visible .img { transform: scale(1.06); }

    .tile:hover .go,
    .tile:focus-visible .go {
      border-color: transparent;
      background: var(--accent);
      color: var(--on-accent);
      transform: rotate(45deg);
    }

    .tile:focus-visible { outline: 3px solid var(--accent); outline-offset: 3px; }

    @media (max-width: 1080px) {
      .grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        grid-template-rows: 320px repeat(2, 240px);
      }

      .lead { grid-row: auto; grid-column: 1 / -1; }
    }

    @media (max-width: 640px) {
      .grid {
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: none;
        grid-auto-rows: 220px;
      }

      .lead { grid-column: auto; }
    }

    @media (prefers-reduced-motion: reduce) {
      .img, .go { transition: none; }
    }
  `],
})
export class CauseMosaicComponent {
  @Input({ required: true }) items: CauseTile[] = [];
}
