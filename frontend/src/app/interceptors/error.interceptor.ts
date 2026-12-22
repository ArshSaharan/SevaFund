import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { isSignInUrl } from '../errors/api-error';

/**
 * The one place that reacts to a failed API call. When the server no longer accepts the visitor's token, they are
 * signed out everywhere. The error always carries on unchanged, so each page still shows it in the right spot, in the
 * words apiErrorMessage() gives it.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const sentToken = auth.token();

  return next(req).pipe(
    catchError((err: unknown) => {
      const refused = err instanceof HttpErrorResponse && err.status === 401 && !isSignInUrl(req.url);
      // Only if it is still the current token: someone may have signed in again while this request was under way.
      if (refused && sentToken && auth.token() === sentToken) auth.endSession();
      return throwError(() => err);
    }),
  );
};
