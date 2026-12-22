import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, HostListener, NgZone, OnDestroy, ViewChild, inject, signal } from '@angular/core';
import { NavigationStart, Router, RouterLink } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { ThemeService } from '../../services/theme.service';
import { IconComponent } from '../icon/icon.component';
import { LogoComponent } from '../logo/logo.component';
import { MobileNavigationComponent } from './mobile-navigation.component';
import { NavigationLinksComponent } from './navigation-links.component';
import { SignInDialogComponent } from './sign-in-dialog.component';

/** The bar at the top of every page. It steps aside on the way down and comes back on the way up. */
@Component({
  selector: 'app-header',
  imports: [IconComponent, LogoComponent, MobileNavigationComponent, NavigationLinksComponent, RouterLink, SignInDialogComponent],
  template: `
    <header class="site-header" #header [class.away]="away() && !menuOpen()" (focusin)="away.set(false)">
      <div class="inner">
        <a routerLink="/" class="brand" aria-label="SevaFund home"><app-logo></app-logo></a>

        <app-navigation-links></app-navigation-links>

        <div class="actions">
          <button
            type="button"
            class="icon-btn"
            (click)="theme.toggle()"
            [attr.aria-label]="theme.theme() === 'dark' ? 'Use light theme' : 'Use dark theme'"
            [attr.title]="theme.theme() === 'dark' ? 'Light theme' : 'Dark theme'"
            >
            <app-icon [name]="theme.theme() === 'dark' ? 'sun' : 'moon'" [size]="20"></app-icon>
          </button>

          @if (authService.currentUser(); as user) {
            <span class="user">
              @if (!authService.isAdmin()) {
                <span class="user-name">{{ user.full_name }}</span>
              }
              <button class="text-link" type="button" (click)="authService.logout()">Sign out</button>
            </span>
          }
          @if (!authService.currentUser()) {
            <button class="btn btn-ghost btn-sm sign-in" type="button" (click)="signInDialog.open()">Sign in</button>
          }

          <a routerLink="/create" class="btn btn-primary btn-sm start">Start a fundraiser</a>

          <button type="button" #menuToggle class="btn btn-outline btn-sm menu-toggle" (click)="toggleMenu()" [attr.aria-expanded]="menuOpen()" aria-controls="mobile-menu">
            {{ menuOpen() ? 'Close' : 'Menu' }}
          </button>
        </div>
      </div>

      @if (menuOpen()) {
        <app-mobile-navigation (closed)="closeMenu()" (signIn)="menuToggle.focus(); signInDialog.open()"></app-mobile-navigation>
      }
    </header>

    <app-sign-in-dialog #signInDialog></app-sign-in-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: contents; }

    .site-header {
      position: fixed;
      top: 12px;
      left: 50%;
      z-index: 100;
      width: min(100% - 24px, var(--container-max));
      translate: -50% 0;
      overflow: clip;
      border: 1px solid var(--line);
      border-radius: var(--radius-lg);
      background: color-mix(in oklab, var(--paper) 94%, transparent);
      backdrop-filter: blur(14px) saturate(1.4);
      animation: arrive 0.9s var(--ease-out) 0.15s backwards;
      transition: translate 0.55s var(--ease-out);
    }

    /* Going down the page the bar steps aside; going up it comes back */
    .site-header.away { translate: -50% calc(-100% - 16px); }
    @keyframes arrive { from { transform: translateY(calc(-100% - 16px)); } }

    .inner { display: flex; align-items: center; gap: 32px; height: var(--navbar-height); padding-inline: 18px 12px; }
    .brand { display: flex; flex: none; }

    .actions { display: flex; align-items: center; gap: 8px; margin-left: auto; white-space: nowrap; }

    .icon-btn {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border: 0;
      border-radius: var(--radius-md);
      background: none;
      color: var(--ink-2);
      cursor: pointer;
    }

    .icon-btn:hover { background: var(--paper-2); color: var(--ink); }
    .icon-btn app-icon { stroke-width: 1.8; }

    .user { display: inline-flex; align-items: baseline; gap: 12px; margin-inline: 4px 8px; font-size: 1rem; }
    .user-name { max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }

    .menu-toggle { display: none; }

    @media (max-width: 1020px) { .menu-toggle { display: inline-flex; } }

    @media (max-width: 640px) {
      .inner { gap: 12px; }
      .start, .sign-in, .user { display: none; }
    }
  `],
})
export class HeaderComponent implements AfterViewInit, OnDestroy {
  readonly authService = inject(AuthService);
  readonly theme = inject(ThemeService);
  private ngZone = inject(NgZone);
  private router = inject(Router);

  @ViewChild('header') private headerRef!: ElementRef<HTMLElement>;
  @ViewChild('menuToggle') private menuToggle?: ElementRef<HTMLElement>;

  readonly menuOpen = signal(false);
  /** True while the visitor is heading down the page, when the bar gets out of the way. */
  readonly away = signal(false);
  private lastY = 0;

  private navSub: Subscription = this.router.events
    .pipe(filter((e) => e instanceof NavigationStart))
    .subscribe(() => this.closeMenu());

  /** A click outside the header closes the small-screen menu. */
  @HostListener('document:pointerdown', ['$event'])
  onDocumentPointer(event: PointerEvent): void {
    if (this.menuOpen() && !this.headerRef.nativeElement.contains(event.target as Node)) this.closeMenu();
  }

  ngAfterViewInit(): void {
    this.ngZone.runOutsideAngular(() => window.addEventListener('scroll', this.onScroll, { passive: true }));
  }

  private onScroll = (): void => {
    const y = window.scrollY;
    // Ignore the last few pixels of a settling scroll, so the bar never flickers.
    if (Math.abs(y - this.lastY) < 6) return;
    const away = y > this.lastY && y > 160;
    this.lastY = y;
    if (away !== this.away()) this.ngZone.run(() => this.away.set(away));
  };

  toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  closeMenu(): void {
    // Whoever was inside the menu goes back to its button; otherwise their place on the page would be lost.
    if (this.menuOpen() && document.getElementById('mobile-menu')?.contains(document.activeElement)) this.menuToggle?.nativeElement.focus();
    this.menuOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closeMenu();
  }

  ngOnDestroy(): void {
    window.removeEventListener('scroll', this.onScroll);
    this.navSub.unsubscribe();
  }
}
