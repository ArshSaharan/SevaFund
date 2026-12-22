import { ChangeDetectionStrategy, Component, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { KeepFocusDirective } from '../../components/dialog/keep-focus.directive';
import { apiErrorMessage } from '../../errors/api-error';
import { AuthService } from '../../services/auth.service';

const NOT_A_MODERATOR = 'That email and password don’t match a moderator account.';

/** What /admin shows to anyone who isn't signed in as a moderator (see app.routes.ts and admin.guard.ts). */
@Component({
  selector: 'app-admin-sign-in',
  imports: [FormsModule, KeepFocusDirective],
  template: `
    <div class="admin-page container">
      <div class="admin-header-strip">
        <h1>Moderation</h1>
        <p class="portal-desc">Decide on fundraisers, look up donations and see the log of past decisions.</p>
      </div>

      <div class="admin-gate-card">
        <h2>Moderator sign-in</h2>
        <p class="gate-desc">This area is for SevaFund moderators.</p>

        <form (ngSubmit)="signIn()">
          <div class="form-group">
            <label class="form-label" for="mod-email">Email</label>
            <input
              id="mod-email"
              type="email"
              class="input"
              [(ngModel)]="email"
              name="email"
              autocomplete="username"
              required
              placeholder="you@organisation.in"
              />
          </div>
          <div class="form-group mt-3">
            <label class="form-label" for="mod-password">Password</label>
            <input
              id="mod-password"
              type="password"
              class="input"
              [(ngModel)]="password"
              name="password"
              autocomplete="current-password"
              required
              placeholder="••••••••"
              />
          </div>
          <button type="submit" class="btn btn-primary btn-full mt-4" appKeepFocus [disabled]="loading()">
            {{ loading() ? 'Signing in…' : 'Sign in' }}
          </button>
          @if (error()) {
            <div class="notice error mt-3" role="alert">{{ error() }}</div>
          }
        </form>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .admin-page { min-height: 80vh; padding-block: calc(var(--navbar-height) + 60px) var(--section-y); }
    .admin-page h1 { font-size: clamp(2.25rem, 1.8rem + 1.6vw, 3.25rem); }
    .admin-header-strip { margin-bottom: 28px; }
    .portal-desc { margin-top: 6px; color: var(--ink-2); }

    @keyframes settle { from { opacity: 0; transform: translateY(12px); } }
    .admin-gate-card { max-width: 440px; padding: 28px; border: 1px solid var(--line); border-radius: var(--radius-md); background: var(--surface); animation: settle 0.5s var(--ease-out) backwards; }
    .gate-desc { margin-block: 6px 20px; color: var(--ink-3); }
  `],
})
export class AdminSignInComponent {
  private auth = inject(AuthService);
  private router = inject(Router);

  email = '';
  password = '';
  loading = signal(false);
  // A saved moderator session that still ends up here means the server couldn't be asked about it.
  error = signal(this.auth.isAdmin() ? 'We couldn’t confirm your moderator account just now. Please sign in again.' : '');

  constructor() {
    // Signed in as a moderator, here or from the menu: run the route again, and the guard lets them through.
    const tokenOnArrival = this.auth.token();
    effect(() => {
      if (!this.auth.isAdmin() || this.auth.token() === tokenOnArrival) return;
      untracked(() => this.router.navigateByUrl(this.router.url, { onSameUrlNavigation: 'reload' }));
    });
  }

  signIn(): void {
    this.loading.set(true);
    this.error.set('');
    this.auth.login(this.email, this.password).subscribe({
      next: (res) => {
        this.loading.set(false);
        if (res.user.role === 'ADMIN') return;
        this.auth.endSession();
        this.error.set(NOT_A_MODERATOR);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(apiErrorMessage(err, NOT_A_MODERATOR));
      },
    });
  }
}
