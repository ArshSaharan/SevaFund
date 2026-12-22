import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Page, fundraiser, person, provideFakeServer, signedInAs } from '../../../testing/page';
import { AuthService } from '../../services/auth.service';
import { AdminComponent } from './admin.component';

const QUEUE = [
  fundraiser({ id: 1, title: 'Good one', ai_trust_score: 90 }),
  fundraiser({ id: 2, title: 'Waiting one', status: 'PENDING_VERIFICATION', ai_trust_score: 60 }),
  fundraiser({ id: 3, title: 'Flagged one', status: 'FLAGGED', ai_trust_score: 20, ai_red_flags: ['Personal UPI'] }),
];
const GIFT = {
  id: 1, campaign_id: 1, campaign_title: 'Good one', donor_name: 'Asha', donor_pan: 'ABCDE1234F', amount: 500, net_amount: 488.2,
  payment_method: 'UPI', payment_status: 'SUCCESS', created_at: '2026-12-01T10:00:00Z',
};
const LEDGER = { items: [GIFT], summary: { total_donations_count: 1, total_amount_raised: 500, total_net_amount: 488.2 } };

/** The page only shows what the API allows; tests/test_admin_permissions.py proves the API refuses everyone else. */
describe('Moderation', () => {
  let fixture: ComponentFixture<AdminComponent>;
  let page: Page;

  beforeEach(() => {
    localStorage.clear();
    signedInAs(person('ADMIN'));
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: '**', children: [] }]), ...provideFakeServer()] });
    fixture = TestBed.createComponent(AdminComponent);
    page = new Page(fixture.nativeElement, () => fixture.detectChanges());
    page.text();
  });
  afterEach(() => {
    fixture.destroy();
    localStorage.clear();
  });

  const load = (queue: unknown = QUEUE, status = 200) => {
    page.answer('/admin/donations', LEDGER);
    return page.answer('/admin/flagged', queue, status);
  };
  const titles = () => page.all('.queue-card h3').map((h) => h.textContent!.trim());
  const card = (title: string) => page.all('.queue-card').find((c) => c.textContent!.includes(title))!;
  const press = (title: string, button: string) => Array.from(card(title).querySelectorAll('button')).find((b) => b.textContent!.includes(button))!.click();

  it('sends the moderator’s token with every request', () => {
    const requests = [page.request('/admin/donations'), page.request('/admin/flagged')];
    page.click('.filter-pill', 'Decision log');
    requests.push(page.request('/admin/audit-logs'));
    for (const { request } of requests) expect(request.headers.get('Authorization')).withContext(request.url).toBe('Bearer saved-token');
  });

  it('lists the riskiest first, counts them and filters by status', () => {
    load();
    expect(titles()).toEqual(['Flagged one', 'Waiting one', 'Good one']);
    expect(page.all('.metric-card').map((card) => Array.from(card.children, (part) => part.textContent)))
      .toEqual([['1', 'Waiting for a decision'], ['1', 'Flagged by the checks'], ['3', 'In the queue'], ['₹500', '1 donations']]);
    page.click('.filter-pill', 'Waiting');
    expect(titles()).toEqual(['Waiting one']);
    page.click('.filter-pill', 'Rejected');
    expect(page.text()).toContain('There are no fundraisers in this list');
  });

  it('saves a decision with its reason, confirms it and refreshes the queue', async () => {
    load();
    const note = card('Waiting one').querySelector('input')!;
    note.value = 'Estimate matches';
    note.dispatchEvent(new Event('input'));
    press('Waiting one', 'Approve');
    expect(page.answer('/admin/campaigns/2/decision', {}).body).toEqual({ decision: 'APPROVE', notes: 'Estimate matches' });
    expect(card('Waiting one').textContent).toContain('Approved.');
    await page.settle(1250);
    load([fundraiser({ id: 2, title: 'Waiting one' })]);
    expect(titles()).toEqual(['Waiting one']);
  });

  it('says so when a decision cannot be saved', () => {
    const alert = spyOn(window, 'alert');
    load();
    press('Flagged one', 'Reject');
    page.answer('/admin/campaigns/3/decision', {}, 500);
    expect(alert).toHaveBeenCalledWith('Something went wrong on our side. Please try again in a few minutes.');
    expect(card('Flagged one').querySelectorAll('button:disabled').length).toBe(0);
  });

  it('keeps a half-written reason while another tab is open', async () => {
    load();
    const note = card('Waiting one').querySelector('input')!;
    note.value = 'Half a rea';
    note.dispatchEvent(new Event('input'));
    page.click('.filter-pill', 'Donations');
    page.answer('/admin/donations', LEDGER);
    page.click('.filter-pill', 'All');
    await page.settle();
    expect(card('Waiting one').querySelector('input')!.value).toBe('Half a rea');
  });

  it('shows donations and searches them on the server', async () => {
    load();
    page.click('.filter-pill', 'Donations');
    page.answer('/admin/donations', LEDGER);
    expect(page.text('table')).toContain('PAN: ABCDE1234F');
    await page.type('input.search-input', 'asha');
    await page.settle(300); // a search waits for a pause in the typing
    page.answer('/admin/donations?search=asha', { items: [] });
    expect(page.text()).toContain('No donations match');
    await page.type('select', page.get<HTMLOptionElement>('option', '#3').value);
    page.answer('/admin/donations?campaign_id=3&search=asha', LEDGER);
    page.click('.filter-pill', 'All');
    page.click('.filter-pill', 'Donations');
    page.answer('/admin/donations?campaign_id=3&search=asha', LEDGER);
    await page.settle();
    expect(page.get<HTMLInputElement>('input.search-input').value).toBe('asha');
  });

  describe('donations search', () => {
    const PAUSE = 300;
    const url = (search: string) => '/admin/donations' + (search ? `?search=${search}` : '');
    const gift = (donor_name: string) => ({ items: [{ ...GIFT, donor_name }], summary: LEDGER.summary });
    const donors = () => page.all('.donor-title strong').map((el) => el.textContent);
    const field = () => page.get<HTMLInputElement>('input.search-input');
    /** One key press after another, without a pause. */
    const type = (...texts: string[]) => {
      for (const text of texts) {
        field().value = text;
        field().dispatchEvent(new Event('input', { bubbles: true }));
        page.text();
      }
    };

    beforeEach(async () => {
      load();
      page.click('.filter-pill', 'Donations');
      page.answer(url(''), gift('Everyone'));
      await page.settle();
    });

    it('sends one request for a quickly typed word', async () => {
      type('a', 'as', 'ash', 'asha');
      page.noRequest('/admin/donations');
      expect(page.text()).toContain('Loading donations…');
      expect(donors()).withContext('the old list is not shown for the new search').toEqual([]);
      await page.settle(PAUSE);
      page.answer(url('asha'), gift('Asha'));
      expect(donors()).toEqual(['Asha']);
      expect(page.text()).not.toContain('Loading donations…');
    });

    it('drops a slower, older request as soon as the search changes', async () => {
      type('as');
      await page.settle(PAUSE);
      const older = page.request(url('as'));
      type('ravi');
      expect(older.cancelled).toBeTrue();
      await page.settle(PAUSE);
      page.answer(url('ravi'), gift('Ravi'));
      expect(donors()).toEqual(['Ravi']);
    });

    it('also drops it for another fundraiser or a fresh look at the tab', async () => {
      type('as');
      await page.settle(PAUSE);
      const older = page.request(url('as'));
      await page.type('select', page.get<HTMLOptionElement>('option', '#3').value);
      expect(older.cancelled).toBeTrue();
      const second = page.request('/admin/donations?campaign_id=3&search=as');
      page.click('.filter-pill', 'Donations');
      expect(second.cancelled).toBeTrue();
      page.answer('/admin/donations?campaign_id=3&search=as', gift('Asha'));
      expect(donors()).toEqual(['Asha']);
    });

    it('shows everything again at once when the search is cleared, whatever was still coming', async () => {
      type('asha');
      await page.settle(PAUSE);
      const older = page.request(url('asha'));
      type('');
      expect(older.cancelled).toBeTrue();
      page.answer(url(''), gift('Everyone'));
      expect(donors()).toEqual(['Everyone']);
      await page.settle(PAUSE);
      page.noRequest('/admin/donations');
    });

    it('asks nothing when the search ends up as it was', async () => {
      type('a', '');
      expect(donors()).toEqual(['Everyone']);
      type('  ');
      await page.settle(PAUSE);
      page.noRequest('/admin/donations');
      expect(donors()).toEqual(['Everyone']);
    });

    it('says when nothing matches, and goes on from there', async () => {
      type('zzz');
      await page.settle(PAUSE);
      page.answer(url('zzz'), { items: [], summary: LEDGER.summary });
      expect(page.text()).toContain('No donations match.');
      type('asha');
      expect(page.text()).not.toContain('No donations match.');
      await page.settle(PAUSE);
      page.answer(url('asha'), gift('Asha'));
      expect(donors()).toEqual(['Asha']);
    });

    for (const status of [0, 500]) {
      it(`explains a failed search (${status}), shows no older figures, and can search again`, async () => {
        type('asha');
        await page.settle(PAUSE);
        page.answer(url('asha'), {}, status);
        expect(page.get('[role=alert]').textContent).toBeTruthy();
        expect(donors()).toEqual([]);
        expect(page.find('.ledger-stats-cluster')).toBeNull();
        expect(page.text()).not.toContain('Loading donations…');
        type('ash', 'asha');
        expect(page.find('[role=alert]')).toBeNull();
        await page.settle(PAUSE);
        page.answer(url('asha'), gift('Asha'));
        expect(donors()).toEqual(['Asha']);
      });
    }

    it('stops asking when the page is left', async () => {
      type('asha');
      fixture.destroy();
      await page.settle(PAUSE).catch(() => undefined);
      page.noRequest('/admin/donations');
    });
  });

  it('shows the decision log, and reads it again when its tab is pressed again', () => {
    load();
    page.click('.filter-pill', 'Decision log');
    page.answer('/admin/audit-logs', [{ id: 1, target_id: 3, previous_status: 'FLAGGED', new_status: 'REJECTED', reason: 'Fake', created_at: '2026-12-01T10:00:00Z' }]);
    expect(page.text('table')).toContain('Flagged to Rejected');
    page.click('.filter-pill', 'Decision log');
    page.answer('/admin/audit-logs', {}, 500);
    expect(page.text('[role=alert]')).toContain('Something went wrong on our side');
    expect(page.text()).not.toContain('No decisions yet');
  });

  for (const status of [401, 403]) {
    it(`signs out when the API answers ${status}`, () => {
      load({ detail: 'x' }, status);
      expect(TestBed.inject(AuthService).isAdmin()).toBeFalse();
      expect(page.find('.queue-card')).toBeNull();
    });
  }
});
