import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { person, provideFakeServer, signedInAs } from '../../testing/page';
import { AuthService } from './auth.service';

describe('AuthService session', () => {
  let auth: AuthService;
  let server: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    signedInAs(person('ADMIN'));
    TestBed.configureTestingModule({ providers: [provideFakeServer()] });
    auth = TestBed.inject(AuthService);
    server = TestBed.inject(HttpTestingController);
    await Promise.resolve();                               // the service checks the saved token right after it exists
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
  });

  /** What the browser does in this tab after another tab changed the shared storage. */
  const fromAnotherTab = (key: string | null) => window.dispatchEvent(new StorageEvent('storage', { key }));

  it('stays signed out when the profile arrives after signing out', () => {
    const profile = server.expectOne((r) => r.url.endsWith('/auth/me'));
    auth.logout();
    profile.flush(person('ADMIN'));
    expect(auth.currentUser()).toBeNull();
    expect(auth.isAdmin()).toBeFalse();
    expect(localStorage.getItem('sevafund_user')).toBeNull();
  });

  it('keeps the new account when the profile of the previous one arrives late', () => {
    const profile = server.expectOne((r) => r.url.endsWith('/auth/me'));
    auth.logout();
    auth.login('b@example.in', 'x').subscribe();
    server.expectOne((r) => r.url.endsWith('/auth/login'))
      .flush({ access_token: 'token-b', token_type: 'bearer', user: person('USER', { id: 8 }) });
    profile.flush(person('ADMIN'));
    expect(auth.currentUser()?.id).toBe(8);
    expect(auth.isAdmin()).toBeFalse();
  });

  it('does not sign the new account out when the previous token is refused late', () => {
    const profile = server.expectOne((r) => r.url.endsWith('/auth/me'));
    auth.token.set('token-b');
    profile.flush({ detail: 'expired' }, { status: 401, statusText: 'x' });
    expect(auth.token()).toBe('token-b');
  });

  it('signs out here when another tab signs out', () => {
    localStorage.removeItem('sevafund_token');
    localStorage.removeItem('sevafund_user');
    fromAnotherTab('sevafund_token');
    expect(auth.token()).toBeNull();
    expect(auth.currentUser()).toBeNull();
  });

  it('signs out here when another tab clears all storage', () => {
    localStorage.clear();
    fromAnotherTab(null);
    expect(auth.isAuthenticated()).toBeFalse();
  });

  it('follows another tab to a different account', () => {
    localStorage.setItem('sevafund_token', 'token-b');
    localStorage.setItem('sevafund_user', JSON.stringify(person('USER', { id: 8 })));
    fromAnotherTab('sevafund_user');
    expect(auth.token()).toBe('token-b');
    expect(auth.currentUser()?.id).toBe(8);
    expect(auth.isAdmin()).toBeFalse();
  });

  it('ignores other storage, such as a saved draft', () => {
    const before = auth.currentUser();
    fromAnotherTab('sevafund_draft');
    expect(auth.currentUser()).toBe(before);
  });
});
