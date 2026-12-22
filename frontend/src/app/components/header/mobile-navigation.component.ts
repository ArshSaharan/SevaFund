import { ChangeDetectionStrategy, Component, EventEmitter, Output, inject } from '@angular/core';
import { NgFor, NgIf } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { MAIN_LINKS } from './navigation-links.component';

/** Small screens: the same links in a panel under the header, with signing in and out. The header opens and closes it. */
@Component({
  selector: 'app-mobile-navigation',
  standalone: true,
  imports: [NgFor, NgIf, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav id="mobile-menu" class="mobile-menu" aria-label="Main">
      <a *ngFor="let l of links" [routerLink]="l.path" routerLinkActive="active" (click)="closed.emit()">{{ l.label }}</a>
      <a *ngIf="auth.isAdmin()" routerLink="/admin" (click)="closed.emit()">Moderation</a>
      <a routerLink="/create" (click)="closed.emit()">Start a fundraiser</a>
      <button *ngIf="!auth.currentUser()" type="button" (click)="closed.emit(); signIn.emit()">Sign in</button>
      <button *ngIf="auth.currentUser()" type="button" (click)="closed.emit(); auth.logout()">Sign out</button>
    </nav>
  `,
  styles: [`
    :host { display: contents; }

    .mobile-menu {
      display: grid;
      padding: 4px 18px 14px;
      border-top: 1px solid var(--line);
      animation: unfold 0.45s var(--ease-out);
    }

    .mobile-menu > * { animation: step-in 0.5s var(--ease-out) backwards; }
    .mobile-menu > :nth-child(2) { animation-delay: 0.04s; }
    .mobile-menu > :nth-child(3) { animation-delay: 0.08s; }
    .mobile-menu > :nth-child(4) { animation-delay: 0.12s; }
    .mobile-menu > :nth-child(n + 5) { animation-delay: 0.16s; }
    .mobile-menu > :last-child { border-bottom: 0; }
    @keyframes unfold { from { clip-path: inset(0 0 100% 0); } to { clip-path: inset(0); } }
    @keyframes step-in { from { opacity: 0; transform: translateY(12px); } }

    .mobile-menu a, .mobile-menu button {
      display: flex;
      align-items: center;
      min-height: 52px;
      border: 0;
      border-bottom: 1px solid var(--line-2);
      background: none;
      font-size: 1.125rem;
      text-align: left;
      cursor: pointer;
    }

    .mobile-menu .active { font-weight: 600; }
  `],
})
export class MobileNavigationComponent {
  @Output() readonly closed = new EventEmitter<void>();
  @Output() readonly signIn = new EventEmitter<void>();
  readonly auth = inject(AuthService);
  readonly links = MAIN_LINKS;
}
