import { HttpErrorResponse } from '@angular/common/http';

/**
 * Turns a failed API call into a sentence for the visitor. Every page uses this instead of reading the response.
 *
 * - The server's own words are shown only for a request it refused (4xx), where they are written for people.
 *   Whatever arrives with a server failure (5xx) is never shown: it can describe the inside of the system.
 * - Validation errors (422) name the field and what is wrong with it.
 *
 *   error: (err) => this.submitError.set(apiErrorMessage(err, 'This could not be sent. Please try again.'))
 */

export const OFFLINE_MESSAGE = 'We couldn’t reach SevaFund. Check your internet connection and try again.';
export const SERVER_MESSAGE = 'Something went wrong on our side. Please try again in a few minutes.';
export const SESSION_MESSAGE = 'You’re not signed in, or your session has ended. Please sign in and try again.';

const BY_STATUS: Record<number, string> = {
  403: 'Your account doesn’t have permission to do this.',
  408: 'That took too long. Please try again.',
  413: 'That file is too large.',
  429: 'Too many attempts. Please wait a few minutes and try again.',
};

const FIELD_NAMES: Record<string, string> = {
  full_name: 'Name',
  phone_number: 'Mobile number',
  otp: 'Code',
  goal_amount: 'Goal amount',
  donor_pan: 'PAN',
  donor_name: 'Name',
  donor_email: 'Email',
  donor_phone: 'Mobile number',
  file: 'Document',
};

/** One entry of FastAPI's 422 response. */
interface ValidationIssue {
  loc?: (string | number)[];
  msg?: string;
  type?: string;
  ctx?: Record<string, unknown>;
}

/** Signing in fails with 401 too, but there it means a wrong password, not an ended session. */
export function isSignInUrl(url: string | null | undefined): boolean {
  return /\/auth\/(login|register|google|otp\/)/.test(url ?? '');
}

/** The server's explanation of a refused request, or null when there is none that a visitor should read. */
export function apiErrorDetail(err: unknown): string | null {
  if (!(err instanceof HttpErrorResponse) || err.status < 400 || err.status >= 500) return null;
  const detail: unknown = err.error?.detail;
  if (Array.isArray(detail)) return describeIssues(detail);
  return typeof detail === 'string' && detail.trim() && detail.length <= 300 ? detail.trim() : null;
}

/**
 * @param fallback what to say when the request was refused without a readable reason
 * @param unavailable what to say when the server failed, if this page can be more helpful than the general sentence
 */
export function apiErrorMessage(err: unknown, fallback: string, unavailable = SERVER_MESSAGE): string {
  if (!(err instanceof HttpErrorResponse)) return fallback;
  if (err.status === 0) return OFFLINE_MESSAGE;
  if (err.status >= 500) return unavailable;
  if (err.status === 401 && !isSignInUrl(err.url)) return SESSION_MESSAGE;
  if (err.status === 403) return BY_STATUS[403];
  return apiErrorDetail(err) ?? BY_STATUS[err.status] ?? fallback;
}

function describeIssues(issues: ValidationIssue[]): string | null {
  const sentences = issues.slice(0, 3).map((issue) => `${fieldName(issue)} ${problem(issue)}.`);
  return sentences.length ? [...new Set(sentences)].join(' ') : null;
}

function fieldName({ loc }: ValidationIssue): string {
  const key = [...(loc ?? [])].reverse().find((part): part is string => typeof part === 'string' && part !== 'body');
  if (!key) return 'Something you entered';
  const words = FIELD_NAMES[key] ?? key.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function problem({ type, ctx }: ValidationIssue): string {
  switch (type) {
    case 'missing': return 'is required';
    case 'string_too_short': return `must be at least ${ctx?.['min_length']} characters`;
    case 'string_too_long': return `must be no longer than ${ctx?.['max_length']} characters`;
    case 'greater_than': return `must be more than ${ctx?.['gt']}`;
    case 'greater_than_equal': return `must be at least ${ctx?.['ge']}`;
    case 'less_than': return `must be less than ${ctx?.['lt']}`;
    case 'less_than_equal': return `must be no more than ${ctx?.['le']}`;
    default: return 'isn’t valid';
  }
}
