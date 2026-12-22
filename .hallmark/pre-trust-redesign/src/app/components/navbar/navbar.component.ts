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
import { NavigationEnd, NavigationStart, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { AuthService, SignInMethods } from '../../services/auth.service';
import { ThemeService } from '../../services/theme.service';
import { SmoothScrollService } from '../../services/smooth-scroll.service';
import { gsap, ScrollTrigger, isBrowser } from '../../animation/gsap';
import { LogoComponent } from '../logo/logo.component';

interface MenuItem {
  label: string;
  desc: string;
  path: string;
  query?: Record<string, string>;
  /** 24 × 24 stroked path data */
  icon: string;
}

interface Menu {
  id: 'donate' | 'fundraise' | 'about';
  label: string;
  items: MenuItem[];
  feature?: { title: string; text: string; path: string; image: string };
}

const ICON = {
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  medical: 'M12 5v14M5 12h14',
  emergency: 'M13 3 5 14h6l-1 7 8-11h-6l1-7z',
  education: 'M3 6c3-1.5 6-1.5 9 1 3-2.5 6-2.5 9-1v12c-3-1.5-6-1.5-9 1-3-2.5-6-2.5-9-1zM12 7v13',
  community: 'M9 7.5a3 3 0 1 0 6 0 3 3 0 1 0-6 0M3.5 15a3 3 0 1 0 6 0 3 3 0 1 0-6 0M14.5 15a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  animals: 'M12 12.5c2.6 0 5 2.7 4.7 5.1-.2 1.6-2.4 2-4.7 1.2-2.3.8-4.5.4-4.7-1.2-.3-2.4 2.1-5.1 4.7-5.1zM4.6 10.5a1.6 1.9 0 1 0 3.2 0 1.6 1.9 0 1 0-3.2 0M8.2 6.2a1.6 1.9 0 1 0 3.2 0 1.6 1.9 0 1 0-3.2 0M12.8 6.2a1.6 1.9 0 1 0 3.2 0 1.6 1.9 0 1 0-3.2 0M16.2 10.5a1.6 1.9 0 1 0 3.2 0 1.6 1.9 0 1 0-3.2 0',
  start: 'M12 8v8M8 12h8M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
  steps: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  shield: 'M12 3l7 3v6c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6zM9 12l2 2 4-4',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
};

const GOOGLE_CLIENT_ID = '716731888527-pjc53ng4c8kbvrptjg1962o07mqge508.apps.googleusercontent.com';

// Google Identity Services is loaded lazily, the first time the Google tab is opened.
let gsiLoader: Promise<void> | undefined;

function loadGoogleIdentity(): Promise<void> {
  if ((window as any).google?.accounts?.id) return Promise.resolve();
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
    <!-- Over a page that opens on a dark hero (html.has-hero), the header is clear until the page scrolls -->
    <header class="site-header" #header [class.menu-open]="menuOpen()">
      <div class="container header-inner">
        <a routerLink="/" class="brand" aria-label="SevaFund home"><app-logo></app-logo></a>

        <!-- Desktop navigation: three menus that open on hover or click -->
        <nav class="primary-nav" aria-label="Primary">
          <ul class="menu-list">
            <li
              *ngFor="let m of menus"
              class="menu"
              (pointerenter)="hoverOpen(m.id, $event)"
              (pointerleave)="hoverClose($event)"
              (focusout)="focusLeave($event)"
            >
              <button
                type="button"
                class="menu-trigger"
                [class.is-open]="openId() === m.id"
                [class.is-active]="isActive(m)"
                [attr.aria-expanded]="openId() === m.id"
                [attr.aria-controls]="'menu-' + m.id"
                (click)="toggleDropdown(m.id)"
              >
                {{ m.label }}
                <svg class="chev" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
              </button>

              <div class="dropdown" [id]="'menu-' + m.id" [class.open]="openId() === m.id" [class.has-feature]="!!m.feature">
                <ul class="dropdown-items">
                  <li *ngFor="let item of m.items">
                    <a [routerLink]="item.path" [queryParams]="item.query" class="dropdown-item" (click)="closeDropdown()">
                      <span class="item-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24" width="20" height="20"><path [attr.d]="item.icon" /></svg>
                      </span>
                      <span class="item-text">
                        <span class="item-label">{{ item.label }}</span>
                        <span class="item-desc">{{ item.desc }}</span>
                      </span>
                    </a>
                  </li>
                </ul>
                <a *ngIf="m.feature as f" class="dropdown-feature" [routerLink]="f.path" (click)="closeDropdown()">
                  <img [src]="f.image" alt="" loading="lazy" width="280" height="180" />
                  <span class="feature-title">{{ f.title }}</span>
                  <span class="feature-text">{{ f.text }}</span>
                </a>
              </div>
            </li>
            <li *ngIf="authService.isAdmin()" class="menu">
              <a routerLink="/admin" routerLinkActive="is-active" class="menu-trigger">Moderation</a>
            </li>
          </ul>
        </nav>

        <!-- Actions -->
        <div class="header-actions">
          <a routerLink="/campaigns" class="icon-btn search-btn" aria-label="Search fundraisers" title="Search fundraisers">
            <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4" /></svg>
          </a>

          <button
            type="button"
            class="icon-btn theme-toggle"
            (click)="toggleTheme($event)"
            [attr.aria-label]="theme.theme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
            [attr.title]="theme.theme() === 'dark' ? 'Light theme' : 'Dark theme'"
          >
            <svg *ngIf="theme.theme() === 'light'" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>
            </svg>
            <svg *ngIf="theme.theme() === 'dark'" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="4.2"/>
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>
            </svg>
          </button>

          <!-- Signed-in user -->
          <div class="user-pill" *ngIf="authService.currentUser() as user">
            <div class="user-avatar" aria-hidden="true">{{ user.full_name ? user.full_name[0] : 'U' }}</div>
            <div class="user-meta">
              <span class="user-name">{{ user.full_name }}</span>
              <span class="user-role">{{ user.role === 'ADMIN' ? 'Administrator' : 'Supporter' }}</span>
            </div>
            <button class="icon-btn logout-btn" type="button" (click)="authService.logout()" aria-label="Log out" title="Log out">
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"></path>
              </svg>
            </button>
          </div>

          <button class="btn btn-ghost btn-sm sign-in" type="button" *ngIf="!authService.currentUser()" (click)="openAuthModal()">
            Sign in
          </button>

          <a routerLink="/create" class="btn btn-primary btn-sm start-btn">Start a fundraiser</a>

          <button
            type="button"
            class="icon-btn menu-toggle"
            (click)="toggleMenu()"
            [attr.aria-expanded]="menuOpen()"
            aria-controls="mobile-menu"
            [attr.aria-label]="menuOpen() ? 'Close menu' : 'Open menu'"
          >
            <span class="burger" [class.open]="menuOpen()" aria-hidden="true"><span></span><span></span><span></span></span>
          </button>
        </div>
      </div>
    </header>

    <!-- Mobile menu: a sheet under the header, grouped like the desktop menus -->
    <div class="menu-scrim" [class.open]="menuOpen()" (click)="closeMenu()" aria-hidden="true"></div>
    <div
      id="mobile-menu"
      class="mobile-menu"
      [style.top.px]="menuTop()"
      [class.open]="menuOpen()"
      [attr.aria-hidden]="!menuOpen()"
      [attr.inert]="menuOpen() ? null : ''"
      data-lenis-prevent
    >
      <nav class="mobile-nav" aria-label="Mobile">
        <div class="mobile-group" *ngFor="let m of menus">
          <p class="mobile-heading">{{ m.label }}</p>
          <a
            *ngFor="let item of m.items"
            [routerLink]="item.path"
            [queryParams]="item.query"
            class="mobile-link"
            (click)="closeMenu()"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path [attr.d]="item.icon" /></svg>
            {{ item.label }}
          </a>
        </div>
        <a *ngIf="authService.isAdmin()" routerLink="/admin" class="mobile-link" (click)="closeMenu()">Moderation</a>
      </nav>
      <div class="mobile-foot">
        <a routerLink="/create" class="btn btn-primary btn-lg" (click)="closeMenu()">Start a fundraiser</a>
        <button *ngIf="!authService.currentUser()" type="button" class="btn btn-outline btn-lg" (click)="closeMenu(); openAuthModal()">Sign in</button>
      </div>
    </div>

    <!-- Authentication modal -->
    <div class="auth-modal-overlay" *ngIf="showAuthModal()" (click)="closeAuthModal()" data-lenis-prevent>
      <div class="auth-card" role="dialog" aria-modal="true" aria-labelledby="auth-title" (click)="$event.stopPropagation()">
        <button class="modal-close" type="button" (click)="closeAuthModal()" aria-label="Close sign-in">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>

        <div class="auth-card-header">
          <app-logo class="auth-mark" [wordmark]="false" [size]="48"></app-logo>
          <h2 id="auth-title">Welcome to SevaFund</h2>
          <p>Access your tax receipts, donor dashboard, and fundraiser management</p>
        </div>

        <div class="auth-tabs" role="tablist">
          <button type="button" role="tab" class="tab-btn" [class.active]="authMethod === 'EMAIL'" [attr.aria-selected]="authMethod === 'EMAIL'" (click)="authMethod = 'EMAIL'">Email &amp; password</button>
          <button *ngIf="signInMethods().google" type="button" role="tab" class="tab-btn" [class.active]="authMethod === 'GOOGLE'" [attr.aria-selected]="authMethod === 'GOOGLE'" (click)="authMethod = 'GOOGLE'">Google</button>
          <button type="button" role="tab" class="tab-btn" [class.active]="authMethod === 'OTP'" [attr.aria-selected]="authMethod === 'OTP'" (click)="authMethod = 'OTP'">Mobile OTP</button>
        </div>

        <!-- Mobile OTP -->
        <div class="auth-body" *ngIf="authMethod === 'OTP'">
          <div class="phone-unavailable" *ngIf="phoneUnavailable()" role="status">
            Phone verification is temporarily unavailable. Please sign in with your email and password.
            <button type="button" class="btn-link" (click)="authMethod = 'EMAIL'">Use email &amp; password</button>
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
              {{ otpLoading() ? 'Sending verification code…' : 'Send 6-digit OTP' }}
            </button>
          </div>

          <div *ngIf="otpSent()" class="otp-stage">
            <div class="otp-notice">
              <span>Code sent to <strong>+91 {{ phoneNumber }}</strong></span>
              <button type="button" class="btn-link" (click)="otpSent.set(false)">Change number</button>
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
              {{ otpLoading() ? 'Verifying…' : 'Verify & sign in' }}
            </button>

          </div>
        </div>

        <!-- Google -->
        <div class="auth-body" *ngIf="authMethod === 'GOOGLE'">
          <div class="google-auth-container">
            <p class="google-intro">Fast, passwordless sign-in with your Google account.</p>
            <div id="google-signin-btn" class="google-btn-box"></div>
            <div *ngIf="googleLoading()" class="google-loading-msg">Verifying credential with server…</div>
            <div class="google-security-note">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
              </svg>
              Protected by Google OAuth 2.0 Identity Services
            </div>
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
            {{ emailLoading() ? 'Processing…' : (isRegisterMode ? 'Create account' : 'Sign in') }}
          </button>

          <div class="auth-toggle-row mt-3">
            <span *ngIf="!isRegisterMode">New to SevaFund? <button type="button" class="btn-link" (click)="isRegisterMode = true">Create an account</button></span>
            <span *ngIf="isRegisterMode">Already registered? <button type="button" class="btn-link" (click)="isRegisterMode = false">Sign in</button></span>
          </div>
        </div>

        <div class="auth-error-banner mt-3" *ngIf="authError()" role="alert">{{ authError() }}</div>
      </div>
    </div>
  `,
  styles: [`
    :host { display: contents; }

    /* ── Header bar ──────────────────────────────────────────── */
    .site-header {
      position: sticky;
      top: 0;
      z-index: 100;
      background: color-mix(in oklab, var(--surface) 92%, transparent);
      backdrop-filter: saturate(1.6) blur(14px);
      -webkit-backdrop-filter: saturate(1.6) blur(14px);
      /* The hairline is an inset shadow, not a border, so the header is exactly --navbar-height tall */
      box-shadow: inset 0 -1px var(--line);
      transition: background-color 0.35s ease, box-shadow 0.35s ease;
    }

    .site-header.is-scrolled {
      box-shadow: inset 0 -1px var(--line), 0 8px 24px -16px color-mix(in oklab, var(--shadow-tint) 45%, transparent);
    }

    /* ── Over a dark hero (the page sets html.has-hero): clear glass, light type.
       Only the --nav-* colours change; the controls below read them with their usual colour as fallback. ── */
    :host-context(.has-hero) .site-header:not(.is-scrolled):not(.menu-open) {
      --nav-ink: var(--on-night);
      --nav-ink-2: var(--on-night-2);
      --nav-hover: oklch(100% 0 0 / 0.1);
      --nav-line: oklch(100% 0 0 / 0.18);
      --nav-focus: var(--accent);
      background: transparent;
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
      box-shadow: none;
    }

    .header-inner :focus-visible { outline-color: var(--nav-focus, var(--primary)); }
    .dropdown { --nav-focus: initial; } /* the panels are light surfaces in every mode */

    .brand app-logo { color: var(--nav-ink, var(--ink)); transition: color 0.35s ease; }

    .header-inner {
      display: flex;
      align-items: center;
      gap: 28px;
      height: var(--navbar-height);
    }

    .brand {
      display: inline-flex;
      flex: none;
      border-radius: var(--radius-sm);
    }

    /* ── Primary menus ───────────────────────────────────────── */
    .primary-nav { flex: 1; min-width: 0; }

    .menu-list {
      display: flex;
      align-items: center;
      gap: 2px;
      list-style: none;
    }

    .menu { position: relative; }

    .menu-trigger {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 40px;
      padding: 0 14px;
      border: 0;
      border-radius: var(--radius-full);
      background: transparent;
      color: var(--nav-ink-2, var(--ink-2));
      font-size: 15px;
      font-weight: 600;
      cursor: pointer;
      transition: background-color 0.2s ease, color 0.2s ease;
    }

    .menu-trigger:hover,
    .menu-trigger.is-open { background: var(--nav-hover, var(--slate-100)); color: var(--nav-ink, var(--ink)); }
    .menu-trigger.is-active { color: var(--nav-ink, var(--ink)); }

    .chev {
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
      transition: transform 0.25s var(--ease-out);
    }

    .menu-trigger.is-open .chev { transform: rotate(180deg); }

    .dropdown {
      position: absolute;
      top: calc(100% + 12px);
      left: -12px;
      z-index: 10;
      display: grid;
      width: 380px;
      padding: 10px;
      border: 1px solid var(--line);
      border-radius: var(--radius-xl);
      background: var(--surface);
      box-shadow: 0 24px 48px -20px color-mix(in oklab, var(--shadow-tint) 40%, transparent), 0 2px 6px -2px color-mix(in oklab, var(--shadow-tint) 10%, transparent);
      visibility: hidden;
      opacity: 0;
      translate: 0 6px;
      transition: opacity 0.18s ease, translate 0.25s var(--ease-out), visibility 0s linear 0.25s;
    }

    /* A bridge across the gap so the pointer can travel from trigger to panel */
    .dropdown::before {
      content: '';
      position: absolute;
      inset: -14px 0 auto;
      height: 14px;
    }

    .dropdown.open {
      visibility: visible;
      opacity: 1;
      translate: 0 0;
      transition: opacity 0.18s ease, translate 0.25s var(--ease-out), visibility 0s;
    }

    .dropdown.has-feature {
      width: 660px;
      grid-template-columns: minmax(0, 1fr) 250px;
      gap: 10px;
    }

    .dropdown-items {
      list-style: none;
      display: grid;
      gap: 2px;
      align-content: start;
    }

    .dropdown-item {
      display: grid;
      grid-template-columns: 40px minmax(0, 1fr);
      align-items: center;
      gap: 12px;
      padding: 10px 12px;
      border-radius: var(--radius-md);
      transition: background-color 0.15s ease;
    }

    .dropdown-item:hover { background: var(--paper-2); }

    .item-icon {
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      border-radius: var(--radius-md);
      background: var(--primary-light);
      color: var(--primary);
    }

    .item-icon svg,
    .mobile-link svg {
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .item-text { display: grid; gap: 1px; }
    .item-label { font-size: 15px; font-weight: 650; color: var(--ink); }
    .item-desc { font-size: 13.5px; line-height: 1.4; color: var(--ink-3); }

    .dropdown-feature {
      display: grid;
      align-content: start;
      gap: 6px;
      padding: 10px;
      border-radius: var(--radius-lg);
      background: var(--paper-2);
      transition: background-color 0.2s ease;
    }

    .dropdown-feature:hover { background: var(--paper-3); }

    .dropdown-feature img {
      width: 100%;
      height: 140px;
      object-fit: cover;
      border-radius: var(--radius-md);
      margin-bottom: 6px;
    }

    .feature-title { font-size: 15px; font-weight: 700; color: var(--ink); }
    .feature-text { font-size: 13.5px; line-height: 1.45; color: var(--ink-3); }

    /* ── Actions ─────────────────────────────────────────────── */
    .header-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-left: auto;
    }

    .icon-btn {
      width: 40px;
      height: 40px;
      display: grid;
      place-items: center;
      border: 0;
      border-radius: var(--radius-full);
      background: transparent;
      color: var(--nav-ink-2, var(--ink-2));
      cursor: pointer;
      transition: background-color 0.2s ease, color 0.2s ease;
    }

    .icon-btn svg {
      fill: none;
      stroke: currentColor;
      stroke-width: 1.9;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .icon-btn:hover { background: var(--nav-hover, var(--slate-100)); color: var(--nav-ink, var(--ink)); }

    .theme-toggle svg { animation: theme-swap 0.5s var(--ease-out); }

    @keyframes theme-swap {
      from { opacity: 0; transform: rotate(-90deg) scale(0.5); }
    }

    .sign-in { font-size: 15px; color: var(--nav-ink, var(--ink)); }
    .sign-in:hover:not(:disabled) { background: var(--nav-hover, var(--slate-100)); color: var(--nav-ink, var(--ink)); }
    .start-btn { margin-left: 6px; }

    .menu-toggle { display: none; }

    .burger {
      position: relative;
      display: grid;
      gap: 4px;
      width: 18px;
    }

    .burger span {
      display: block;
      height: 2px;
      border-radius: 2px;
      background: currentColor;
      transition: transform 0.3s var(--ease-out), opacity 0.2s ease;
    }

    .burger.open span:nth-child(1) { transform: translateY(6px) rotate(45deg); }
    .burger.open span:nth-child(2) { opacity: 0; }
    .burger.open span:nth-child(3) { transform: translateY(-6px) rotate(-45deg); }

    /* User pill */
    .user-pill {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 4px 4px 4px 4px;
      border: 1px solid var(--nav-line, var(--line));
      border-radius: var(--radius-full);
    }

    .user-avatar {
      width: 32px;
      height: 32px;
      display: grid;
      place-items: center;
      border-radius: 50%;
      background: var(--primary);
      color: var(--on-primary);
      font-size: 14px;
      font-weight: 700;
    }

    .user-meta { display: grid; line-height: 1.15; padding-right: 2px; }

    .user-name {
      max-width: 120px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 13.5px;
      font-weight: 650;
      color: var(--nav-ink, var(--ink));
    }

    .user-role { font-size: 12px; color: var(--nav-ink-2, var(--ink-3)); }

    .logout-btn { width: 32px; height: 32px; }
    .logout-btn:hover { color: var(--danger); background: var(--danger-light); }

    /* ── Mobile menu ─────────────────────────────────────────── */
    .menu-scrim {
      position: fixed;
      inset: 0;
      z-index: 90;
      background: color-mix(in oklab, var(--night) 45%, transparent);
      opacity: 0;
      visibility: hidden;
      transition: opacity 0.25s ease, visibility 0s linear 0.25s;
    }

    .menu-scrim.open {
      opacity: 1;
      visibility: visible;
      transition: opacity 0.25s ease, visibility 0s;
    }

    .mobile-menu {
      position: fixed;
      top: var(--navbar-height);
      right: 0;
      bottom: 0;
      z-index: 95;
      display: flex;
      flex-direction: column;
      gap: 24px;
      width: min(420px, 100%);
      padding: 20px 20px 28px;
      overflow-y: auto;
      background: var(--surface);
      border-left: 1px solid var(--line);
      box-shadow: var(--shadow-xl);
      translate: 100% 0;
      visibility: hidden;
      transition: translate 0.35s var(--ease-out), visibility 0s linear 0.35s;
    }

    .mobile-menu.open {
      translate: 0 0;
      visibility: visible;
      transition: translate 0.35s var(--ease-out), visibility 0s;
    }

    .mobile-nav { display: grid; gap: 20px; }

    .mobile-group { display: grid; gap: 2px; }

    .mobile-heading {
      margin-bottom: 4px;
      padding: 0 12px;
      font-size: 13px;
      font-weight: 700;
      color: var(--ink-3);
    }

    .mobile-link {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 46px;
      padding: 0 12px;
      border-radius: var(--radius-md);
      font-size: 16px;
      font-weight: 600;
      color: var(--ink);
    }

    .mobile-link svg { color: var(--primary); }
    .mobile-link:hover { background: var(--paper-2); }

    .mobile-foot {
      display: grid;
      gap: 10px;
      margin-top: auto;
    }

    /* Auth modal */
    .auth-modal-overlay {
      position: fixed;
      inset: 0;
      background: color-mix(in oklab, var(--night) 62%, transparent);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
      padding: 20px;
      animation: fadeIn 0.25s ease-out;
    }

    .auth-card {
      width: 100%;
      max-width: 440px;
      max-height: calc(100vh - 40px);
      overflow-y: auto;
      background: var(--surface);
      border-radius: var(--radius-xl);
      border: 1px solid var(--line);
      box-shadow: var(--shadow-xl);
      padding: 32px 28px;
      position: relative;
      animation: fadeInUp 0.5s var(--ease-expo);
    }

    .modal-close {
      position: absolute;
      top: 14px;
      right: 14px;
      width: 32px;
      height: 32px;
      display: grid;
      place-items: center;
      background: transparent;
      border: 1px solid var(--line);
      border-radius: var(--radius-md);
      color: var(--ink-3);
      cursor: pointer;
      transition: color 0.2s ease, border-color 0.2s ease, transform 0.4s var(--ease-expo);
    }

    .modal-close:hover { color: var(--ink); border-color: var(--ink); transform: rotate(90deg); }

    .auth-card-header { text-align: center; margin-bottom: 22px; }

    .auth-mark { justify-content: center; margin-bottom: 12px; }

    .auth-card-header h2 { font-size: 26px; }
    .auth-card-header p { font-size: 13.5px; color: var(--ink-3); margin-top: 6px; line-height: 1.5; }

    .auth-tabs {
      display: flex;
      gap: 2px;
      background: var(--paper-2);
      padding: 3px;
      border: 1px solid var(--line);
      border-radius: var(--radius-md);
      margin-bottom: 22px;
    }

    .tab-btn {
      flex: 1;
      padding: 8px 10px;
      border-radius: var(--radius-sm);
      border: none;
      background: transparent;
      font-size: 12.5px;
      font-weight: 500;
      color: var(--ink-3);
      cursor: pointer;
      transition: color 0.2s ease, background-color 0.2s ease;
    }

    .tab-btn:hover { color: var(--ink); }

    .tab-btn.active {
      background: var(--surface);
      color: var(--ink);
      box-shadow: var(--shadow-sm);
    }

    .phone-input-wrap { display: flex; align-items: center; gap: 8px; }

    .phone-prefix {
      padding: 11px 14px;
      background: var(--paper-2);
      border: 1px solid var(--line);
      border-radius: var(--radius-md);
      font-family: var(--font-mono);
      font-size: 14px;
      color: var(--ink-2);
    }

    .phone-input { font-family: var(--font-mono); font-size: 15px; letter-spacing: 0.04em; }

    .otp-input {
      font-size: 22px;
      font-weight: 500;
      letter-spacing: 0.3em;
      text-align: center;
      font-family: var(--font-mono);
    }

    .otp-notice {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12.5px;
      color: var(--ink-2);
      margin-bottom: 14px;
    }

    .btn-link {
      background: none;
      border: none;
      color: var(--primary);
      font-weight: 500;
      cursor: pointer;
      text-decoration: underline;
      text-underline-offset: 0.2em;
      font-size: inherit;
    }

    .phone-unavailable {
      padding: 10px 12px;
      border-radius: var(--radius-md);
      background: var(--warning-light);
      border: 1px solid var(--warning-border);
      font-size: 13px;
      color: var(--warning);
      text-align: center;
    }

    .google-auth-container { text-align: center; padding: 10px 0; }
    .google-intro { font-size: 13.5px; color: var(--ink-2); margin-bottom: 16px; }
    .google-btn-box { display: flex; justify-content: center; min-height: 48px; }
    .google-loading-msg { font-size: 12.5px; color: var(--ink-3); margin-top: 10px; }

    .google-security-note {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 11.5px;
      color: var(--ink-3);
      margin-top: 16px;
    }

    .auth-toggle-row { text-align: center; font-size: 13px; color: var(--ink-3); }

    .auth-error-banner {
      padding: 10px 14px;
      border-radius: var(--radius-md);
      background: var(--danger-light);
      border: 1px solid var(--danger-border);
      font-size: 12.5px;
      color: var(--danger);
      text-align: center;
    }

    @media (max-width: 1080px) {
      .primary-nav { display: none; }
      .menu-toggle { display: grid; }
    }

    @media (max-width: 640px) {
      .start-btn, .sign-in, .user-meta, .search-btn { display: none; }
      .header-inner { gap: 12px; }
    }

    @media (prefers-reduced-motion: reduce) {
      .theme-toggle svg { animation: none; }
      .dropdown, .mobile-menu, .menu-scrim { transition: none; }
    }
  `]
})
export class NavbarComponent implements AfterViewInit, AfterViewChecked, OnDestroy {
  public authService = inject(AuthService);
  public theme = inject(ThemeService);
  private smoothScroll = inject(SmoothScrollService);
  private ngZone = inject(NgZone);
  private router = inject(Router);

  @ViewChild('header') headerRef!: ElementRef<HTMLElement>;

  readonly menus: Menu[] = [
    {
      id: 'donate',
      label: 'Donate',
      items: [
        { label: 'All verified fundraisers', desc: 'Every cause that has passed our checks', path: '/campaigns', icon: ICON.grid },
        { label: 'Medical treatment', desc: 'Surgeries, transplants and cancer care', path: '/campaigns', query: { category: 'MEDICAL' }, icon: ICON.medical },
        { label: 'Accident & ICU', desc: 'Time-critical emergency care', path: '/campaigns', query: { category: 'EMERGENCY' }, icon: ICON.emergency },
        { label: 'Education', desc: 'Fees, books and devices for students', path: '/campaigns', query: { category: 'EDUCATION' }, icon: ICON.education },
        { label: 'Community', desc: 'Relief kits, wells and ramps', path: '/campaigns', query: { category: 'COMMUNITY' }, icon: ICON.community },
        { label: 'Animal rescue', desc: 'Shelters, surgeries and feeding drives', path: '/campaigns', query: { category: 'ANIMALS' }, icon: ICON.animals },
      ],
      feature: {
        title: 'Give with proof',
        text: 'Every fundraiser shows its trust score and hospital before you give.',
        path: '/campaigns',
        image: '/assets/photos/mother-baby-garden.jpg',
      },
    },
    {
      id: 'fundraise',
      label: 'Fundraise',
      items: [
        { label: 'Start a fundraiser', desc: 'Four short steps, no platform fee', path: '/create', icon: ICON.start },
        { label: 'How it works', desc: 'From hospital estimate to settled bill', path: '/how-it-works', icon: ICON.steps },
        { label: 'Verification & trust score', desc: 'What we check before you go live', path: '/trust', icon: ICON.shield },
      ],
    },
    {
      id: 'about',
      label: 'About',
      items: [
        { label: 'About SevaFund', desc: 'Why we built a fundraiser you can verify', path: '/about', icon: ICON.heart },
        { label: 'Trust & safety', desc: 'Weighted checks and a human in the loop', path: '/trust', icon: ICON.shield },
      ],
    },
  ];

  /** Which desktop menu is open. */
  readonly openId = signal<Menu['id'] | null>(null);
  private readonly url = signal('/');
  private hoverTimer = 0;

  menuOpen = signal(false);
  /** The drawer opens right under the header, wherever the header sits on screen. */
  readonly menuTop = signal(72);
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

  private ctx?: gsap.Context;
  private navSub?: Subscription;

  ngAfterViewInit(): void {
    this.url.set(this.router.url);
    this.navSub = this.router.events
      .pipe(filter((e) => e instanceof NavigationStart || e instanceof NavigationEnd))
      .subscribe((e) => {
        if (e instanceof NavigationStart) {
          this.closeMenu();
          this.closeDropdown();
        } else {
          this.url.set((e as NavigationEnd).urlAfterRedirects);
          // The new page may open at the top without a scroll event, so read the position again.
          if (isBrowser) this.ngZone.runOutsideAngular(() => setTimeout(() => this.syncScrolled(), 0));
        }
      });

    if (!isBrowser) return;

    this.ngZone.runOutsideAngular(() => {
      this.ctx = gsap.context(() => {
        // A soft shadow (and, on the home page, a solid surface) once the page has scrolled under the header.
        ScrollTrigger.create({
          start: 0,
          end: 'max',
          onUpdate: () => this.syncScrolled(),
        });
      });
      this.syncScrolled();
    });
  }

  private syncScrolled(): void {
    this.headerRef?.nativeElement.classList.toggle('is-scrolled', window.scrollY > 4);
  }

  /** The menu whose pages include the current route reads as active. */
  isActive(menu: Menu): boolean {
    const path = this.url().split('?')[0];
    return menu.items.some((item) => item.path !== '/' && path.startsWith(item.path));
  }

  toggleDropdown(id: Menu['id']): void {
    clearTimeout(this.hoverTimer);
    this.openId.set(this.openId() === id ? null : id);
  }

  closeDropdown(): void {
    clearTimeout(this.hoverTimer);
    this.openId.set(null);
  }

  /** Open on hover for a mouse, after a short intent delay. */
  hoverOpen(id: Menu['id'], event: PointerEvent): void {
    if (event.pointerType !== 'mouse') return;
    clearTimeout(this.hoverTimer);
    this.hoverTimer = window.setTimeout(() => this.openId.set(id), this.openId() ? 0 : 90);
  }

  hoverClose(event: PointerEvent): void {
    if (event.pointerType !== 'mouse') return;
    clearTimeout(this.hoverTimer);
    this.hoverTimer = window.setTimeout(() => this.openId.set(null), 160);
  }

  /** Close a menu when keyboard focus leaves it. */
  focusLeave(event: FocusEvent): void {
    const menu = event.currentTarget as HTMLElement;
    const next = event.relatedTarget as Node | null;
    if (!next || !menu.contains(next)) this.openId.set(null);
  }

  @HostListener('document:pointerdown', ['$event'])
  onDocumentPointer(event: PointerEvent): void {
    if (!this.openId()) return;
    const target = event.target as HTMLElement | null;
    if (!target?.closest('.menu')) this.closeDropdown();
  }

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
    const goog = (window as any).google;
    const container = document.getElementById('google-signin-btn');
    // The modal may have closed (or the tab changed) while the script was loading,
    // or an earlier load already drew the button here.
    if (!goog?.accounts?.id || !container || container.childElementCount > 0) return;

    if (!this.googleInitialized) {
      goog.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response: any) => {
          this.ngZone.run(() => this.handleGoogleCredential(response));
        },
        auto_select: false,
      });
      this.googleInitialized = true;
    }
    goog.accounts.id.renderButton(container, {
      theme: this.theme.theme() === 'dark' ? 'filled_black' : 'outline',
      size: 'large',
      width: 360,
      text: 'signin_with',
      shape: 'rectangular',
      logo_alignment: 'left',
    });
  }

  toggleTheme(event: MouseEvent): void {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.theme.toggle({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
  }

  toggleMenu(): void {
    this.menuOpen() ? this.closeMenu() : this.openMenu();
  }

  openMenu(): void {
    const bottom = this.headerRef?.nativeElement.getBoundingClientRect().bottom ?? 72;
    this.menuTop.set(Math.max(0, Math.round(bottom)));
    this.menuOpen.set(true);
    this.smoothScroll.lock();
  }

  closeMenu(): void {
    if (!this.menuOpen()) return;
    this.menuOpen.set(false);
    this.smoothScroll.unlock();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closeDropdown();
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
        this.authError.set(err?.error?.detail || 'Failed to send OTP.');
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
        this.authError.set(err?.error?.detail || 'Invalid OTP code.');
      }
    });
  }

  private handleGoogleCredential(response: any): void {
    this.googleLoading.set(true);
    this.authError.set('');
    if (response?.credential) {
      this.authService.loginWithGoogle(response.credential).subscribe({
        next: () => {
          this.googleLoading.set(false);
          this.closeAuthModal();
        },
        error: (err: any) => {
          this.googleLoading.set(false);
          this.authError.set(err?.error?.detail || 'Google sign-in failed on server.');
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
          this.authError.set(err?.error?.detail || 'Registration failed.');
        }
      });
    } else {
      this.authService.login(this.email, this.password).subscribe({
        ...done,
        error: (err) => {
          this.emailLoading.set(false);
          this.authError.set(err?.error?.detail || 'Invalid email or password.');
        }
      });
    }
  }

  ngOnDestroy(): void {
    this.navSub?.unsubscribe();
    this.ctx?.revert();
  }
}
