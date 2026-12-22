import { HttpErrorResponse } from '@angular/common/http';
import { OFFLINE_MESSAGE, SERVER_MESSAGE, SESSION_MESSAGE, apiErrorDetail, apiErrorMessage } from './api-error';

const failure = (status: number, detail?: unknown, url = '/api/campaigns') =>
  new HttpErrorResponse({ status, url, error: detail === undefined ? null : { detail } });

describe('apiErrorMessage', () => {
  it('says when the server could not be reached', () => {
    const err = new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') });
    expect(apiErrorMessage(err, 'Fallback.')).toBe(OFFLINE_MESSAGE);
  });

  it('never repeats what a failing server said', () => {
    for (const status of [500, 502, 503]) {
      const err = failure(status, 'sqlite3.OperationalError: no such table: users at /srv/app/database.py');
      expect(apiErrorMessage(err, 'Fallback.')).toBe(SERVER_MESSAGE);
      expect(apiErrorMessage(err, 'Fallback.', 'Payments are down.')).toBe('Payments are down.');
      expect(apiErrorDetail(err)).toBeNull();
    }
  });

  it('asks for sign-in on 401, but keeps the reason when signing in itself failed', () => {
    expect(apiErrorMessage(failure(401, 'Authentication credentials are required.'), 'Fallback.')).toBe(SESSION_MESSAGE);
    const signIn = failure(401, 'Invalid email or password.', '/api/auth/login');
    expect(apiErrorMessage(signIn, 'Fallback.')).toBe('Invalid email or password.');
  });

  it('explains missing permission without the server’s role names', () => {
    const message = apiErrorMessage(failure(403, 'Forbidden: Admin privileges required.'), 'Fallback.');
    expect(message).toContain('permission');
    expect(message).not.toContain('Admin');
  });

  it('shows the server’s reason for a refused request', () => {
    expect(apiErrorMessage(failure(400, 'Only INR payments are supported.'), 'Fallback.')).toBe('Only INR payments are supported.');
  });

  // Regression: these arrive as a list, which pages used to show as "[object Object]".
  it('turns validation errors into sentences', () => {
    const err = failure(422, [
      { type: 'string_too_short', loc: ['body', 'password'], msg: 'String should have…', ctx: { min_length: 6 } },
      { type: 'missing', loc: ['body', 'full_name'], msg: 'Field required' },
      { type: 'greater_than', loc: ['body', 'goal_amount'], msg: 'Input should be…', ctx: { gt: 0 } },
    ]);
    expect(apiErrorMessage(err, 'Fallback.'))
      .toBe('Password must be at least 6 characters. Name is required. Goal amount must be more than 0.');
  });

  it('does not repeat raw validation text it does not know', () => {
    const err = failure(422, [{ type: 'value_error', loc: ['body', 'postal_code'], msg: 'Value error, regex ^[1-9]' }]);
    expect(apiErrorMessage(err, 'Fallback.')).toBe('Postal code isn’t valid.');
  });

  it('uses the page’s own words when there is no readable reason', () => {
    expect(apiErrorMessage(failure(400), 'Fallback.')).toBe('Fallback.');
    expect(apiErrorMessage(failure(422, []), 'Fallback.')).toBe('Fallback.');
    expect(apiErrorMessage(failure(400, 'x'.repeat(301)), 'Fallback.')).toBe('Fallback.');
    const proxyPage = new HttpErrorResponse({ status: 413, error: '<html>413 nginx</html>' });
    expect(apiErrorMessage(proxyPage, 'Fallback.')).toBe('That file is too large.');
    expect(apiErrorMessage(new Error('internal'), 'Fallback.')).toBe('Fallback.');
  });
});
