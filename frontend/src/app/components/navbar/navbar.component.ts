import {
  AfterViewChecked,
  AfterViewInit,
  Component,
  ElementRef,
  HostListener,
  NgZone,
  OnDestroy,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NavigationStart, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { apiErrorMessage } from '../../errors/api-error';
import { AuthService, SignInMethods } from '../../services/auth.service';
import { ThemeService } from '../../services/theme.service';
import { SmoothScrollService } from '../../services/smooth-scroll.service';
import { LogoComponent } from '../logo/logo.component';

const LINKS = [
  { label: 'Fundraisers', path: '/campaigns' },
  { label: 'How it works', path: '/how-it-works' },
  { label: 'How we check', path: '/trust' },
  { label: 'About', path: '/about' },
];

const GOOGLE_CLIENT_ID = '716731888527-pjc53ng4c8kbvrptjg1962o07mqge508.apps.googleusercontent.com';

/** The parts of Google Identity Services used here. */
interface GoogleIdentity {
  initialize(options: { client_id: string; callback: (response: GoogleCredential) => void; auto_select: boolean }): void;
  renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
}
interface GoogleCredential { credential?: string }
type GoogleWindow = Window & { google?: { accounts?: { id?: GoogleIdentity } } };
const googleIdentity = (): GoogleIdentity | undefined => (window as GoogleWindow).google?.accounts?.id;

// Google Identity Services is loaded lazily, the first time the Google tab is opened.
let gsiLoader: Promise<void> | undefined;

function loadGoogleIdentity(): Promise<void> {
  if (googleIdentity()) return Promise.resolve();
  gsiLoader ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      gsiLoader = undefined; // allow a retry next time the tab is opened
      reject(new Error('Failed to load Google Identity Services'));
    };
    document.head.appendChild(script);
  });
  return gsiLoader;
}

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, RouterLinkActive, LogoComponent],
  template: `
    <header class="site-header" #header [class.away]="away() && !menuOpen()" (focusin)="away.set(false)">
      <div class="inner">
        <a routerLink="/" class="brand" aria-label="SevaFund home"><app-logo></app-logo></a>

        <nav class="links" aria-label="Main">
          <a *ngFor="let l of links" [routerLink]="l.path" routerLinkActive="active" ariaCurrentWhenActive="page">{{ l.label }}</a>
          <a *ngIf="authService.isAdmin()" routerLink="/admin" routerLinkActive="active" ariaCurrentWhenActive="page">Moderation</a>
        </nav>

        <div class="actions">
          <button
            type="button"
            class="icon-btn"
            (click)="theme.toggle()"
            [attr.aria-label]="theme.theme() === 'dark' ? 'Use light theme' : 'Use dark theme'"
            [attr.title]="theme.theme() === 'dark' ? 'Light theme' : 'Dark theme'"
          >
            <svg *ngIf="theme.theme() === 'light'" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>
            </svg>
            <svg *ngIf="theme.theme() === 'dark'" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="4.2"/>
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>
            </svg>
          </button>

          <span class="user" *ngIf="authService.currentUser() as user">
            <span class="user-name" *ngIf="!authService.isAdmin()">{{ user.full_name }}</span>
            <button class="text-link" type="button" (click)="authService.logout()">Sign out</button>
          </span>
          <button class="btn btn-ghost btn-sm sign-in" type="button" *ngIf="!authService.currentUser()" (click)="openAuthModal()">Sign in</button>

          <a routerLink="/create" class="btn btn-primary btn-sm start">Start a fundraiser</a>

          <button type="button" class="btn btn-outline btn-sm menu-toggle" (click)="toggleMenu()" [attr.aria-expanded]="menuOpen()" aria-controls="mobile-menu">
            {{ menuOpen() ? 'Close' : 'Menu' }}
          </button>
        </div>
      </div>

      <!-- Small screens: the same links in a panel under the header -->
      <nav id="mobile-menu" class="mobile-menu" *ngIf="menuOpen()" aria-label="Main">
        <a *ngFor="let l of links" [routerLink]="l.path" routerLinkActive="active" (click)="closeMenu()">{{ l.label }}</a>
        <a *ngIf="authService.isAdmin()" routerLink="/admin" (click)="closeMenu()">Moderation</a>
        <a routerLink="/create" (click)="closeMenu()">Start a fundraiser</a>
        <button *ngIf="!authService.currentUser()" type="button" (click)="closeMenu(); openAuthModal()">Sign in</button>
        <button *ngIf="authService.currentUser()" type="button" (click)="closeMenu(); authService.logout()">Sign out</button>
      </nav>
    </header>

    <!-- Authentication modal. Clicking outside is a shortcut for the mouse; the keyboard closes it with Escape (onEscape) or the Close button. -->
    <!-- eslint-disable @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -->
    <div class="auth-modal-overlay" data-lenis-prevent *ngIf="showAuthModal()" (click)="closeAuthModal()">
      <div class="auth-card" role="dialog" aria-modal="true" aria-labelledby="auth-title" (click)="$event.stopPropagation()">
        <!-- eslint-enable @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -->
        <button class="modal-close" type="button" (click)="closeAuthModal()" aria-label="Close sign-in">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>

        <div class="auth-card-header">
          <h2 id="auth-title">{{ isRegisterMode && authMethod === 'EMAIL' ? 'Create an account' : 'Sign in' }}</h2>
          <p>You need an account to start a fundraiser. You can donate without one.</p>
        </div>

        <div class="auth-tabs" role="tablist">
          <button type="button" role="tab" class="tab-btn" [class.active]="authMethod === 'EMAIL'" [attr.aria-selected]="authMethod === 'EMAIL'" (click)="authMethod = 'EMAIL'">Email</button>
          <button *ngIf="signInMethods().google" type="button" role="tab" class="tab-btn" [class.active]="authMethod === 'GOOGLE'" [attr.aria-selected]="authMethod === 'GOOGLE'" (click)="authMethod = 'GOOGLE'">Google</button>
          <button type="button" role="tab" class="tab-btn" [class.active]="authMethod === 'OTP'" [attr.aria-selected]="authMethod === 'OTP'" (click)="authMethod = 'OTP'">Mobile</button>
        </div>

        <!-- Mobile OTP -->
        <div class="auth-body" *ngIf="authMethod === 'OTP'">
          <div class="notice warn" *ngIf="phoneUnavailable()" role="status">
            Phone verification is temporarily unavailable. Please sign in with your email and password.
            <button type="button" class="text-link" (click)="authMethod = 'EMAIL'">Use email &amp; password</button>
          </div>
          <div *ngIf="!otpSent() && !phoneUnavailable()">
            <label class="form-label" for="auth-phone">Indian mobile number</label>
            <div class="phone-input-wrap">
              <span class="phone-prefix">+91</span>
              <input
                id="auth-phone"
                type="tel"
                class="input phone-input"
                [(ngModel)]="phoneNumber"
                placeholder="98765 43210"
                maxlength="10"
                autocomplete="tel"
              />
            </div>
            <button
              type="button"
              class="btn btn-primary btn-full mt-4"
              (click)="requestOtp()"
              [disabled]="otpLoading() || !phoneNumber || phoneNumber.length < 10"
            >
              {{ otpLoading() ? 'Sending…' : 'Send code' }}
            </button>
          </div>

          <div *ngIf="otpSent()" class="otp-stage">
            <div class="otp-notice">
              <span>Code sent to <strong>+91 {{ phoneNumber }}</strong></span>
              <button type="button" class="text-link" (click)="otpSent.set(false)">Change number</button>
            </div>

            <label class="form-label" for="auth-otp">6-digit verification code</label>
            <input
              id="auth-otp"
              type="text"
              class="input otp-input"
              [(ngModel)]="otpCode"
              placeholder="••••••"
              maxlength="6"
              inputmode="numeric"
              autocomplete="one-time-code"
            />

            <label class="form-label mt-3" for="auth-otp-name">Full name (optional for new accounts)</label>
            <input id="auth-otp-name" type="text" class="input" [(ngModel)]="fullName" placeholder="Your full name" />

            <button
              type="button"
              class="btn btn-primary btn-full mt-4"
              (click)="submitOtp()"
              [disabled]="otpLoading() || !otpCode || otpCode.length < 4"
            >
              {{ otpLoading() ? 'Verifying…' : 'Sign in' }}
            </button>

          </div>
        </div>

        <!-- Google -->
        <div class="auth-body" *ngIf="authMethod === 'GOOGLE'">
          <div class="google-auth-container">
            <p class="google-intro">Sign in with your Google account.</p>
            <div id="google-signin-btn" class="google-btn-box"></div>
            <div *ngIf="googleLoading()" class="google-loading-msg">Signing you in…</div>
          </div>
        </div>

        <!-- Email / password -->
        <div class="auth-body" *ngIf="authMethod === 'EMAIL'">
          <label class="form-label" for="auth-email">Email address</label>
          <input id="auth-email" type="email" class="input" [(ngModel)]="email" placeholder="name@example.com" autocomplete="email" />

          <label class="form-label mt-3" for="auth-password">Password</label>
          <input id="auth-password" type="password" class="input" [(ngModel)]="password" placeholder="••••••••" autocomplete="current-password" />

          <ng-container *ngIf="isRegisterMode">
            <label class="form-label mt-3" for="auth-name">Your full name</label>
            <input id="auth-name" type="text" class="input" [(ngModel)]="fullName" placeholder="Enter your full name" />
          </ng-container>

          <button type="button" class="btn btn-primary btn-full mt-4" (click)="submitEmailAuth()" [disabled]="emailLoading()">
            {{ emailLoading() ? 'Please wait…' : (isRegisterMode ? 'Create account' : 'Sign in') }}
          </button>

          <div class="auth-toggle-row mt-3">
            <span *ngIf="!isRegisterMode">New to SevaFund? <button type="button" class="text-link" (click)="isRegisterMode = true">Create an account</button></span>
            <span *ngIf="isRegisterMode">Already registered? <button type="button" class="text-link" (click)="isRegisterMode = false">Sign in</button></span>
          </div>
        </div>

        <div class="notice error mt-3" *ngIf="authError()" role="alert">{{ authError() }}</div>
      </div>
    </div>
  `,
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
    .icon-btn svg { fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }

    .user { display: inline-flex; align-items: baseline; gap: 12px; margin-inline: 4px 8px; font-size: 1rem; }
    .user-name { max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }

    .menu-toggle { display: none; }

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

    /* Sign-in dialog */
    .auth-modal-overlay {
      position: fixed;
      inset: 0;
      z-index: 1000;
      display: grid;
      place-items: center;
      padding: 20px;
      overflow-y: auto;
      background: var(--scrim);
      animation: dim 0.3s ease;
    }

    @keyframes dim { from { opacity: 0; } }
    @keyframes lift { from { opacity: 0; transform: translateY(28px) scale(0.97); } }
    .auth-body { animation: step-in 0.4s var(--ease-out); }

    .auth-card {
      position: relative;
      width: 100%;
      max-width: 440px;
      padding: 28px;
      border-radius: var(--radius-lg);
      background: var(--surface);
      box-shadow: var(--shadow-pop);
      animation: lift 0.55s var(--ease-out);
    }

    .modal-close {
      position: absolute;
      top: 16px;
      right: 16px;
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

    .modal-close:hover { background: var(--paper-2); color: var(--ink); }

    .auth-card-header { margin-bottom: 18px; padding-right: 44px; }
    .auth-card-header p { margin-top: 6px; font-size: 1rem; color: var(--ink-3); }

    .auth-tabs { display: flex; gap: 20px; margin-bottom: 20px; border-bottom: 1px solid var(--line); }

    .tab-btn {
      min-height: 44px;
      margin-bottom: -1px;
      border: 0;
      border-bottom: 3px solid transparent;
      background: none;
      font-size: 1rem;
      color: var(--ink-3);
      cursor: pointer;
    }

    .tab-btn:hover { color: var(--ink); }
    .tab-btn.active { color: var(--ink); font-weight: 600; border-bottom-color: var(--primary); }

    .phone-input-wrap { display: flex; align-items: center; gap: 10px; }
    .phone-prefix { color: var(--ink-2); }
    .otp-input { font-size: 1.375rem; letter-spacing: 0.3em; font-variant-numeric: tabular-nums; }
    .otp-notice { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 14px; font-size: 1rem; }
    .google-btn-box { display: flex; min-height: 48px; margin-top: 12px; }
    .google-loading-msg { margin-top: 10px; font-size: 1rem; color: var(--ink-3); }
    .auth-toggle-row { font-size: 1rem; color: var(--ink-2); }

    @media (max-width: 1020px) {
      .links { display: none; }
      .menu-toggle { display: inline-flex; }
    }

    @media (max-width: 640px) {
      .inner { gap: 12px; }
      .start, .sign-in, .user { display: none; }
    }
  `],
})
export class NavbarComponent implements AfterViewInit, AfterViewChecked, OnDestroy {
  public authService = inject(AuthService);
  public theme = inject(ThemeService);
  private smoothScroll = inject(SmoothScrollService);
  private ngZone = inject(NgZone);
  private router = inject(Router);

  @ViewChild('header') headerRef!: ElementRef<HTMLElement>;

  readonly links = LINKS;
  menuOpen = signal(false);
  /** True while the visitor is heading down the page, when the bar gets out of the way. */
  away = signal(false);
  private lastY = 0;
  showAuthModal = signal(false);
  authMethod: 'OTP' | 'GOOGLE' | 'EMAIL' = 'EMAIL';

  // OTP state
  phoneNumber = '';
  otpCode = '';
  fullName = '';
  otpSent = signal(false);
  otpLoading = signal(false);

  // Sign-in methods offered by the server (email & password is always available and primary)
  signInMethods = signal<SignInMethods>({ primary: 'password', password: true, google: false, phone_otp: false });
  phoneUnavailable = computed(() => !this.signInMethods().phone_otp || this.phoneSendFailed());
  private phoneSendFailed = signal(false);

  // Google state
  googleLoading = signal(false);
  private googleBtnRendered = false;
  private googleInitialized = false;

  // Email state
  email = '';
  password = '';
  isRegisterMode = false;
  emailLoading = signal(false);

  authError = signal('');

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

  ngAfterViewChecked(): void {
    if (this.authMethod !== 'GOOGLE' || !this.showAuthModal()) {
      this.googleBtnRendered = false;
      return;
    }
    if (this.googleBtnRendered) return;

    // Mark as handled up front so repeated change-detection passes don't re-trigger the load.
    this.googleBtnRendered = true;
    loadGoogleIdentity()
      .then(() => this.renderGoogleButton())
      .catch(() =>
        this.ngZone.run(() =>
          this.authError.set('Could not load Google Sign-In. Check your connection or ad blocker, then reopen this tab.'),
        ),
      );
  }

  private renderGoogleButton(): void {
    const google = googleIdentity();
    const container = document.getElementById('google-signin-btn');
    // The modal may have closed (or the tab changed) while the script was loading,
    // or an earlier load already drew the button here.
    if (!google || !container || container.childElementCount > 0) return;

    if (!this.googleInitialized) {
      google.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response) => {
          this.ngZone.run(() => this.handleGoogleCredential(response));
        },
        auto_select: false,
      });
      this.googleInitialized = true;
    }
    google.renderButton(container, {
      theme: this.theme.theme() === 'dark' ? 'filled_black' : 'outline',
      size: 'large',
      width: 360,
      text: 'signin_with',
      shape: 'rectangular',
      logo_alignment: 'left',
    });
  }

  toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  closeMenu(): void {
    this.menuOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closeMenu();
    if (this.showAuthModal()) this.closeAuthModal();
  }

  openAuthModal(): void {
    this.authError.set('');
    this.phoneSendFailed.set(false);
    this.authService.getSignInMethods().subscribe({
      next: (methods) => {
        this.signInMethods.set(methods);
        if (this.authMethod === 'GOOGLE' && !methods.google) this.authMethod = 'EMAIL';
      },
      error: () => this.signInMethods.set({ primary: 'password', password: true, google: false, phone_otp: false }),
    });
    this.showAuthModal.set(true);
    this.smoothScroll.lock();
  }

  closeAuthModal(): void {
    this.showAuthModal.set(false);
    this.smoothScroll.unlock();
  }

  requestOtp(): void {
    this.otpLoading.set(true);
    this.authError.set('');
    this.authService.sendMobileOtp(this.phoneNumber).subscribe({
      next: () => {
        this.otpSent.set(true);
        this.otpLoading.set(false);
      },
      error: (err) => {
        this.otpLoading.set(false);
        if (err?.status === 503) {
          this.phoneSendFailed.set(true);
          return;
        }
        this.authError.set(apiErrorMessage(err, 'We couldn’t send the code. Please try again.'));
      }
    });
  }

  submitOtp(): void {
    this.otpLoading.set(true);
    this.authError.set('');
    this.authService.verifyMobileOtp(this.phoneNumber, this.otpCode, this.fullName || undefined).subscribe({
      next: () => {
        this.otpLoading.set(false);
        this.closeAuthModal();
      },
      error: (err) => {
        this.otpLoading.set(false);
        this.authError.set(apiErrorMessage(err, 'That code isn’t right.'));
      }
    });
  }

  private handleGoogleCredential(response: GoogleCredential): void {
    this.googleLoading.set(true);
    this.authError.set('');
    if (response?.credential) {
      this.authService.loginWithGoogle(response.credential).subscribe({
        next: () => {
          this.googleLoading.set(false);
          this.closeAuthModal();
        },
        error: (err) => {
          this.googleLoading.set(false);
          this.authError.set(apiErrorMessage(err, 'Google sign-in didn’t work.', 'Google sign-in isn’t available right now. Please use your email and password.'));
        }
      });
    } else {
      this.googleLoading.set(false);
      this.authError.set('No credential received from Google. Please try again.');
    }
  }

  submitEmailAuth(): void {
    this.emailLoading.set(true);
    this.authError.set('');
    const done = {
      next: () => {
        this.emailLoading.set(false);
        this.closeAuthModal();
      },
    };
    if (this.isRegisterMode) {
      this.authService.register({
        email: this.email,
        password: this.password,
        full_name: this.fullName || 'Supporter'
      }).subscribe({
        ...done,
        error: (err) => {
          this.emailLoading.set(false);
          this.authError.set(apiErrorMessage(err, 'We couldn’t create your account. Please check your details.'));
        }
      });
    } else {
      this.authService.login(this.email, this.password).subscribe({
        ...done,
        error: (err) => {
          this.emailLoading.set(false);
          this.authError.set(apiErrorMessage(err, 'Invalid email or password.'));
        }
      });
    }
  }

  ngOnDestroy(): void {
    window.removeEventListener('scroll', this.onScroll);
    this.navSub.unsubscribe();
  }
}
