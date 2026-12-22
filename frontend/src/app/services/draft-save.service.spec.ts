import { BLANK_DRAFT, DRAFT_DAYS, DraftSaveService, FundraiserDraft } from './draft-save.service';

const DRAFT: FundraiserDraft = {
  category: 'EDUCATION', beneficiary_type: 'SELF', goal_amount: 250000, deadline: '2027-01-31',
  direct_hospital_transfer: true, is_80g_tax_exempt: true,
};
const KEY = 'sevafund_draft_7';

describe('DraftSaveService', () => {
  let drafts: DraftSaveService;
  beforeEach(() => {
    localStorage.clear();
    drafts = new DraftSaveService();
  });
  afterEach(() => localStorage.clear());

  const store = (draft: unknown, daysAgo = 0, version: unknown = 2) =>
    localStorage.setItem(KEY, JSON.stringify({ version, savedAt: Date.now() - daysAgo * 86_400_000, draft }));

  it('returns what it saved, to the same person only', () => {
    drafts.save(7, DRAFT);
    expect(drafts.load(7)?.draft).toEqual(DRAFT);
    expect(drafts.load(8)).toBeNull();
    drafts.clear(7);
    expect(drafts.load(7)).toBeNull();
  });

  it('never writes anything a person wrote, whatever it is given', () => {
    const written = {
      title: 'x-title', short_description: 'x-summary', story: 'x-story', beneficiary_name: 'x-name', relationship: 'x-relation',
      hospital_name: 'x-hospital', hospital_patient_uhid: 'x-uhid', city: 'x-city', state: 'x-state', cover_image_url: 'x-photo',
      organizer_name: 'x-organiser', organizer_phone: 'x-phone', donor_pan: 'x-pan', documents: ['x-document'],
    };
    drafts.save(7, { ...DRAFT, ...written });
    expect(Object.keys(JSON.parse(localStorage.getItem(KEY)!).draft).sort()).toEqual(Object.keys(DRAFT).sort());
    expect(JSON.stringify({ ...localStorage })).not.toContain('x-');
  });

  it('does not write text that was put into a field meant for a choice, a number or a date', () => {
    const text = 'Ram has cancer';
    drafts.save(7, { category: text, beneficiary_type: text, goal_amount: text, deadline: text, direct_hospital_transfer: text, is_80g_tax_exempt: text } as unknown as FundraiserDraft);
    expect(localStorage.length).toBe(0);
  });

  it('keeps only what differs from an untouched form, and nothing at all when that is nothing', () => {
    drafts.save(7, { ...BLANK_DRAFT, goal_amount: 90000 });
    expect(drafts.load(7)?.draft).toEqual({ goal_amount: 90000 });
    drafts.save(7, { ...BLANK_DRAFT });
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('keeps a draft until the last day and forgets it after that, everyone’s included', () => {
    store(DRAFT, DRAFT_DAYS - 0.01);
    expect(drafts.load(7)?.draft).toEqual(DRAFT);
    store(DRAFT, DRAFT_DAYS);
    expect(drafts.load(8)).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('removes drafts of the earlier format, which held the story, as soon as the site opens', () => {
    localStorage.setItem(KEY, JSON.stringify({ savedAt: Date.now(), draft: { ...DRAFT, story: 'Private story' } }));
    localStorage.setItem('sevafund_draft_8', JSON.stringify({ version: 1, savedAt: Date.now(), draft: { story: 'Another' } }));
    localStorage.setItem('sevafund-theme', 'dark');
    new DraftSaveService();
    expect(Object.keys(localStorage)).toEqual(['sevafund-theme']);
  });

  it('ignores a draft from a later version of the site', () => {
    store(DRAFT, 0, 3);
    expect(drafts.load(7)).toBeNull();
  });

  it('ignores values that make no sense, and fields it does not keep', () => {
    store({ story: 'x', category: '<b>', goal_amount: -5, deadline: '2027-13-45', beneficiary_type: 'X', is_80g_tax_exempt: 'yes', direct_hospital_transfer: true });
    expect(drafts.load(7)?.draft).toEqual({ direct_hospital_transfer: true });
  });

  for (const junk of ['{', 'null', '[]', '"x"', '7', '{"version":2,"savedAt":"now","draft":{}}', '{"version":2,"draft":{}}',
    `{"version":2,"savedAt":${Date.now()},"draft":7}`, `{"version":2,"savedAt":${Date.now()},"draft":null}`,
    `{"version":2,"savedAt":${Date.now() + 9e8},"draft":{"goal_amount":5}}`]) {
    it(`survives and removes damaged storage: ${junk.slice(0, 40)}`, () => {
      localStorage.setItem(KEY, junk);
      expect(drafts.load(7)).toBeNull();
      expect(localStorage.getItem(KEY)).toBeNull();
    });
  }

  it('carries on without a draft when the browser refuses storage', () => {
    spyOn(Storage.prototype, 'setItem').and.throwError('QuotaExceededError');
    spyOn(Storage.prototype, 'getItem').and.throwError('SecurityError');
    expect(() => new DraftSaveService().save(7, DRAFT)).not.toThrow();
    expect(drafts.load(7)).toBeNull();
  });
});
