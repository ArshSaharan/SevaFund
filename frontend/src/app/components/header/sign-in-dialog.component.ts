import { AfterViewChecked, ChangeDetectionStrategy, Component, ElementRef, NgZone, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { apiErrorMessage } from '../../errors/api-error';
import { AuthService, SignInMethods } from '../../services/auth.service';
import { GoogleCredential, googleIdentity, loadGoogleIdentity } from '../../services/google-identity';
import { ThemeService } from '../../services/theme.service';
import { DialogComponent } from '../dialog/dialog.component';
import { KeepFocusDirective } from '../dialog/keep-focus.directive';

const GOOGLE_CLIENT_ID = '716731888527-pjc53ng4c8kbvrptjg1962o07mqge508.apps.googleusercontent.com';

type AuthMethod = 'OTP' | 'GOOGLE' | 'EMAIL';

/**
 * Signing in, or creating an account, by email, Google or a code sent to a phone. Call open() to show it.
 * The component itself stays in the page while closed, so someone who closes it to read their SMS finds their place again.
 */
@Component({
  selector: 'app-sign-in-dialog',
  imports: [DialogComponent, FormsModule, KeepFocusDirective],
  template: `
    @if (showing()) {
      <app-dialog labelledBy="auth-title" closeLabel="Close sign-in" (closed)="close()">
        <div class="auth-card-header">
          <h2 id="auth-title">{{ isRegisterMode && authMethod === 'EMAIL' ? 'Create an account' : 'Sign in' }}</h2>
          <p>You need an account to start a fundraiser. You can donate without one.</p>
        </div>
        <div class="auth-tabs" role="tablist" aria-label="How to sign in" #tabList>
          @for (tab of tabs; track tab) {
            @if (tab.value !== 'GOOGLE' || signInMethods().google) {
              <button
                type="button"
                role="tab"
                class="tab-btn"
                [id]="'auth-tab-' + tab.value"
                [class.active]="authMethod === tab.value"
                [attr.aria-selected]="authMethod === tab.value"
                [attr.aria-controls]="authMethod === tab.value ? 'auth-panel' : null"
                [attr.tabindex]="authMethod === tab.value ? 0 : -1"
                (click)="authMethod = tab.value"
                (keydown)="moveTab($event)"
              >{{ tab.label }}</button>
            }
          }
        </div>
        <!-- Mobile OTP -->
        @if (authMethod === 'OTP') {
          <div class="auth-body" role="tabpanel" id="auth-panel" [attr.aria-labelledby]="'auth-tab-' + authMethod">
            @if (phoneUnavailable()) {
              <div class="notice warn" role="status">
                Phone verification is temporarily unavailable. Please sign in with your email and password.
                <button type="button" class="text-link" (click)="authMethod = 'EMAIL'; focusOn('auth-email')">Use email &amp; password</button>
              </div>
            }
            @if (!otpSent() && !phoneUnavailable()) {
              <form (ngSubmit)="requestOtp()">
                <label class="form-label" for="auth-phone">Indian mobile number</label>
                <div class="phone-input-wrap">
                  <span class="phone-prefix">+91</span>
                  <input
                    id="auth-phone"
                    type="tel"
                    class="input phone-input"
                    [(ngModel)]="phoneNumber"
                    name="phone"
                    placeholder="98765 43210"
                    maxlength="10"
                    autocomplete="tel"
                    />
                </div>
                <button
                  type="submit"
                  class="btn btn-primary btn-full mt-4"
                  appKeepFocus
                  [disabled]="otpLoading() || !phoneNumber || phoneNumber.length < 10"
                  >
                  {{ otpLoading() ? 'Sending…' : 'Send code' }}
                </button>
              </form>
            }
            @if (otpSent()) {
              <form class="otp-stage" (ngSubmit)="submitOtp()">
                <div class="otp-notice">
                  <span>Code sent to <strong>+91 {{ phoneNumber }}</strong></span>
                  <button type="button" class="text-link" (click)="otpSent.set(false); focusOn('auth-phone')">Change number</button>
                </div>
                <label class="form-label" for="auth-otp">6-digit verification code</label>
                <input
                  id="auth-otp"
                  type="text"
                  class="input otp-input"
                  [(ngModel)]="otpCode"
                  name="otp"
                  placeholder="••••••"
                  maxlength="6"
                  inputmode="numeric"
                  autocomplete="one-time-code"
                  />
                <label class="form-label mt-3" for="auth-otp-name">Full name (optional for new accounts)</label>
                <input id="auth-otp-name" type="text" class="input" [(ngModel)]="fullName" name="full_name" placeholder="Your full name" autocomplete="name" />
                <button
                  type="submit"
                  class="btn btn-primary btn-full mt-4"
                  appKeepFocus
                  [disabled]="otpLoading() || !otpCode || otpCode.length < 4"
                  >
                  {{ otpLoading() ? 'Verifying…' : 'Sign in' }}
                </button>
              </form>
            }
          </div>
        }
        <!-- Google -->
        @if (authMethod === 'GOOGLE') {
          <div class="auth-body" role="tabpanel" id="auth-panel" [attr.aria-labelledby]="'auth-tab-' + authMethod">
            <div class="google-auth-container">
              <p class="google-intro">Sign in with your Google account.</p>
              <div id="google-signin-btn" class="google-btn-box"></div>
              @if (googleLoading()) {
                <div class="google-loading-msg">Signing you in…</div>
              }
            </div>
          </div>
        }
        <!-- Email / password -->
        @if (authMethod === 'EMAIL') {
          <div class="auth-body" role="tabpanel" id="auth-panel" [attr.aria-labelledby]="'auth-tab-' + authMethod">
            <form (ngSubmit)="submitEmailAuth()">
              <label class="form-label" for="auth-email">Email address</label>
              <input id="auth-email" type="email" class="input" [(ngModel)]="email" name="email" placeholder="name@example.com" autocomplete="email" />
              <label class="form-label mt-3" for="auth-password">Password</label>
              <input id="auth-password" type="password" class="input" [(ngModel)]="password" name="password" placeholder="••••••••" [attr.autocomplete]="isRegisterMode ? 'new-password' : 'current-password'" />
              @if (isRegisterMode) {
                <label class="form-label mt-3" for="auth-name">Your full name</label>
                <input id="auth-name" type="text" class="input" [(ngModel)]="fullName" name="full_name" placeholder="Enter your full name" autocomplete="name" />
              }
              <button type="submit" class="btn btn-primary btn-full mt-4" appKeepFocus [disabled]="emailLoading()">
                {{ emailLoading() ? 'Please wait…' : (isRegisterMode ? 'Create account' : 'Sign in') }}
              </button>
              <div class="auth-toggle-row mt-3">
                <span>{{ isRegisterMode ? 'Already registered?' : 'New to SevaFund?' }} <button type="button" class="text-link" (click)="isRegisterMode = !isRegisterMode">{{ isRegisterMode ? 'Sign in' : 'Create an account' }}</button></span>
              </div>
            </form>
          </div>
        }
        @if (authError()) {
          <div class="notice error mt-3" role="alert">{{ authError() }}</div>
        }
      </app-dialog>
    }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    @keyframes step-in { from { opacity: 0; transform: translateY(12px); } }
    .auth-body { animation: step-in 0.4s var(--ease-out); }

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
  `],
})
export class SignInDialogComponent implements AfterViewChecked {
  private authService = inject(AuthService);
  private theme = inject(ThemeService);
  private ngZone = inject(NgZone);

