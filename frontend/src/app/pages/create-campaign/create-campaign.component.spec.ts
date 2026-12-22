import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Page, fundraiser, person, provideFakeServer, signedInAs } from '../../../testing/page';
import { AuthService } from '../../services/auth.service';
import { CreateCampaignComponent } from './create-campaign.component';

const DOCUMENT = { doc_type: 'HOSPITAL_ESTIMATE', title: 'estimate', file_url: '/private/e.pdf', verified: false };

describe('Start a fundraiser', () => {
  let fixture: ComponentFixture<CreateCampaignComponent>;
  let page: Page;

  beforeEach(() => {
    localStorage.clear();
    signedInAs(person());
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: '**', children: [] }]), ...provideFakeServer()] });
    start();
  });
  afterEach(() => localStorage.clear());

  function start(): void {
    fixture = TestBed.createComponent(CreateCampaignComponent);
    page = new Page(fixture.nativeElement, () => fixture.detectChanges());
    page.text();
  }

  const next = () => page.click('form button', 'Continue');
  const submit = () => page.get('form').dispatchEvent(new Event('submit', { cancelable: true }));
  const part = () => page.text('[aria-current=step]');

  async function fillFirstPart(): Promise<void> {
    await page.type('#title', 'Heart surgery for my father');
    await page.type('#ben', 'Ram Nair');
    await page.type('#rel', 'father');
    await page.type('#goal', '250000');
    await page.type('#city', 'Vellore');
    await page.type('#short', 'He needs surgery.');
  }

  function upload(...names: string[]): void {
    const input = page.get<HTMLInputElement>('#proof-documents');
    const files = new DataTransfer();
    names.forEach((n) => files.items.add(new File(['x'], n, { type: 'application/pdf' })));
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  it('moves through the four parts and back, keeping what was typed', async () => {
    await fillFirstPart();
    expect(part()).toContain('1. Who and how much');
    next();
    expect(part()).toContain('2. What happened');
    await page.type('#uhid', 'UH-1');
    next();
    expect(part()).toContain('3. Documents');
    page.click('form button', 'Back');
    await page.settle();
    expect(page.get<HTMLInputElement>('#uhid').value).toBe('UH-1');
    page.click('form button', 'Back');
    await page.settle();
    expect(page.get<HTMLInputElement>('#title').value).toBe('Heart surgery for my father');
  });

  it('sends everything that was entered, then opens the new fundraiser', async () => {
    await fillFirstPart();
    next();
    await page.type('#hosp', 'CMC');
    await page.type('#uhid', 'UH-1');
    await page.type('#story', 'He was admitted in May.');
    next();
    upload('estimate.pdf');
    page.answer('/documents/upload', DOCUMENT, 201);
    await page.type('#org', 'Meera Nair');
    await page.type('#orgp', '9876543210');
    next();
    const check = page.answer('/ai/verify-request', { authenticity_score: 72, dimension_scores: { documentation: 40 }, missing_requirements: ['A hospital estimate'] });
    expect(check.body).toEqual(jasmine.objectContaining({ title: 'Heart surgery for my father', documents: [DOCUMENT] }));
    expect(page.text()).toContain('72 out of 100');
    expect(page.text()).toContain('A hospital estimate');
    submit();
    const sent = page.answer('/campaigns', fundraiser({ id: 42 }), 201);
    expect(sent.body).toEqual(jasmine.objectContaining({
      title: 'Heart surgery for my father', category: 'MEDICAL', subtitle: 'He needs surgery.', story: 'He was admitted in May.',
      goal_amount: 250000, beneficiary_type: 'FAMILY', beneficiary_name: 'Ram Nair', relationship_to_beneficiary: 'father',
      city: 'Vellore', hospital_name: 'CMC', hospital_patient_uhid: 'UH-1', organizer_name: 'Meera Nair',
      organizer_phone: '9876543210', is_80g_tax_exempt: false, direct_hospital_transfer: false, proof_documents: [DOCUMENT],
    }));
    await page.settle(10);
    expect(TestBed.inject(Router).url).toBe('/campaigns/42');
  });

  it('will not send a story that still has [blanks]', async () => {
    next();
    await page.type('#story', 'He is [age] years old.');
    expect(page.text('[role=status]')).toContain('blanks to fill in');
    next();
    next();
    page.answer('/ai/verify-request', null, 500);
    expect(page.get<HTMLButtonElement>('form button[type=submit]').disabled).toBeTrue();
    expect(page.text('[role=alert]')).toContain('Something went wrong on our side');
  });

  it('writes a first draft from the hints', async () => {
    await fillFirstPart();
    next();
    await page.type('#ai1', 'Blocked artery');
    page.click('.helper button');
    const asked = page.answer('/ai/enhance-story', { enhanced_story: 'My father is [age].' });
    expect((asked.body as { rough_notes: string }).rough_notes).toContain('Blocked artery');
    await page.settle();
    expect(page.get<HTMLTextAreaElement>('#story').value).toBe('My father is [age].');
  });

  it('waits for every upload to finish, and says when one failed', async () => {
    next();
    next();
    upload('one.pdf', 'two.pdf');
    next();
    expect(part()).toContain('3. Documents');
    expect(page.text('[role=alert]')).toContain('Wait for document uploads');
    page.answerAll('/documents/upload', [[DOCUMENT, 201], [null, 0]]);
    expect(page.text('[role=alert]')).toContain('couldn’t reach SevaFund');
    expect(page.all('.files li').length).toBe(1);
    next();
    expect(part()).toContain('4. Check and send');
  });

  it('keeps the form when sending fails', async () => {
    await fillFirstPart();
    next(); next(); next();
    page.answer('/ai/verify-request', {});
    submit();
    page.answer('/campaigns', { detail: [{ type: 'string_too_short', loc: ['body', 'story'], ctx: { min_length: 20 } }] }, 422);
    expect(page.text('form > [role=alert]')).toBe('Story must be at least 20 characters.');
    expect(page.text('dl')).toContain('Heart surgery for my father');
  });

  describe('the draft in this browser', () => {
    const KEY = 'sevafund_draft_7';
    const stored = () => localStorage.getItem(KEY);
    /** The visitor leaves and opens the page again. */
    const comeBack = () => {
      fixture.destroy();
      start();
    };

    it('brings the answers back, and says what it did not keep', async () => {
      await fillFirstPart();
      comeBack();
      await page.settle();
      expect(page.get<HTMLInputElement>('#title').value).toBe('Heart surgery for my father');
      expect(page.get<HTMLInputElement>('#goal').value).toBe('250000');
      expect(page.get<HTMLInputElement>('#ben').value).toBe('');
      expect(page.text('[role=status]')).toContain('names, your mobile number, the hospital ID and your documents were not kept');
      expect(part()).toContain('1. Who and how much');
    });

    it('never writes names, the phone number, the hospital ID, documents, hints or ID numbers', async () => {
      await fillFirstPart();
      next();
      await page.type('#uhid', 'UHID-77');
      await page.type('#ai1', 'Private hint');
      await page.type('#story', 'His PAN is ABCDE1234F and Aadhaar 2345 6789 0123.');
      next();
      upload('estimate.pdf');
      page.answer('/documents/upload', DOCUMENT, 201);
      await page.type('#org', 'Meera Organiser');
      await page.type('#orgp', '9876543210');
      fixture.destroy();
      expect(stored()).toContain('Heart surgery for my father');
      for (const secret of ['Ram Nair', 'UHID-77', 'Private hint', 'ABCDE1234F', '6789', 'estimate', 'private/e.pdf', 'Meera Organiser', '9876543210']) {
        expect(stored()).withContext(secret).not.toContain(secret);
      }
      start();
      next();
      expect(page.text()).withContext('the removed numbers must be dealt with before sending').toContain('blanks to fill in');
    });

    it('saves shortly after typing stops, and when the tab is closed', async () => {
      await page.type('#title', 'First');
      expect(stored()).toBeNull();
      await page.settle(900);
      expect(stored()).toContain('First');
      await page.type('#title', 'Second');
      window.dispatchEvent(new Event('pagehide'));
      expect(stored()).toContain('Second');
    });

    it('is gone once the fundraiser is sent, but not when sending fails', async () => {
      await fillFirstPart();
      next(); next(); next();
      page.answer('/ai/verify-request', {});
      window.dispatchEvent(new Event('pagehide'));
      submit();
      page.answer('/campaigns', {}, 500);
      expect(stored()).not.toBeNull();
      submit();
      page.answer('/campaigns', fundraiser(), 201);
      fixture.destroy();
      expect(stored()).toBeNull();
    });

    it('can be thrown away', async () => {
      await fillFirstPart();
      comeBack();
      page.click('[role=status] button', 'Start again');
      await page.settle();
      expect(page.get<HTMLInputElement>('#title').value).toBe('');
      expect(page.find('[role=status]')).toBeNull();
      fixture.destroy();
      expect(stored()).toBeNull();
    });

    it('belongs to one person, and is not kept for someone who is signed out', async () => {
      const auth = TestBed.inject(AuthService);
      await fillFirstPart();
      fixture.destroy();
      auth.logout();
      start();
      await page.settle();
      expect(page.get<HTMLInputElement>('#title').value).toBe('');
      await page.type('#title', 'Typed while signed out');
      fixture.destroy();
      expect(Object.keys(localStorage).filter((k) => k.includes('draft'))).toEqual([KEY]);
      auth.currentUser.set(person('USER', { id: 8 }));
      start();
      await page.settle();
      expect(page.get<HTMLInputElement>('#title').value).toBe('');
    });

    it('keeps what was typed before signing in', async () => {
      const auth = TestBed.inject(AuthService);
      fixture.destroy();
      auth.logout();
      start();
      await page.type('#title', 'Typed first');
      auth.currentUser.set(person());
      await page.settle();
      expect(page.get<HTMLInputElement>('#title').value).toBe('Typed first');
      fixture.destroy();
      expect(stored()).toContain('Typed first');
    });

    it('appears when its owner signs in on an untouched form', async () => {
      const auth = TestBed.inject(AuthService);
      await fillFirstPart();
      fixture.destroy();
      auth.logout();
      start();
      await page.settle();
      auth.currentUser.set(person());
      await page.settle();
      await page.settle();
      expect(page.get<HTMLInputElement>('#title').value).toBe('Heart surgery for my father');
    });
  });
});
