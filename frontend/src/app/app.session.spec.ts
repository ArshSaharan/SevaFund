import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Page, person, provideFakeServer, signedInAs } from '../testing/page';
import { AppComponent } from './app.component';

const METHODS = { primary: 'password', password: true, google: true, phone_otp: true };

/** Signing in and out, and the two menus, through the header of the whole app. */
describe('Header and sign-in', () => {
  let fixture: ComponentFixture<AppComponent>;
  let page: Page;

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    localStorage.clear();
    document.documentElement.style.overflow = '';
  });

  function start(): void {
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter([{ path: '**', children: [] }]), ...provideFakeServer()],
    });
    fixture = TestBed.createComponent(AppComponent);
    document.body.appendChild(fixture.nativeElement);
    page = new Page(fixture.nativeElement, () => fixture.detectChanges());
    page.text();
  }

  const dialog = () => page.find('[role=dialog]');
  const problem = () => page.text('[role=dialog] [role=alert]');
  const send = () => page.click('[role=dialog] .btn-primary');
  function openDialog(methods: object = METHODS): void {
    page.click('header button', 'Sign in');
    page.answer('/auth/methods', methods);
  }
  const escape = () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); };

  describe('sign-in dialog', () => {
    it('signs in with email and password', async () => {
      start();
      openDialog();
      await page.type('#auth-email', 'meera@example.in');
      await page.type('#auth-password', 'right');
      send();
      const sent = page.answer('/auth/login', { access_token: 'new-token', token_type: 'bearer', user: person() });
      expect(sent.body).toEqual({ email: 'meera@example.in', password: 'right' });
      expect(dialog()).toBeNull();
      expect(page.text('header')).toContain('Meera Nair');
      expect(page.text('header')).toContain('Sign out');
      expect(localStorage.getItem('sevafund_token')).toBe('new-token');
    });

    it('stays open and explains a wrong password', async () => {
      start();
      openDialog();
      send();
      page.answer('/auth/login', { detail: 'Invalid email or password.' }, 401);
      expect(problem()).toBe('Invalid email or password.');
      expect(page.get<HTMLButtonElement>('[role=dialog] .btn-primary').disabled).toBeFalse();
      expect(localStorage.getItem('sevafund_token')).toBeNull();
    });

    it('creates an account', async () => {
      start();
      openDialog();
      page.click('[role=dialog] button', 'Create an account');
      await page.type('#auth-email', 'new@example.in');
      await page.type('#auth-password', 'secret1');
      await page.type('#auth-name', 'New Person');
      expect(page.text('[role=dialog] h2')).toBe('Create an account');
      send();
      const sent = page.answer('/auth/register', { access_token: 't', token_type: 'bearer', user: person() }, 201);
      expect(sent.body).toEqual({ email: 'new@example.in', password: 'secret1', full_name: 'New Person' });
      expect(dialog()).toBeNull();
    });

    it('signs in with a code sent to a phone, and keeps its place if closed meanwhile', async () => {
      start();
      openDialog();
      page.click('[role=tab]', 'Mobile');
      await page.type('#auth-phone', '9876543210');
      send();
      expect(page.answer('/auth/otp/send', {}).body).toEqual({ phone_number: '9876543210' });
      escape();
      expect(dialog()).toBeNull();
      openDialog();
      expect(page.text('[role=dialog]')).toContain('+91 9876543210');
      await page.type('#auth-otp', '123456');
      send();
      const sent = page.answer('/auth/otp/verify', { access_token: 't', token_type: 'bearer', user: person() });
      expect(sent.body).toEqual(jasmine.objectContaining({ phone_number: '9876543210', otp: '123456' }));
      expect(dialog()).toBeNull();
    });

    it('offers only the ways to sign in that the server has', () => {
      start();
      openDialog({ ...METHODS, google: false, phone_otp: false });
      expect(page.find('[role=tab]', 'Google')).toBeNull();
      page.click('[role=tab]', 'Mobile');
      expect(page.text('[role=dialog] [role=status]')).toContain('temporarily unavailable');
      page.click('[role=dialog] button', 'Use email');
      expect(page.find('#auth-email')).not.toBeNull();
    });

    it('holds the page still while open, and lets go however it is closed', () => {
      start();
      const ways: [string, () => void][] = [
        ['Escape', escape],
        ['the Close button', () => page.click('[aria-label="Close sign-in"]')],
        ['a click outside', () => dialog()!.parentElement!.click()],
      ];
      for (const [way, close] of ways) {
        openDialog();
        expect(document.documentElement.style.overflow).withContext(way).toBe('hidden');
        dialog()!.click();
        expect(dialog()).withContext('a click inside').not.toBeNull();
        close();
        expect(dialog()).withContext(way).toBeNull();
        expect(document.documentElement.style.overflow).withContext(way).toBe('');
      }
    });

    it('is announced as a modal dialog with a name', () => {
      start();
      openDialog();
      expect(dialog()!.getAttribute('aria-modal')).toBe('true');
      expect(document.getElementById(dialog()!.getAttribute('aria-labelledby')!)?.textContent).toBe('Sign in');
    });
  });

  it('signs out', () => {
    signedInAs(person());
    start();
    page.click('header button', 'Sign out');
    expect(page.find('header button', 'Sign in')).not.toBeNull();
    expect(localStorage.getItem('sevafund_token')).toBeNull();
    expect(localStorage.getItem('sevafund_user')).toBeNull();
  });

  it('shows the moderation link to moderators only', () => {
    signedInAs(person('ADMIN'));
    start();
    expect(page.find('header a', 'Moderation')).not.toBeNull();
    page.click('header button', 'Sign out');
    expect(page.find('header a', 'Moderation')).toBeNull();
  });

  describe('menu on small screens', () => {
    const toggle = () => page.get('[aria-controls=mobile-menu]');
    const menu = () => page.find('#mobile-menu');

    it('opens and closes, and says which', () => {
      start();
      expect(toggle().getAttribute('aria-expanded')).toBe('false');
      toggle().click();
      expect(menu()!.textContent).toContain('How we check');
      expect(toggle().getAttribute('aria-expanded')).toBe('true');
      toggle().click();
      expect(menu()).toBeNull();
    });

    it('closes on Escape, on a press elsewhere and on going to a page', async () => {
      start();
      const elsewhere = () => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      for (const close of [escape, elsewhere]) {
        toggle().click();
        expect(menu()).not.toBeNull();
        close();
        expect(menu()).toBeNull();
      }
      toggle().click();
      menu()!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      expect(menu()).withContext('a press inside keeps it open').not.toBeNull();
      page.click('#mobile-menu a', 'About');
      await page.settle(10);
      expect(menu()).toBeNull();
      expect(TestBed.inject(Router).url).toBe('/about');
    });

    it('leads to the sign-in dialog', () => {
      start();
      toggle().click();
      page.click('#mobile-menu button', 'Sign in');
      page.answer('/auth/methods', METHODS);
      expect(menu()).toBeNull();
      expect(dialog()).not.toBeNull();
    });
  });
});
