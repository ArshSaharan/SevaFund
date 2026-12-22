import { DRAFT_DAYS, DraftSaveService, FundraiserDraft } from './draft-save.service';

const DRAFT: FundraiserDraft = {
  title: 'Surgery', category: 'MEDICAL', city: 'Vellore', state: 'Tamil Nadu', beneficiary_type: 'FAMILY', relationship: 'father',
  goal_amount: 250000, deadline: '2027-01-31', short_description: 'Short', story: 'Story', hospital_name: 'CMC',
  is_80g_tax_exempt: false, direct_hospital_transfer: true, cover_image_url: '',
};
const KEY = 'sevafund_draft_7';

describe('DraftSaveService', () => {
  const drafts = new DraftSaveService();
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  const store = (draft: unknown, daysAgo = 0) => localStorage.setItem(KEY, JSON.stringify({ savedAt: Date.now() - daysAgo * 86_400_000, draft }));

  it('returns what it saved, to the same person only', () => {
    drafts.save(7, DRAFT);
    expect(drafts.load(7)?.draft).toEqual(DRAFT);
    expect(drafts.load(8)).toBeNull();
    drafts.clear(7);
    expect(drafts.load(7)).toBeNull();
  });

  it('writes only the fields it knows, whatever it is given', () => {
    drafts.save(7, { ...DRAFT, donor_pan: 'x-secret', organizer_phone: 'x-phone' } as FundraiserDraft);
    expect(Object.keys(JSON.parse(localStorage.getItem(KEY)!).draft).sort()).toEqual(Object.keys(DRAFT).sort());
  });

  for (const id of ['ABCDE1234F', 'abcde1234f', 'ABCDE 1234 F', '234567890123', '2345 6789 0123', '2345-6789-0123']) {
    it(`does not write “${id}”`, () => {
      drafts.save(7, { ...DRAFT, title: `For ${id}`, story: `ID ${id}, thanks` });
      expect(localStorage.getItem(KEY)).not.toContain(id);
      expect(drafts.load(7)?.draft.story).toBe('ID [ID number not saved], thanks');
      expect(drafts.load(7)?.draft.title).toBeUndefined();
    });
  }

  it('leaves amounts, dates and ordinary words alone', () => {
    const story = '- ₹2,50,000: ICU stay from 12-05-2026\n- ₹1250000: Surgery, room 1234';
    drafts.save(7, { ...DRAFT, story });
    expect(drafts.load(7)?.draft.story).toBe(story);
  });

  it('forgets drafts that are too old, everyone’s included', () => {
    store(DRAFT, DRAFT_DAYS + 1);
    expect(drafts.load(8)).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('ignores values that make no sense', () => {
    store({ title: { a: 1 }, category: '<b>', goal_amount: '5', beneficiary_type: 'X', is_80g_tax_exempt: 'yes', city: 'Pune', beneficiary_name: 'Ram' });
    expect(drafts.load(7)?.draft).toEqual({ city: 'Pune' });
    for (const junk of ['{', 'null', '[]', '"x"', '{"savedAt":"now","draft":{}}', `{"savedAt":${Date.now()},"draft":7}`]) {
      localStorage.setItem(KEY, junk);
      expect(drafts.load(7)).withContext(junk).toBeNull();
    }
  });

  it('carries on without a draft when the browser refuses storage', () => {
    spyOn(Storage.prototype, 'setItem').and.throwError('QuotaExceededError');
    spyOn(Storage.prototype, 'getItem').and.throwError('SecurityError');
    expect(() => drafts.save(7, DRAFT)).not.toThrow();
    expect(drafts.load(7)).toBeNull();
  });
});
