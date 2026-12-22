import { Injectable } from '@angular/core';
import { CATEGORIES } from '../shared/campaign-format';

/**
 * The only answers ever written to this browser: ones picked from a list, ticked, or entered as a number or a date.
 * Nothing the person writes is kept (title, summary, story, names, relationship, hospital, place, photo address), because
 * any of it can describe someone's health, and other people may use the same device. Don't add a text field here:
 * looking for ID numbers in text can't make it safe to keep.
 */
export interface FundraiserDraft {
  category: string;
  beneficiary_type: string;
  goal_amount: number;
  deadline: string;
  direct_hospital_transfer: boolean;
  is_80g_tax_exempt: boolean;
}

/** What an untouched form holds. */
export const BLANK_DRAFT: Readonly<FundraiserDraft> = {
  category: 'MEDICAL',
  beneficiary_type: 'FAMILY',
  goal_amount: 500000,
  deadline: '',
  direct_hospital_transfer: false,
  is_80g_tax_exempt: false,
};

export const BENEFICIARY_TYPES = ['FAMILY', 'SELF', 'FRIEND', 'NGO_TRUST'];
export const DRAFT_DAYS = 14;

const KEY = 'sevafund_draft_';
/** Raise this when the meaning of a saved field changes. Drafts from before there was a version held the story. */
const VERSION = 2;
const DAY = 24 * 60 * 60 * 1000;

const flag = (v: unknown): boolean => typeof v === 'boolean';

/** Every field that may be saved, with what counts as a sound value. Both saving and loading go through this list. */
const FIELDS: Record<keyof FundraiserDraft, (value: unknown) => boolean> = {
  category: (v) => CATEGORIES.some((c) => c.value === v),
  beneficiary_type: (v) => BENEFICIARY_TYPES.includes(v as string),
  goal_amount: (v) => Number.isFinite(v) && (v as number) > 0,
  deadline: (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)),
  direct_hospital_transfer: flag,
  is_80g_tax_exempt: flag,
};

/** The answers worth keeping: known, sound, and different from an untouched form. */
function answersIn(source: Partial<Record<keyof FundraiserDraft, unknown>>): Partial<FundraiserDraft> {
  const fields = Object.keys(FIELDS) as (keyof FundraiserDraft)[];
  return Object.fromEntries(fields
    .filter((field) => FIELDS[field](source[field]) && source[field] !== BLANK_DRAFT[field])
    .map((field) => [field, source[field]]));
}

/**
 * Keeps some answers of an unsent fundraiser in this browser, one set per signed-in person, for up to DRAFT_DAYS or
 * until they sign out (AuthService.logout). A browser that refuses storage loses the draft and nothing else.
 */
@Injectable({ providedIn: 'root' })
export class DraftSaveService {
  constructor() {
    this.dropUnusable();
  }

  save(userId: number, form: FundraiserDraft): void {
    const draft = answersIn(form);
    if (!Object.keys(draft).length) return this.clear(userId);
    try {
      localStorage.setItem(KEY + userId, JSON.stringify({ version: VERSION, savedAt: Date.now(), draft }));
    } catch {
      // Nowhere to keep it: the form itself still works.
    }
  }

  /** What was saved, checked again because anything can write to this storage. Null when there is nothing usable. */
  load(userId: number): { savedAt: number; draft: Partial<FundraiserDraft> } | null {
    this.dropUnusable();
    const saved = read(KEY + userId);
    const draft = saved && answersIn(saved.draft);
    return draft && Object.keys(draft).length ? { savedAt: saved.savedAt, draft } : null;
  }

  clear(userId: number): void {
    remove(KEY + userId);
  }

  /** Everyone's that are too old, damaged or in an earlier format, because their owner may never come back. */
  private dropUnusable(): void {
    try {
      Object.keys(localStorage).filter((key) => key.startsWith(KEY) && !read(key)).forEach(remove);
    } catch {
      // Storage is blocked, so there is nothing in it.
    }
  }
}

/** Null when it is missing, damaged, too old or in another format. */
function read(key: string): { savedAt: number; draft: Record<string, unknown> } | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (saved?.version !== VERSION || !Number.isFinite(saved.savedAt)) return null;
    const age = Date.now() - saved.savedAt;
    const inTime = age >= 0 && age < DRAFT_DAYS * DAY;
    return inTime && saved.draft && typeof saved.draft === 'object' ? saved : null;
  } catch {
    return null;
  }
}

function remove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Storage is blocked.
  }
}
