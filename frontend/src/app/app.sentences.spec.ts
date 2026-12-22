import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { fundraiser, provideFakeServer } from '../testing/page';
import { CampaignPanelComponent } from './components/campaign-panel/campaign-panel.component';
import { CampaignRowComponent } from './components/campaign-row/campaign-row.component';
import { VerificationResult } from './models/campaign.model';
import { VerificationRecordComponent } from './pages/campaign-detail/verification-record.component';
import { CampaignListComponent } from './pages/campaign-list/campaign-list.component';
import { CreateFormService } from './pages/create-campaign/create-form.service';
import { FormProgressComponent } from './pages/create-campaign/form-progress.component';
import { ReviewStepComponent } from './pages/create-campaign/review-step.component';

/** An @if inside a sentence keeps the spaces written around its words. Laid out over several lines, it adds some. */
describe('Sentences with an optional part', () => {
  const campaign = fundraiser({ category: 'MEDICAL', hospital_name: 'City Hospital', city: 'Vellore', state: 'Tamil Nadu', ai_trust_score: 72, ai_verified_at: '2026-05-05T06:00:00Z' });

  function read<T>(component: Type<T>, selector: string, inputs: Record<string, unknown> = {}, prepare?: (it: T) => void): string[] {
    const fixture = TestBed.createComponent(component);
    Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
    prepare?.(fixture.componentInstance);
    fixture.detectChanges();
    // Spaces are shown one at a time on the page, so that is how they count here.
    return [...(fixture.nativeElement as HTMLElement).querySelectorAll(selector)].map((e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim());
  }

  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([]), ...provideFakeServer(), CreateFormService] }));

  it('reads well on a fundraiser and in the lists', () => {
    expect(read(VerificationRecordComponent, 'dd', { campaign })).toContain('72 out of 100, on 5 May 2026');
    expect(read(CampaignRowComponent, '.where', { campaign })[0]).toMatch(/^\S.* · City Hospital$/);
    expect(read(CampaignPanelComponent, '.where', { campaign })[0]).toMatch(/^\S.* in Vellore\b/);
  });

  it('reads well above the search results', () => {
    const [found] = read(CampaignListComponent, '.under p', {}, (list) => {
      Object.assign(list, { total: 1, selectedCategory: 'MEDICAL', searchQuery: 'heart' });
      list.loading.set(false);
    });
    expect(found).toMatch(/^1 fundraiser in \S.*\S matching “heart”$/);
  });

  it('reads well in the create form', () => {
    expect(read(FormProgressComponent, 'li', { steps: ['Who', 'What'], current: 1 })).toEqual(['Done: 1. Who', '2. What']);
  });

  it('reads well under the automatic check', () => {
    const supporting_evidence = [{ document_title: 'Estimate', page: 3, excerpt: 'Total' }, { document_title: 'Letter', excerpt: 'Dear' }];
    const shown = read(ReviewStepComponent, 'details li', {}, (step) => {
      step.state.verifying.set(false);
      step.state.checkResult.set({ overall_score: 80, supporting_evidence } as unknown as VerificationResult);
    });
    expect(shown).toEqual(['Estimate, page 3: Total', 'Letter: Dear']);
  });
});
