import { HttpTestingController } from '@angular/common/http/testing';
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
    const auth = () => TestBed.inject(AuthService);
    const value = (selector: string) => page.get<HTMLInputElement>(selector).value;
    const notice = () => page.find('[role=status]')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    /** The visitor leaves and opens the page again. */
    const comeBack = async () => {
      fixture.destroy();
      start();
      await page.settle();
    };
    /** Every part is filled in, with something private in each field that takes text. */
    async function fillEverything(): Promise<void> {
      await fillFirstPart();
      await page.type('#state', 'Tamil Nadu');
      await page.type('#deadline', '2027-01-31');
      next();
      await page.type('#hosp', 'CMC Hospital');
      await page.type('#uhid', 'UHID-77');
      page.click('input[name=direct_hospital]');
      await page.type('#ai1', 'Private hint');
      await page.type('#story', 'He has a blocked artery. PAN ABCDE1234F, Aadhaar 2345 6789 0123.');
      next();
      upload('estimate.pdf');
      page.answer('/documents/upload', DOCUMENT, 201);
      await page.type('#org', 'Meera Organiser');
      await page.type('#orgp', '9876543210');
    }
    const PRIVATE = ['Heart surgery', 'needs surgery', 'Ram Nair', 'father', 'Vellore', 'Tamil Nadu', 'CMC', 'UHID-77', 'Private hint',
      'blocked artery', 'ABCDE1234F', '6789', 'estimate', 'private/e.pdf', 'Meera Organiser', '9876543210'];

    it('writes nothing the person wrote, anywhere in the browser’s storage', async () => {
      await fillEverything();
      fixture.destroy();
      expect(JSON.parse(stored()!).draft).toEqual({ goal_amount: 250000, deadline: '2027-01-31', direct_hospital_transfer: true });
      const everything = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
      for (const secret of PRIVATE) expect(everything).withContext(secret).not.toContain(secret);
    });

    it('brings back the answers it kept and names exactly those', async () => {
      await fillEverything();
      await comeBack();
      expect(value('#goal')).toBe('250000');
      expect(value('#deadline')).toBe('2027-01-31');
      for (const id of ['#title', '#ben', '#rel', '#city', '#state', '#short']) expect(value(id)).withContext(id).toBe('');
      expect(notice()).toContain('are back: the amount, the closing date, and paying the hospital directly.');
      expect(notice()).toContain('Nothing you write, such as the title, the names or the story, is kept on this device, and neither are your documents');
      expect(part()).toContain('1. Who and how much');
      next();
      await page.settle();
      expect(value('#story')).toBe('');
      expect(value('#uhid')).toBe('');
      expect(page.get<HTMLInputElement>('input[name=direct_hospital]').checked).toBeTrue();
    });

    it('does not claim to have brought anything back when only text was entered', async () => {
      await page.type('#title', 'Heart surgery for my father');
      await comeBack();
      expect(stored()).toBeNull();
      expect(notice()).toBe('');
    });

    it('starts clean, without a notice, when the saved draft is damaged, too old or from the earlier format', async () => {
      const old = { goal_amount: 90000, story: 'Private story', title: 'Old title' };
      for (const junk of ['{', JSON.stringify({ savedAt: Date.now(), draft: old }), JSON.stringify({ version: 2, savedAt: Date.now() - 15 * 86_400_000, draft: old })]) {
        localStorage.setItem(KEY, junk);
        await comeBack();
        expect(value('#goal')).withContext(junk).toBe('500000');
        expect(value('#title')).toBe('');
        expect(notice()).toBe('');
        expect(stored()).toBeNull();
      }
    });

    it('saves shortly after a change, and when the tab is closed', async () => {
      await page.type('#goal', '1111');
      expect(stored()).toBeNull();
      await page.settle(900);
      expect(stored()).toContain('1111');
      await page.type('#goal', '2222');
      window.dispatchEvent(new Event('pagehide'));
      expect(stored()).toContain('2222');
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
      await comeBack();
      page.click('[role=status] button', 'Start again');
      await page.settle();
      expect(value('#goal')).toBe('500000');
      expect(page.find('[role=status]')).toBeNull();
      fixture.destroy();
      expect(stored()).toBeNull();
    });

    it('is not kept for someone who is signed out', async () => {
      auth().logout();
      await page.settle();
      await page.type('#goal', '1234');
      await page.settle(900);
      fixture.destroy();
      expect(Object.keys(localStorage).filter((k) => k.includes('draft'))).toEqual([]);
    });

    it('keeps what was typed before signing in', async () => {
      fixture.destroy();
      auth().logout();
      start();
      await page.type('#title', 'Typed first');
      await page.type('#goal', '1234');
      auth().currentUser.set(person());
      await page.settle();
      expect(value('#title')).toBe('Typed first');
      fixture.destroy();
      expect(stored()).toContain('1234');
      expect(stored()).not.toContain('Typed first');
    });

    describe('when somebody signs out', () => {
      const signIn = async (id: number) => {
        auth().login('someone@example.in', 'x').subscribe();
        page.answer('/auth/login', { access_token: `token-${id}`, token_type: 'bearer', user: person('USER', { id }) });
        await page.settle();
        await page.settle();
      };

      it('deletes the draft and empties the form, back at the first part', async () => {
        await fillEverything();
        window.dispatchEvent(new Event('pagehide'));
        expect(stored()).not.toBeNull();
        await page.type('#orgp', '9000000000');                 // a change that is still waiting to be saved
        auth().logout();
        await page.settle(900);
        expect(stored()).toBeNull();
        expect(part()).toContain('1. Who and how much');
        for (const id of ['#title', '#ben', '#city', '#short']) expect(value(id)).withContext(id).toBe('');
        next();
        await page.settle();
        expect(value('#story') + value('#uhid') + value('#ai1')).toBe('');
        next();
        expect(page.all('.files li').length).toBe(0);
        fixture.destroy();
        expect(stored()).toBeNull();
      });

      it('writes nothing back even if the page closes at that very moment', async () => {
        await page.type('#goal', '4321');
        auth().logout();
        window.dispatchEvent(new Event('pagehide'));
        fixture.destroy();
        expect(stored()).toBeNull();
      });

      it('shows and saves nothing of the first person for the next one', async () => {
        await fillEverything();
        auth().logout();
        await signIn(8);
        await page.settle(900);
        expect(value('#title') + value('#ben') + value('#city')).toBe('');
        expect(value('#goal')).toBe('500000');
        expect(notice()).toBe('');
        await page.type('#goal', '777');
        fixture.destroy();
        expect(Object.keys(localStorage).filter((k) => k.includes('draft'))).toEqual(['sevafund_draft_8']);
        expect(JSON.parse(localStorage.getItem('sevafund_draft_8')!).draft).toEqual({ goal_amount: 777 });
      });

      it('does not bring the draft back for the same person either', async () => {
        await fillFirstPart();
        auth().logout();
        await signIn(7);
        expect(value('#goal')).toBe('500000');
        expect(notice()).toBe('');
      });

      it('drops replies that were still on their way', async () => {
        await fillFirstPart();
        next();
        await page.type('#ai1', 'Blocked artery');
        page.click('.helper button');
        const reply = TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/ai/enhance-story'));
        auth().logout();
        await page.settle();
        expect(reply.cancelled).toBeTrue();
        next();
        await page.settle();
        expect(value('#story')).toBe('');
        expect(page.find<HTMLButtonElement>('.helper button')?.disabled).toBeFalse();
      });

      it('follows a sign-out in another tab', async () => {
        await fillEverything();
        await page.settle(900);
        // What the other tab's logout() does to the storage both share.
        for (const key of [KEY, 'sevafund_token', 'sevafund_user']) localStorage.removeItem(key);
        await page.type('#orgp', '9000000000');
        window.dispatchEvent(new StorageEvent('storage', { key: 'sevafund_token' }));
        await page.settle(900);
        expect(value('#title')).toBe('');
        fixture.destroy();
        expect(stored()).toBeNull();
      });

      it('follows another tab to a different account', async () => {
        await fillFirstPart();
        localStorage.removeItem(KEY);
        localStorage.setItem('sevafund_draft_8', JSON.stringify({ version: 2, savedAt: Date.now(), draft: { goal_amount: 888 } }));
        localStorage.setItem('sevafund_token', 'token-8');
        localStorage.setItem('sevafund_user', JSON.stringify(person('USER', { id: 8 })));
        window.dispatchEvent(new StorageEvent('storage', { key: 'sevafund_user' }));
        await page.settle();
        await page.settle();
        expect(value('#title')).toBe('');
        expect(value('#goal')).toBe('888');
        fixture.destroy();
        expect(stored()).toBeNull();
      });
    });

    describe('when the server ends the session', () => {
      const expire = async () => {
        auth().endSession();
        await page.settle();
      };
      const signInAs = async (id: number) => {
        auth().currentUser.set(person('USER', { id }));
        await page.settle();
        await page.settle();
      };

      it('keeps the form for the same person', async () => {
        await fillFirstPart();
        await expire();
        expect(value('#title')).toBe('Heart surgery for my father');
        await signInAs(7);
        expect(value('#title')).toBe('Heart surgery for my father');
        fixture.destroy();
        expect(stored()).toContain('250000');
      });

      it('but not for anyone else', async () => {
        await fillFirstPart();
        await expire();
        await signInAs(8);
        expect(value('#title')).toBe('');
        expect(value('#goal')).toBe('500000');
      });

      it('and keeps the saved draft for when they return', async () => {
        await fillFirstPart();
        fixture.destroy();
        await Promise.resolve();
        auth().endSession();
        start();
        await page.settle();
        expect(value('#goal')).toBe('500000');
        await signInAs(7);
        expect(value('#goal')).toBe('250000');
      });
    });
  });
});
