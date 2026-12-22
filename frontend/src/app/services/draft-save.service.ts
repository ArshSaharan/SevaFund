import { Injectable } from '@angular/core';
import { CATEGORIES } from '../shared/campaign-format';

/**
 * The only answers ever written to this browser. Left out on purpose, because other people may use the same device:
 * documents, PAN, the name fields, the hospital ID, the mobile number and the notes given to the writing tool.
 * The story is kept: it is written to be public.
 */
export interface FundraiserDraft {
  title: string;
  category: string;
  city: string;
  state: string;
  beneficiary_type: string;
  relationship: string;
  goal_amount: number;
  deadline: string;
  short_description: string;
  story: string;
  hospital_name: string;
  is_80g_tax_exempt: boolean;
  direct_hospital_transfer: boolean;
  cover_image_url: string;
}

export const BENEFICIARY_TYPES = ['FAMILY', 'SELF', 'FRIEND', 'NGO_TRUST'];
export const DRAFT_DAYS = 14;

const KEY = 'sevafund_draft_';
const DAY = 24 * 60 * 60 * 1000;

const text = (v: unknown): boolean => typeof v === 'string';
const flag = (v: unknown): boolean => typeof v === 'boolean';

/** Every field that may be saved, with what counts as a sound value. Both saving and loading go through this list. */
const FIELDS: Record<keyof FundraiserDraft, (value: unknown) => boolean> = {
  title: text,
  category: (v) => CATEGORIES.some((c) => c.value === v),
  city: text,
  state: text,
  beneficiary_type: (v) => BENEFICIARY_TYPES.includes(v as string),
  relationship: text,
  goal_amount: (v) => Number.isFinite(v),
  deadline: text,
  short_description: text,
  story: text,
  hospital_name: text,
  is_80g_tax_exempt: flag,
  direct_hospital_transfer: flag,
  cover_image_url: text,
};

/** A PAN (ABCDE1234F) or an Aadhaar number (1234 5678 9012), however it is spaced. */
const ID_NUMBER = /(?<![A-Za-z0-9])(?:[A-Za-z]{5}[ -]?\d{4}[ -]?[A-Za-z]|\d{4}[ -]?\d{4}[ -]?\d{4})(?![A-Za-z0-9])/g;

/**
 * Keeps an unsent fundraiser in this browser, one per signed-in person, for up to DRAFT_DAYS.
 * A browser that refuses storage (private windows, a full disk) loses the draft and nothing else.
 */
@Injectable({ providedIn: 'root' })
export class DraftSaveService {
  save(userId: number, form: FundraiserDraft): void {
    const draft: Record<string, unknown> = {};
    for (const [field, isSound] of Object.entries(FIELDS)) {
      const value: unknown = form[field as keyof FundraiserDraft];
      if (isSound(value)) draft[field] = value;
    }
    for (const [field, value] of Object.entries(draft)) {
      if (typeof value !== 'string' || value.search(ID_NUMBER) < 0) continue;
      // In the story a [note] takes its place, and the form won't send a story with [notes] in it.
      if (field === 'story') draft[field] = value.replace(ID_NUMBER, '[ID number not saved]');
      else delete draft[field];
    }
    try {
      localStorage.setItem(KEY + userId, JSON.stringify({ savedAt: Date.now(), draft }));
    } catch {
      // Nowhere to keep it: the form itself still works.
    }
  }

  /** What was saved, checked again because anything can write to this storage. Null when there is nothing usable. */
  load(userId: number): { savedAt: number; draft: Partial<FundraiserDraft> } | null {
    this.dropExpired();
    const saved = read(KEY + userId);
    if (!saved) return null;
    const draft = Object.fromEntries(Object.entries(FIELDS).filter(([field, isSound]) => isSound(saved.draft[field])).map(([field]) => [field, saved.draft[field]]));
    return Object.keys(draft).length ? { savedAt: saved.savedAt, draft } : null;
  }

  clear(userId: number): void {
    remove(KEY + userId);
  }

  /** Everyone's, so that a draft doesn't outstay its time because its owner never came back. */
  private dropExpired(): void {
    try {
      Object.keys(localStorage).filter((key) => key.startsWith(KEY) && !read(key)).forEach(remove);
    } catch {
      // Storage is blocked, so there is nothing in it.
    }
  }
}

/** Null when it is missing, damaged or too old. */
function read(key: string): { savedAt: number; draft: Record<string, unknown> } | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    const age = Date.now() - saved?.savedAt;
    return age >= 0 && age < DRAFT_DAYS * DAY && saved.draft && typeof saved.draft === 'object' ? saved : null;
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
