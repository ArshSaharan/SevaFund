import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Page, fundraiser, person, provideFakeServer, signedInAs } from '../../../testing/page';
import { Campaign } from '../../models/campaign.model';
import { AuthService } from '../../services/auth.service';
import { RazorpayOptions } from '../../services/razorpay-checkout';
import { CampaignDetailComponent } from './campaign-detail.component';

type FakeWindow = { Razorpay?: unknown };
const PAID = { razorpay_order_id: 'order_1', razorpay_payment_id: 'pay_1', razorpay_signature: 'sig_1' };
const ORDER = { key_id: 'key_1', amount: 100000, currency: 'INR', order_id: 'order_1' };

describe('Fundraiser page', () => {
  let page: Page;
  let harness: RouterTestingHarness;
  /** What Razorpay's window was opened with, most recent last. */
  let opened: RazorpayOptions[];

  beforeEach(() => {
    localStorage.clear();
    opened = [];
    (window as FakeWindow).Razorpay = class {
      constructor(private options: RazorpayOptions) {}
      open() { opened.push(this.options); }
    };
  });
  afterEach(() => {
    delete (window as FakeWindow).Razorpay;
    localStorage.clear();
  });

  async function visit(): Promise<void> {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'campaigns/:id', component: CampaignDetailComponent }, { path: '**', children: [] }]), ...provideFakeServer()],
    });
    harness = await RouterTestingHarness.create('/campaigns/1');
    page = new Page(harness.fixture.nativeElement, () => harness.detectChanges());
  }

  async function open(extra: Partial<Campaign> = {}): Promise<void> {
    await visit();
    page.answer('/campaigns/1', fundraiser(extra));
    page.answer('/campaigns/1/donations', [{ donor_name: 'Ravi', amount: 300, created_at: '2026-12-01T10:00:00Z' }]);
    page.answer('/campaigns/1/updates', []);
    page.answer('/campaigns/1/audit', {}, 404);
    await page.settle();
  }

  const donateButton = () => page.get<HTMLButtonElement>('aside form button[type=submit]');
  const submit = async () => {
    page.get('aside form').dispatchEvent(new Event('submit', { cancelable: true }));
    await page.settle();
  };
  /** Up to the moment Razorpay's window is open. */
  const checkout = async () => {
    await submit();
    page.answer('/donations/create-order', ORDER);
    return opened.at(-1)!;
  };

  describe('loading', () => {
    it('says it is loading, then shows the fundraiser', async () => {
      await visit();
      expect(page.text()).toContain('Loading the fundraiser');
      page.answer('/campaigns/1', fundraiser({ organizer_name: 'Priya', hospital_name: 'City Hospital' }));
      expect(page.text('h1')).toBe('Chemotherapy for Aarav');
      expect(page.text()).toContain('City Hospital');
      expect(page.text()).not.toContain('Loading the fundraiser');
      expect(document.title).toBe('Chemotherapy for Aarav · SevaFund');
    });

    it('shows the organiser’s own costs as a table with their total', async () => {
      await open();
      const costs = page.get('section[aria-labelledby=cost-title]');
      expect(costs.textContent).toContain('Medicines');
      expect(costs.textContent).toContain('₹3,00,000');
    });

    it('leaves the cost table out when there is no breakdown', async () => {
      await open({ story: 'Aarav is nine.\n\n- ₹2,50,000: Medicines' });
      expect(page.find('section[aria-labelledby=cost-title]')).toBeNull();
    });

    it('shows the checks and the kinds of document, never a link to one', async () => {
      await visit();
      page.answer('/campaigns/1', fundraiser({ proof_documents: [{ doc_type: 'PAN', title: 'secret.pdf', file_url: '/private/secret.pdf', verified: false }] }));
      page.answer('/campaigns/1/audit', { overall_score: 88, dimensions: { plausibility: 91, specificity: 82, red_flag_score: 73, documentation: 64 }, created_at: '' });
      const checks = page.text('section[aria-labelledby=check-title]');
      for (const words of ['Approved', '88 out of 100', '91 out of 100', '64 out of 100', 'PAN card']) expect(checks).toContain(words);
      expect(page.root.innerHTML).not.toContain('secret.pdf');
    });

    it('lists updates newest first', async () => {
      await visit();
      page.answer('/campaigns/1', fundraiser());
      page.answer('/campaigns/1/updates', [
        { id: 1, campaign_id: 1, content: 'Older', created_at: '2026-11-01T00:00:00Z' },
        { id: 2, campaign_id: 1, content: 'Newer', created_at: '2026-12-01T00:00:00Z' },
      ]);
      expect(page.text('section[aria-labelledby=updates-title]')).toMatch(/Newer.*Older/);
    });

    it('tells a missing fundraiser from one that could not be loaded, and can try again', async () => {
      await visit();
      page.answer('/campaigns/1', null, 0);
      expect(page.text()).toContain('couldn’t load this fundraiser');
      page.click('button', 'Try again');
      page.answer('/campaigns/1', { detail: 'Campaign not found' }, 404);
      expect(page.text()).toContain('couldn’t find this fundraiser');
    });

    for (const [status, reason] of [['PENDING_VERIFICATION', 'has not approved'], ['REJECTED', 'rejected'], ['PAUSED', 'paused'], ['COMPLETED', 'closed']]) {
      it(`takes no donations while ${status}`, async () => {
        await open({ status });
        expect(page.text('[role=status]')).toContain(reason);
        expect(page.find('aside form')).toBeNull();
      });
    }

    describe('while it waits for a moderator', () => {
      const waiting = { status: 'PENDING_VERIFICATION', title: 'Waiting fundraiser' };
      const hidden = { detail: 'Campaign not found' };

      it('disappears when its organiser signs out, also from the tab’s title', async () => {
        signedInAs(person());
        await open(waiting);
        expect(page.text('h1')).toContain('Waiting fundraiser');
        TestBed.inject(AuthService).logout();
        await page.settle();
        expect(page.text()).not.toContain('Waiting fundraiser');
        page.answer('/campaigns/1', hidden, 404);
        expect(page.text()).toContain('couldn’t find this fundraiser');
        expect(page.text()).toContain('sign in to see it');
        expect(document.title).not.toContain('Waiting fundraiser');
      });

      it('appears when its organiser signs in', async () => {
        await visit();
        page.answer('/campaigns/1', hidden, 404);
        TestBed.inject(AuthService).currentUser.set(person());
        await page.settle();
        page.answer('/campaigns/1', fundraiser(waiting));
        expect(page.text('h1')).toContain('Waiting fundraiser');
      });

      it('ignores an answer that was still on its way to someone who has signed out', async () => {
        signedInAs(person());
        await visit();
        const first = page.request('/campaigns/1');
        TestBed.inject(AuthService).logout();
        await page.settle();
        expect(first.cancelled).toBeTrue();
        page.answer('/campaigns/1', hidden, 404);
        expect(page.text()).toContain('couldn’t find this fundraiser');
      });
    });

    it('does not load a published fundraiser again when somebody signs in or out', async () => {
      await open();
      TestBed.inject(AuthService).currentUser.set(person());
      await page.settle();
      page.noRequest('/campaigns');
      expect(page.text('h1')).toContain('Chemotherapy for Aarav');
    });

    it('takes no donations for a score too low to be listed', async () => {
      await open({ ai_trust_score: 49 });
      expect(page.text('[role=status]')).toContain('scored too low');
      expect(page.find('aside form')).toBeNull();
    });
  });

  describe('choosing an amount', () => {
    it('starts at ₹500 and follows the chosen button', async () => {
      await open();
      expect(donateButton().textContent).toContain('Donate ₹500');
      page.click('aside form button', '₹2,500');
      await page.settle();
      expect(donateButton().textContent).toContain('Donate ₹2,500');
      expect(page.get('aside form button', '₹2,500').getAttribute('aria-pressed')).toBe('true');
      expect(page.get('aside form button', '₹500').getAttribute('aria-pressed')).toBe('false');
      expect(page.get<HTMLInputElement>('#give-amount').value).toBe('2500');
      expect(page.text('aside form dl')).toContain('−₹59');
    });

    it('takes any other amount', async () => {
      await open();
      await page.type('#give-amount', '750');
      expect(donateButton().textContent).toContain('Donate ₹750');
      expect(page.all('aside form [aria-pressed=true]').length).toBe(0);
    });

    for (const amount of ['9', '0', '-500', '']) {
      it(`refuses “${amount}”, even if the form is submitted anyway`, async () => {
        await open();
        await page.type('#give-amount', amount);
        expect(donateButton().disabled).toBeTrue();
        await submit();
        page.noRequest('create-order');
        expect(opened.length).toBe(0);
      });
    }

    it('accepts the smallest amount, ₹10', async () => {
      await open();
      await page.type('#give-amount', '10');
      expect(donateButton().disabled).toBeFalse();
    });

    it('asks for a PAN only when an 80G receipt is possible', async () => {
      await open();
      expect(page.find('#d-pan')).toBeNull();
    });
  });

  describe('paying', () => {
    it('creates the order for the chosen amount and opens Razorpay with what the server returned', async () => {
      signedInAs(person('USER', { phone_number: '+919876543210' }));
      await open();
      await page.type('#give-amount', '1000');
      await submit();
      expect(donateButton().disabled).toBeTrue();
      const order = page.answer('/donations/create-order', ORDER);
      expect(order.body).toEqual({ campaign_id: 1, amount: 1000 });
      expect(opened.length).toBe(1);
      expect(opened[0]).toEqual(jasmine.objectContaining({ key: 'key_1', amount: 100000, currency: 'INR', order_id: 'order_1' }));
      expect(opened[0].prefill).toEqual({ name: 'Meera Nair', email: 'meera@example.in', contact: '+919876543210' });
      page.noRequest('/donate');
    });

    it('records the donation only with Razorpay’s proof, then shows the receipt', async () => {
      await open({ is_80g_tax_exempt: true });
      await page.type('#give-amount', '1000');
      await page.type('#d-name', 'Asha');
      await page.type('#d-pan', 'ABCDE1234F');
      await page.type('#d-msg', 'Get well');
      const razorpay = await checkout();
      razorpay.handler(PAID);
      const sent = page.answer('/campaigns/1/donate', { transaction_ref: 'TXN-1', tax_exemption_80g_number: '80G-1', campaign_id: 1 }, 201);
      expect(sent.body).toEqual(jasmine.objectContaining({
        amount: 1000, payment_method: 'RAZORPAY', donor_name: 'Asha', donor_pan: 'ABCDE1234F', message: 'Get well',
        support_message: 'Get well', is_anonymous: false,
        gateway_order_id: 'order_1', gateway_payment_id: 'pay_1', gateway_signature: 'sig_1',
      }));
      const panel = page.text('aside');
      for (const words of ['Your donation is recorded', '₹1,000', 'TXN-1', '80G-1', '−₹23.60', '₹976.40', 'from 3 donors']) expect(panel).toContain(words);
      expect(page.find('aside form')).toBeNull();
      expect(page.text('section[aria-labelledby=donors-title]')).toMatch(/Asha.*Get well.*₹1,000.*Ravi/);
    });

    it('hides the name of a donor who asks for that', async () => {
      await open();
      await page.type('#d-name', 'Asha');
      await page.type('input[name=is_anonymous]', '');
      (await checkout()).handler(PAID);
      expect((page.answer('/campaigns/1/donate', {}, 201).body as { is_anonymous: boolean }).is_anonymous).toBeTrue();
      const donors = page.text('section[aria-labelledby=donors-title]');
      expect(donors).toContain('Anonymous Supporter');
      expect(donors).not.toContain('Asha');
    });

    it('lets the donor give again with their details still filled in', async () => {
      await open();
      await page.type('#d-name', 'Asha');
      await page.type('#give-amount', '1000');
      (await checkout()).handler(PAID);
      page.answer('/campaigns/1/donate', {}, 201);
      expect(document.activeElement).withContext('the form and its focus are gone').toBe(page.get('.receipt'));
      page.click('aside button', 'Donate again');
      expect(document.activeElement).toBe(page.get('aside.give'));
      await page.settle();
      expect(page.get<HTMLInputElement>('#d-name').value).toBe('Asha');
      expect(donateButton().textContent).toContain('Donate ₹1,000');
      expect(donateButton().disabled).toBeFalse();
    });

    it('records the amount that was paid, even if the field changed meanwhile', async () => {
      await open();
      await page.type('#give-amount', '1000');
      const razorpay = await checkout();
      await page.type('#give-amount', '5000');
      razorpay.handler(PAID);
      expect((page.answer('/campaigns/1/donate', {}, 201).body as { amount: number }).amount).toBe(1000);
      expect(page.text('aside')).toContain('Razorpay confirmed ₹1,000');
    });

    it('still records a payment when the donor has moved on to another page', async () => {
      await open();
      const razorpay = await checkout();
      await harness.navigateByUrl('/elsewhere');
      razorpay.handler(PAID);
      expect((page.answer('/campaigns/1/donate', {}, 201).body as { gateway_payment_id: string }).gateway_payment_id).toBe('pay_1');
    });
  });

  describe('when paying fails', () => {
    const problem = () => page.text('aside form [role=alert]');

    it('says no payment was taken when the order is refused', async () => {
      await open();
      await submit();
      page.answer('/donations/create-order', { detail: 'secret stack trace' }, 503);
      expect(problem()).toBe('Online payments are unavailable right now. No payment was taken.');
      expect(opened.length).toBe(0);
      expect(donateButton().disabled).toBeFalse();
    });

    it('says so when Razorpay cannot be loaded', async () => {
      await open();
      delete (window as FakeWindow).Razorpay;
      const append = document.head.appendChild.bind(document.head);
      spyOn(document.head, 'appendChild').and.callFake(<T extends Node>(node: T): T => {
        if (!(node instanceof HTMLScriptElement)) return append(node);
        setTimeout(() => node.onerror?.(new Event('error')));
        return node;
      });
      await submit();
      await page.settle(20);
      expect(problem()).toContain('No payment was taken');
      page.noRequest('create-order');
    });

    it('goes back to the form when the donor closes Razorpay', async () => {
      await open();
      (await checkout()).modal.ondismiss();
      expect(donateButton().disabled).toBeFalse();
      page.noRequest('/donate');
    });

    it('does not record a payment that lacks Razorpay’s signature', async () => {
      await open();
      (await checkout()).handler({ razorpay_order_id: 'order_1', razorpay_payment_id: 'pay_1' });
      expect(problem()).toContain('could not be confirmed');
      page.noRequest('/donate');
    });

    it('never asks someone who has paid to pay again', async () => {
      await open();
      (await checkout()).handler(PAID);
      page.answer('/campaigns/1/donate', { detail: 'Payment signature mismatch.' }, 400);
      expect(problem()).toContain('pay_1 (Payment signature mismatch.)');
      expect(problem()).toContain('do not pay again');
      expect(page.text('aside')).not.toContain('Your donation is recorded');
    });
  });
});
