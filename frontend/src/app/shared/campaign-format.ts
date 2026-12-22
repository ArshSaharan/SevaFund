import { Campaign } from '../models/campaign.model';

/**
 * Fundraisers scoring below this are never listed, even if one is active. It is the backend's
 * AI_REVIEW_SCORE_THRESHOLD: under it, the checks ask for more proof or recommend rejection.
 */
export const LISTED_MIN_SCORE = 50;

/** The backend's AI_AUTO_APPROVE_SCORE_THRESHOLD: the checks recommend approval. */
export const HIGH_SCORE = 80;

/** Razorpay's charge as the backend records it: 2% plus 18% GST on that 2%. */
export const GATEWAY_RATE = 0.02 * 1.18;

export const CATEGORIES: { value: string; label: string }[] = [
  { value: 'MEDICAL', label: 'Medical' },
  { value: 'EMERGENCY', label: 'Emergency' },
  { value: 'EDUCATION', label: 'Education' },
  { value: 'COMMUNITY', label: 'Community' },
  { value: 'MEMORIAL', label: 'Memorial' },
  { value: 'ANIMALS', label: 'Animals' },
];

export function categoryLabel(value: string | undefined): string {
  return CATEGORIES.find((c) => c.value === value)?.label ?? 'Other';
}

/** Exact rupees with Indian grouping: ₹8,48,500. Paise appear only when there are any. */
export function rupees(amount: number | null | undefined): string {
  const n = Math.round((amount || 0) * 100) / 100;
  const digits = Number.isInteger(n) ? 0 : 2;
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function gatewayFee(amount: number): number {
  return Math.round((amount || 0) * GATEWAY_RATE * 100) / 100;
}

export function percentRaised(c: Campaign): number {
  return c.goal_amount ? Math.min(100, Math.round((c.current_amount / c.goal_amount) * 100)) : 0;
}

export function scoreOf(c: Campaign): number {
  return Math.round(c.ai_trust_score ?? c.authenticity_score ?? 0);
}

/** Why this fundraiser cannot take donations, or null when it can. */
export function blockedReason(c: Campaign): string | null {
  if (c.status === 'REJECTED') return 'A moderator rejected this fundraiser.';
  if (c.status === 'PAUSED') return 'This fundraiser is paused.';
  if (c.status === 'COMPLETED') return 'This fundraiser has closed.';
  if (c.status !== 'ACTIVE') return 'A moderator has not approved this fundraiser yet.';
  if (scoreOf(c) < LISTED_MIN_SCORE) return 'It scored too low on our checks to be listed. Please don’t send money to anyone named here.';
  return null;
}

/** What the moderator decided, in words, with the class that colours it. */
export function moderatorDecision(c: Campaign): { text: string; tone: 'status-ok' | 'status-warn' | 'status-bad' } {
  switch (c.status) {
    case 'ACTIVE':
      return scoreOf(c) < LISTED_MIN_SCORE
        ? { text: 'Not listed, because of its score', tone: 'status-warn' }
        : { text: 'Approved', tone: 'status-ok' };
    case 'COMPLETED':
      return { text: 'Approved', tone: 'status-ok' };
    case 'PAUSED':
      return { text: 'Paused', tone: 'status-warn' };
    case 'REJECTED':
      return { text: 'Rejected', tone: 'status-bad' };
    case 'FLAGGED':
      return { text: 'Held for a closer look', tone: 'status-warn' };
    default:
      return { text: 'Waiting for a decision', tone: 'status-warn' };
  }
}

export interface CostLine {
  label: string;
  amount: number;
}

/** Lines such as "- ₹7,50,000: Chemotherapy medications" from the organiser's story. */
export function costLines(story: string | undefined): CostLine[] {
  return (story || '').split(/\r?\n/).flatMap((line) => {
    const m = line.match(/^\s*[-•*]\s*₹\s?([\d,]+(?:\.\d+)?)\s*[:\-–—]\s*(.+?)\s*$/);
    const amount = m ? Number(m[1].replace(/,/g, '')) : 0;
    return m && amount > 0 ? [{ label: m[2], amount }] : [];
  });
}

export function placeOf(c: Campaign): string {
  return [c.city, c.state].filter(Boolean).join(', ');
}

export function summaryOf(c: Campaign): string {
  return c.subtitle || c.short_description || '';
}

/** "Aarav Sharma (organiser's son)", or just the name when no relationship is given. */
export function beneficiaryOf(c: Campaign): string {
  const name = c.beneficiary_name?.trim();
  if (!name) return '';
  const relation = c.relationship_to_beneficiary?.trim();
  return relation && c.beneficiary_type === 'FAMILY' ? `${name} (organiser’s ${relation.toLowerCase()})` : name;
}

const STOCK_HOSTS = /(^|\.)(unsplash\.com|pexels\.com|pixabay\.com|shutterstock\.com|istockphoto\.com|gettyimages\.com|freepik\.com)$/;

/**
 * A photo the organiser supplied, or null. Pictures hot-linked from stock libraries are left out:
 * a model or a stranger must never stand in for the person who needs the money.
 */
export function ownPhoto(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return STOCK_HOSTS.test(new URL(url, 'https://sevafund.local').hostname) ? null : url;
  } catch {
    return null;
  }
}

const DOC_LABELS: Record<string, string> = {
  HOSPITAL_ESTIMATE: 'Hospital estimate',
  DISCHARGE_SUMMARY: 'Discharge summary',
  AYUSHMAN_CARD: 'Ayushman Bharat card',
  AADHAAR: 'Aadhaar card',
  PAN: 'PAN card',
  GOVERNMENT_ID: 'Government ID',
  FEE_STRUCTURE: 'Fee structure',
  NGO_REGISTRATION: 'Registration or authorisation letter',
};

export function documentLabel(type: string | undefined): string {
  return DOC_LABELS[type ?? ''] ?? 'Supporting document';
}
