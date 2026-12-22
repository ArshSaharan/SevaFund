import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Page, person, provideFakeServer } from '../../../testing/page';
import { AppComponent } from '../../app.component';

const METHODS = { primary: 'password', password: true, google: true, phone_otp: true };
const SIGNED_IN = { access_token: 't', token_type: 'bearer', user: person() };

/** Using the sign-in dialog without a mouse, in the whole app, because focus must also stay out of the page behind it. */
describe('Sign-in dialog by keyboard', () => {
  let fixture: ComponentFixture<AppComponent>;
  let page: Page;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter([{ path: '**', children: [] }]), ...provideFakeServer()],
    });
    fixture = TestBed.createComponent(AppComponent);
    document.body.appendChild(fixture.nativeElement);
    page = new Page(fixture.nativeElement, () => fixture.detectChanges());
    page.text();
  });
  afterEach(() => {
    fixture.destroy();
    localStorage.clear();
  });

  const at = () => document.activeElement as HTMLElement;
  const card = () => page.get('[role=dialog]');
  const trigger = () => page.get('header .sign-in');
  const submit = () => page.get<HTMLButtonElement>('[role=dialog] [type=submit]');
  /** A key press. True when the page handled it itself, false when it left it to the browser. */
  const press = (key: string, shiftKey = false) => {
    const event = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true });
    at().dispatchEvent(event);
    page.text();
    return event.defaultPrevented;
  };
  function open(methods: object = METHODS): void {
    trigger().focus();
    trigger().click();
    page.answer('/auth/methods', methods);
  }

  it('takes the focus when it opens, and has a name', () => {
    open();
    expect(at()).toBe(card());
    expect(card().getAttribute('aria-modal')).toBe('true');
    expect(page.text('#' + card().getAttribute('aria-labelledby'))).toBe('Sign in');
  });

  it('keeps Tab inside in both directions', () => {
    open();
    const close = page.get('[aria-label="Close sign-in"]');
    const last = page.get('[role=dialog] .auth-toggle-row button');
    press('Tab');
    expect(at()).withContext('from the card to the first control').toBe(close);
    expect(press('Tab')).withContext('in between, the browser moves').toBeFalse();
    press('Tab', true);
    expect(at()).withContext('backwards from the first').toBe(last);
    press('Tab');
    expect(at()).withContext('forwards from the last').toBe(close);
  });

  it('passes over what can’t be seen, such as the empty frame beside Google’s button', () => {
    open();
    const empty = document.createElement('iframe');
    empty.style.cssText = 'width: 0; height: 0; border: 0;';
    card().append(empty);
    page.get('[role=dialog] .auth-toggle-row button').focus();
    press('Tab');
    expect(at()).toBe(page.get('[aria-label="Close sign-in"]'));
  });

  it('comes back inside if the focus was lost', () => {
    open();
    at().blur();
    press('Tab');
    expect(card().contains(at())).toBeTrue();
  });

  it('puts everything behind it out of reach, and only while it is open', () => {
    const behind = () => page.all('header, main, app-footer, .skip-link').map((el) => el.closest('[inert]') !== null);
    expect(behind()).toEqual([false, false, false, false]);
    open();
    expect(behind()).toEqual([true, true, true, true]);
    expect(card().closest('[inert]')).toBeNull();
    page.get('main').focus();
    expect(card().contains(at())).toBeTrue();
    press('Escape');
    expect(behind()).toEqual([false, false, false, false]);
  });

  for (const [how, close] of [
    ['Escape', () => press('Escape')],
    ['its Close button', () => page.click('[aria-label="Close sign-in"]')],
    ['a click outside', () => page.click('app-dialog > div')],
  ] as const) {
    it(`gives the focus back when closed by ${how}`, () => {
      open();
      close();
      expect(page.find('[role=dialog]')).toBeNull();
      expect(at()).toBe(trigger());
    });
  }

  it('gives the focus to the menu button when it was opened from the small-screen menu', () => {
    const toggle = page.get('[aria-controls=mobile-menu]');
    toggle.style.display = 'inline-flex'; // the test window is as wide as a computer's
    toggle.click();
    page.get('#mobile-menu button', 'Sign in').focus();
    page.click('#mobile-menu button', 'Sign in');
    page.answer('/auth/methods', METHODS);
    expect(at()).toBe(card());
    press('Escape');
    expect(at()).toBe(toggle);
  });

  it('goes on to the page after signing in, when the button that opened it is gone', async () => {
    open();
    await page.type('#auth-email', 'meera@example.in');
    await page.type('#auth-password', 'right');
    submit().click();
    page.answer('/auth/login', SIGNED_IN);
    expect(page.find('header .sign-in')).toBeNull();
    expect(at()).toBe(page.get('main'));
  });

  it('holds the focus while signing in, sends once, and gives the button its focus back after an error', async () => {
    open();
    submit().focus();
    submit().click();
    expect(submit().textContent).toContain('Please wait');
    submit().click();
    await page.settle();
    press('Tab');
    expect(card().contains(at())).withContext('while it is loading').toBeTrue();
    at().blur();
    page.answer('/auth/login', { detail: 'Invalid email or password.' }, 401); // fails if two were sent
    await page.settle();
    expect(page.text('[role=dialog] [role=alert]')).toBe('Invalid email or password.');
    expect(at()).toBe(submit());
  });

  it('leaves the focus alone if the person moved on while it was loading', async () => {
    open();
    submit().click();
    page.get('#auth-password').focus();
    page.answer('/auth/login', { detail: 'Invalid email or password.' }, 401);
    await page.settle();
    expect(at()).toBe(page.get('#auth-password'));
  });

  it('sends each form with Enter: every field is in a form with a submit button', async () => {
    open();
    expect(page.get<HTMLInputElement>('#auth-password').form!.contains(submit())).toBeTrue();
    page.click('[role=tab]', 'Mobile');
    await page.type('#auth-phone', '9876543210');
    page.get<HTMLInputElement>('#auth-phone').form!.requestSubmit();
    page.answer('/auth/otp/send', {});
    await page.settle(5);
    expect(at()).withContext('on to the code').toBe(page.get('#auth-otp'));
    await page.type('#auth-otp', '123456');
    page.get<HTMLInputElement>('#auth-otp').form!.requestSubmit();
    page.answer('/auth/otp/verify', { detail: 'Invalid OTP code.' }, 400);
    page.click('[role=dialog] button', 'Change number');
    await page.settle(5);
    expect(at()).withContext('back to the number').toBe(page.get('#auth-phone'));
  });

  it('keeps the focus on the link between signing in and creating an account', () => {
    open();
    const link = page.get('[role=dialog] .auth-toggle-row button');
    link.focus();
    link.click();
    expect(page.text('[role=dialog] h2')).toBe('Create an account');
    expect(at()).toBe(link);
    expect(link.textContent).toBe('Sign in');
    expect(page.get('#auth-password').getAttribute('autocomplete')).toBe('new-password');
  });

  it('has tabs that work with the arrow keys and name what they show', () => {
    open({ ...METHODS, google: false });
    const chosen = () => page.all('[role=tab][aria-selected=true]').map((tab) => tab.textContent);
    page.get('[role=tab]', 'Email').focus();
    for (const [key, tab] of [['ArrowRight', 'Mobile'], ['ArrowRight', 'Email'], ['ArrowLeft', 'Mobile'], ['Home', 'Email'], ['End', 'Mobile']]) {
      press(key);
      expect(chosen()).withContext(key).toEqual([tab]);
      expect(at().textContent).withContext(key).toBe(tab);
      expect(page.all('[role=tab]').filter((el) => el.tabIndex === 0)).withContext('one stop for Tab').toEqual([at()]);
      expect(page.get('[role=tabpanel]').id).toBe(at().getAttribute('aria-controls')!);
      expect(page.get('[role=tabpanel]').getAttribute('aria-labelledby')).toBe(at().id);
    }
  });
});
