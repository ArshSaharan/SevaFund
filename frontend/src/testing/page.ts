import { HttpRequest, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { EnvironmentProviders, Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../environments/environment';
import { authInterceptor } from '../app/interceptors/auth.interceptor';
import { errorInterceptor } from '../app/interceptors/error.interceptor';
import { Campaign } from '../app/models/campaign.model';
import { User } from '../app/services/auth.service';

/** Helpers for tests that use a page the way a visitor does: by what it shows, not by how it is built. */

export const person = (role: User['role'] = 'USER', extra: Partial<User> = {}): User =>
  ({ id: 7, full_name: 'Meera Nair', email: 'meera@example.in', role, is_identity_verified: true, ...extra });

export const fundraiser = (extra: Partial<Campaign> = {}): Campaign => ({
  id: 1, title: 'Chemotherapy for Aarav', short_description: '', category: 'MEDICAL',
  story: 'Aarav is nine.\n\n- ₹2,50,000: Medicines\n- ₹50,000: Tests', goal_amount: 300000, current_amount: 100000,
  currency: 'INR', donor_count: 2, beneficiary_name: 'Aarav S', is_80g_tax_exempt: false, direct_hospital_transfer: false,
  status: 'ACTIVE', ai_trust_score: 88, ...extra,
});

/** The real interceptors, with only the server replaced. */
export function provideFakeServer(): (Provider | EnvironmentProviders)[] {
  return [provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])), provideHttpClientTesting()];
}

/** Must run before the test bed creates AuthService, which reads the session once. */
export function signedInAs(user: User): void {
  localStorage.setItem('sevafund_token', 'saved-token');
  localStorage.setItem('sevafund_user', JSON.stringify(user));
}

export const pause = (ms = 0): Promise<void> => new Promise((done) => setTimeout(done, ms));

export class Page {
  private server = TestBed.inject(HttpTestingController);

  constructor(readonly root: HTMLElement, private render: () => void) {}

  find<T extends HTMLElement = HTMLElement>(selector: string, text?: string): T | null {
    this.render();
    return Array.from(this.root.querySelectorAll<T>(selector)).find((el) => !text || el.textContent!.trim().startsWith(text)) ?? null;
  }

  get<T extends HTMLElement = HTMLElement>(selector: string, text?: string): T {
    const el = this.find<T>(selector, text);
    if (!el) throw new Error(`Nothing matches ${selector} ${text ?? ''} in: ${this.text()}`);
    return el;
  }

  all(selector: string): HTMLElement[] {
    this.render();
    return Array.from(this.root.querySelectorAll<HTMLElement>(selector));
  }

  text(selector?: string): string {
    this.render();
    return ((selector ? this.get(selector) : this.root).textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  click(selector: string, text?: string): void {
    this.get(selector, text).click();
    this.render();
  }

  async type(selector: string, value: string): Promise<void> {
    await pause(); // ngModel writes its first value a tick after the field appears
    const field = this.get<HTMLInputElement>(selector);
    if (field.type === 'checkbox') field.click();
    else {
      field.value = value;
      field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    }
    this.render();
  }

  /** The one request waiting for this path (after /api). */
  request(path: string, method?: string) {
    this.render();
    return this.server.expectOne((r) => r.urlWithParams === environment.apiUrl + path && (!method || r.method === method));
  }

  answer(path: string, body: unknown, status = 200): HttpRequest<unknown> {
    const waiting = this.request(path);
    if (status === 0) waiting.error(new ProgressEvent('error'));
    else waiting.flush(body as object, { status, statusText: 'x' });
    this.render();
    return waiting.request;
  }

  /** Answers several requests waiting for the same path, in the order they were sent. */
  answerAll(path: string, answers: [body: unknown, status: number][]): void {
    this.render();
    const waiting = this.server.match(environment.apiUrl + path);
    if (waiting.length !== answers.length) throw new Error(`${waiting.length} requests are waiting for ${path}`);
    waiting.forEach((w, i) => {
      const [body, status] = answers[i];
      if (status === 0) w.error(new ProgressEvent('error'));
      else w.flush(body as object, { status, statusText: 'x' });
    });
    this.render();
  }

  noRequest(part: string): void {
    this.render();
    this.server.expectNone((r) => r.url.includes(part));
  }

  async settle(ms = 0): Promise<void> {
    await pause(ms);
    this.render();
  }
}
