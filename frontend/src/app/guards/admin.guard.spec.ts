import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../environments/environment';
import { routes } from '../app.routes';
import { authInterceptor } from '../interceptors/auth.interceptor';
import { errorInterceptor } from '../interceptors/error.interceptor';
import { AuthService, User } from '../services/auth.service';

const person = (role: User['role']): User => ({ id: 1, full_name: 'Test', role, is_identity_verified: true });
const ME = `${environment.apiUrl}/auth/me`;

/** The real routes and interceptors, with only the server replaced. */
describe('adminGuard on /admin', () => {
  let server: HttpTestingController;
  let harness: RouterTestingHarness;

  /** @param saved who this browser's storage claims is signed in */
  async function arrive(saved?: User): Promise<void> {
    if (saved) {
      localStorage.setItem('sevafund_token', 'saved-token');
      localStorage.setItem('sevafund_user', JSON.stringify(saved));
    }
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    server = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  }

  /** Answers the "who am I" requests as they come, until the navigation settles. */
  async function settle(answer?: User | number): Promise<void> {
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 5));
      for (const req of server.match(ME)) {
        if (answer === 0) req.error(new ProgressEvent('error'));
        else if (typeof answer === 'number') req.flush({ detail: 'x' }, { status: answer, statusText: 'x' });
        else req.flush(answer ?? null);
      }
      harness.detectChanges();
    }
  }

  async function open(answer?: User | number): Promise<void> {
    void TestBed.inject(Router).navigateByUrl('/admin');
    await settle(answer);
  }

  const page = () => harness.fixture.nativeElement as HTMLElement;
  const seesModeration = () => !!page().querySelector('app-admin');
  const seesSignIn = () => !!page().querySelector('app-admin-sign-in');
  const adminRequests = () => server.match((req) => req.url.includes('/admin/'));

  function submitSignIn(user: User): void {
    const auth = TestBed.inject(AuthService);
    page().querySelector('form')!.dispatchEvent(new Event('submit'));
    server.expectOne(`${environment.apiUrl}/auth/login`).flush({ access_token: `new-${auth.token()}`, token_type: 'bearer', user });
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('asks a signed-out visitor to sign in, at the same address', async () => {
    await arrive();
    await open();
    expect(seesSignIn()).toBeTrue();
    expect(seesModeration()).toBeFalse();
    expect(TestBed.inject(Router).url).toBe('/admin');
    expect(adminRequests().length).toBe(0);
  });

  it('lets a moderator in', async () => {
    await arrive(person('ADMIN'));
    await open(person('ADMIN'));
    expect(seesModeration()).toBeTrue();
    expect(adminRequests().length).toBeGreaterThan(0);
  });

  it('keeps out ordinary users and trust reviewers', async () => {
    await arrive(person('TRUST_REVIEWER'));
    await open(person('TRUST_REVIEWER'));
    expect(seesSignIn()).toBeTrue();
    expect(seesModeration()).toBeFalse();
  });

  it('believes the server, not a role edited into this browser’s storage', async () => {
    await arrive(person('ADMIN'));
    await open(person('USER'));
    expect(seesModeration()).toBeFalse();
    expect(TestBed.inject(AuthService).isAdmin()).toBeFalse();
    expect(adminRequests().length).toBe(0);
  });

  it('signs out a moderator whose session has ended', async () => {
    await arrive(person('ADMIN'));
    await open(401);
    expect(seesSignIn()).toBeTrue();
    expect(TestBed.inject(AuthService).token()).toBeNull();
  });

  it('stays closed when the server cannot be asked, and says so', async () => {
    await arrive(person('ADMIN'));
    await open(0);
    expect(seesSignIn()).toBeTrue();
    expect(page().querySelector('[role="alert"]')?.textContent).toContain('couldn’t confirm');
    expect(TestBed.inject(AuthService).token()).toBe('saved-token');
  });

  it('opens the page after a moderator signs in, and closes it when they sign out', async () => {
    await arrive();
    await open();
    submitSignIn(person('ADMIN'));
    await settle(person('ADMIN'));
    expect(seesModeration()).toBeTrue();

    adminRequests();
    TestBed.inject(AuthService).logout();
    await settle();
    expect(seesModeration()).toBeFalse();
    expect(seesSignIn()).toBeTrue();
  });

  it('turns away an ordinary account that signs in there', async () => {
    await arrive();
    await open();
    submitSignIn(person('USER'));
    await settle(person('USER'));
    expect(seesSignIn()).toBeTrue();
    expect(page().querySelector('[role="alert"]')?.textContent).toContain('don’t match a moderator account');
    expect(TestBed.inject(AuthService).token()).toBeNull();
  });
});
