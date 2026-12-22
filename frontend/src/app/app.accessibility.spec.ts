import { HttpTestingController } from '@angular/common/http/testing';
import { ChangeDetectionStrategy, Component, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Page, fundraiser, person, provideFakeServer, signedInAs } from '../testing/page';
import { ScrubTextDirective } from './animation';
import { KeepFocusDirective } from './components/dialog/keep-focus.directive';
import { AppComponent } from './app.component';
import { AdminComponent } from './pages/admin/admin.component';
import { CampaignListComponent } from './pages/campaign-list/campaign-list.component';
import { CreateCampaignComponent } from './pages/create-campaign/create-campaign.component';

@Component({ changeDetection: ChangeDetectionStrategy.Eager, template: '<h1>A page</h1>' })
class SomePageComponent {}

@Component({ changeDetection: ChangeDetectionStrategy.Eager, template: '<h1>Another page</h1>' })
class OtherPageComponent {}

@Component({ imports: [KeepFocusDirective], changeDetection: ChangeDetectionStrategy.Eager, template: '<button appKeepFocus [disabled]="busy">Save</button><input />' })
class SavingComponent {
  busy = false;
}

@Component({ imports: [ScrubTextDirective], changeDetection: ChangeDetectionStrategy.Eager, template: '<p appScrubText>Is the patient\n  real?</p>' })
class ScrubComponent {}

/** What people who use a keyboard or a screen reader depend on, beyond what the linter can see in a template. */
describe('Keyboard and screen readers', () => {
  let fixture: ComponentFixture<unknown>;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'other', component: OtherPageComponent }, { path: '**', component: SomePageComponent }]),
        ...provideFakeServer(),
      ],
    });
  });
  afterEach(() => {
    fixture.destroy();
    localStorage.clear();
  });

  function start(type: Type<unknown>): Page {
    fixture = TestBed.createComponent(type);
    document.body.appendChild(fixture.nativeElement);
    const page = new Page(fixture.nativeElement, () => fixture.detectChanges());
    page.text();
    return page;
  }
  /** No level may be skipped on the way down: h1, then h2, then h3. */
  function expectOrderedHeadings(page: Page, first: number): void {
    let last = first;
    for (const heading of page.all('h1, h2, h3, h4')) {
      const level = Number(heading.tagName[1]);
      expect(level).withContext(`${heading.tagName} "${heading.textContent}" after h${last}`).toBeLessThanOrEqual(last + 1);
      last = level;
    }
  }

  it('starts a new page at its top, but leaves the focus alone when the site opens', async () => {
    const page = start(AppComponent);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/one');
    expect(document.activeElement).toBe(document.body);
    page.get('header a', 'About').focus();
    await router.navigateByUrl('/other');
    expect(document.activeElement).toBe(page.get('main'));
  });

  it('gives the menu button the focus when the menu closes around it', () => {
    const page = start(AppComponent);
    const toggle = page.get('[aria-controls=mobile-menu]');
    toggle.style.display = 'inline-flex'; // hidden on a window as wide as the test's
    toggle.click();
    page.get('#mobile-menu a', 'About').focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.activeElement).toBe(toggle);
  });

  it('reads out scroll-lit text once, as a sentence', () => {
    const page = start(ScrubComponent);
    expect(page.get('p[appScrubText]').getAttribute('aria-hidden')).toBe('true');
    expect(page.get('p[appScrubText]').hasAttribute('aria-label')).toBeFalse();
    expect(page.all('p.sr-only').map((p) => p.textContent)).toEqual(['Is the patient real?']);
  });

  it('gives a button back the focus it lost by being disabled', async () => {
    const page = start(SavingComponent);
    const saving = fixture.componentInstance as SavingComponent;
    const button = page.get('button');
    const save = async (meanwhile = () => {}) => {
      button.focus();
      button.click();
      saving.busy = true;
      await page.settle();
      button.blur(); // browsers do this at different moments
      meanwhile();
      saving.busy = false;
      await page.settle();
      await page.settle();
    };
    await save();
    expect(document.activeElement).toBe(button);
    await save(() => page.get('input').focus());
    expect(document.activeElement).withContext('moved on meanwhile').toBe(page.get('input'));
  });

  it('orders the headings of the listing', () => {
    const page = start(CampaignListComponent);
    TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/campaigns')).flush({ campaigns: [fundraiser()], total: 1 });
    expect(page.all('h3').length).toBe(1);
    expectOrderedHeadings(page, 1);
  });

  it('moves to the heading of the next part of the form', async () => {
    const page = start(CreateCampaignComponent);
    page.click('.nav button', 'Continue');
    await page.settle(5);
    expect(document.activeElement).toBe(page.get('h2', 'What happened'));
    page.click('.nav button', 'Back');
    await page.settle(5);
    expect(document.activeElement).toBe(page.get('h2', 'Who needs help'));
  });

  it('names and orders everything on the moderators’ page', async () => {
    signedInAs(person('ADMIN'));
    const page = start(AdminComponent);
    page.answer('/admin/donations', { items: [{ id: 1, campaign_id: 1, donor_name: 'Asha', amount: 5, created_at: '2026-12-01T10:00:00Z' }] });
    page.answer('/admin/flagged', [fundraiser({ id: 1, title: 'One' }), fundraiser({ id: 2, title: 'Two' })]);
    const names = page.all('.queue-card .btn-group > *').map((el) => el.getAttribute('aria-label'));
    expect(new Set(names).size).withContext('every button says which fundraiser it is for').toBe(8);
    expect(page.all('.decision-input').map((el) => el.getAttribute('aria-label'))[1]).toContain('Two');
    expectOrderedHeadings(page, 0);
    page.click('.filter-pill', 'Donations');
    page.answer('/admin/donations', { items: [{ id: 1, campaign_id: 1, donor_name: 'Asha', amount: 5, created_at: '2026-12-01T10:00:00Z' }] });
    expect(page.all('.filter-pill[aria-pressed=true]').map((el) => el.textContent!.trim())).toEqual(['Donations']);
    for (const field of page.all('app-donations-table input, app-donations-table select')) expect(field.getAttribute('aria-label')).toBeTruthy();
    expect(page.text('app-donations-table [role=status]')).toBe('1 donation listed');
    expect(page.get('.table-responsive').tabIndex).toBe(0);
    expectOrderedHeadings(page, 0);
    page.click('.filter-pill', 'Decision log');
    page.answer('/admin/audit-logs', [{ id: 1, target_id: 3, created_at: '2026-12-01T10:00:00Z' }]);
    expect(page.get('.table-responsive').tabIndex).toBe(0);
    expectOrderedHeadings(page, 0);
  });
});