  readonly showing = signal(false);
  authMethod: AuthMethod = 'EMAIL';
  readonly tabs: { value: AuthMethod; label: string }[] = [
    { value: 'EMAIL', label: 'Email' },
    { value: 'GOOGLE', label: 'Google' },
    { value: 'OTP', label: 'Mobile' },
  ];
  @ViewChild('tabList') private tabList?: ElementRef<HTMLElement>;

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

  ngAfterViewChecked(): void {
    if (this.authMethod !== 'GOOGLE' || !this.showing()) {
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

  open(): void {
    this.authError.set('');
    this.phoneSendFailed.set(false);
    this.authService.getSignInMethods().subscribe({
      next: (methods) => {
        this.signInMethods.set(methods);
        if (this.authMethod === 'GOOGLE' && !methods.google) this.authMethod = 'EMAIL';
      },
      error: () => this.signInMethods.set({ primary: 'password', password: true, google: false, phone_otp: false }),
    });
    this.showing.set(true);
  }

  close(): void {
    this.showing.set(false);
  }

  /** The arrow keys, Home and End move between the tabs; Tab goes on to the fields. */
  moveTab(event: KeyboardEvent): void {
    const tabs = Array.from(this.tabList!.nativeElement.querySelectorAll<HTMLElement>('[role=tab]'));
    const at = tabs.indexOf(event.target as HTMLElement);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: -1 }[event.key];
    if (at < 0 || to === undefined) return;
    event.preventDefault();
    const tab = tabs.at(to % tabs.length)!;
    tab.click();
    tab.focus();
  }

  /** For when a press replaces the control that was pressed. The field appears with the next render. */
  focusOn(id: string): void {
    setTimeout(() => document.getElementById(id)?.focus());
  }

  requestOtp(): void {
    this.otpLoading.set(true);
    this.authError.set('');
    this.authService.sendMobileOtp(this.phoneNumber).subscribe({
      next: () => {
        this.otpSent.set(true);
        this.otpLoading.set(false);
        this.focusOn('auth-otp');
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
        this.close();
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
          this.close();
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
        this.close();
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
}
