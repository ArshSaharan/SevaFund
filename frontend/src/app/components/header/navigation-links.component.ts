import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NgFor, NgIf } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../services/auth.service';

/** The main pages, in the order both menus show them. */
export const MAIN_LINKS = [
  { label: 'Fundraisers', path: '/campaigns' },
  { label: 'How it works', path: '/how-it-works' },
  { label: 'How we check', path: '/trust' },
  { label: 'About', path: '/about' },
];

/** The links in the header on wide screens. MobileNavigationComponent takes over on small ones. */
@Component({
  selector: 'app-navigation-links',
  standalone: true,
  imports: [NgFor, NgIf, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="links" aria-label="Main">
      <a *ngFor="let l of links" [routerLink]="l.path" routerLinkActive="active" ariaCurrentWhenActive="page">{{ l.label }}</a>
      <a *ngIf="auth.isAdmin()" routerLink="/admin" routerLinkActive="active" ariaCurrentWhenActive="page">Moderation</a>
    </nav>
  `,
  styles: [`
    :host { display: contents; }
    .links { display: flex; align-self: stretch; gap: 26px; }

    .links a {
      position: relative;
      display: inline-flex;
      align-items: center;
      font-size: 1.0625rem;
      color: var(--ink-2);
      white-space: nowrap;
      transition: color 0.2s ease;
    }

    /* The underline is drawn from the left and leaves to the right */
    .links a::after {
      content: '';
      position: absolute;
      inset: auto 0 14px;
      height: 2px;
      background: var(--primary);
      transform: scaleX(0);
      transform-origin: 100% 50%;
      transition: transform 0.45s var(--ease-out);
    }

    .links a:hover { color: var(--ink); }
    .links a:hover::after, .links a.active::after { transform: scaleX(1); transform-origin: 0 50%; }
    .links a.active { color: var(--ink); font-weight: 600; }

    @media (max-width: 1020px) { .links { display: none; } }
  `],
})
export class NavigationLinksComponent {
  readonly auth = inject(AuthService);
  readonly links = MAIN_LINKS;
}
