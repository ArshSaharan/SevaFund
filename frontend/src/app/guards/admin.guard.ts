import { inject } from '@angular/core';
import { CanMatchFn } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from '../services/auth.service';

/**
 * Lets only moderators open the moderation page. It asks the server who is signed in instead of trusting the copy in
 * this browser's storage, which anyone can edit, and it refuses whenever the server can't confirm it.
 *
 * This is not the security boundary. The API checks the administrator role itself on every admin request
 * (require_admin in app/services/auth_dependencies.py); the guard only keeps the page out of other people's way.
 */
export const adminGuard: CanMatchFn = () => {
  const auth = inject(AuthService);
  if (!auth.token()) return false;
  return auth.fetchProfile().pipe(
    map((user) => user.role === 'ADMIN'),
    catchError(() => of(false)),
  );
};
