import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../services/auth.service';
import { authInterceptor } from './auth.interceptor';
import { errorInterceptor } from './error.interceptor';

describe('errorInterceptor', () => {
  let http: HttpClient;
  let server: HttpTestingController;
  let auth: AuthService;

  beforeEach(() => {
    localStorage.removeItem('sevafund_token');
    localStorage.removeItem('sevafund_user');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    server = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    auth.token.set('token-1');
    localStorage.setItem('sevafund_token', 'token-1');
  });

  afterEach(() => {
    server.verify();
    auth.logout();
  });

  function fail(url: string, status: number, detail = 'refused'): HttpErrorResponse | undefined {
    let seen: HttpErrorResponse | undefined;
    http.get(url).subscribe({ error: (err) => (seen = err) });
    const req = server.expectOne(url);
    if (status === 0) req.error(new ProgressEvent('error'));
    else req.flush({ detail }, { status, statusText: 'x' });
    return seen;
  }

  it('signs the visitor out when the server no longer accepts their token', () => {
    fail('/api/campaigns', 401);
    expect(auth.token()).toBeNull();
    expect(localStorage.getItem('sevafund_token')).toBeNull();
  });

  it('passes every error on unchanged, so pages can still handle it', () => {
    for (const status of [0, 400, 401, 403, 404, 409, 422, 500, 503]) {
      const err = fail('/api/campaigns', status);
      expect(err).toBeInstanceOf(HttpErrorResponse);
      expect(err?.status).toBe(status);
      if (status) expect(err?.error.detail).toBe('refused');
    }
  });

  it('keeps the visitor signed in after any other failure', () => {
    for (const status of [0, 403, 404, 422, 500]) fail('/api/campaigns', status);
    expect(auth.token()).toBe('token-1');
  });

  it('keeps the current session when a sign-in attempt has the wrong password', () => {
    fail('/api/auth/login', 401);
    expect(auth.token()).toBe('token-1');
  });

  it('ignores a late 401 for a token that has since been replaced', () => {
    http.get('/api/campaigns').subscribe({ error: () => undefined });
    auth.token.set('token-2');
    server.expectOne('/api/campaigns').flush({}, { status: 401, statusText: 'x' });
    expect(auth.token()).toBe('token-2');
  });
});
