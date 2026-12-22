import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { AboutComponent } from './pages/about/about.component';
import { AdminSignInComponent } from './pages/admin-sign-in/admin-sign-in.component';
import { AdminComponent } from './pages/admin/admin.component';
import { CampaignDetailComponent } from './pages/campaign-detail/campaign-detail.component';
import { CampaignListComponent } from './pages/campaign-list/campaign-list.component';
import { CreateCampaignComponent } from './pages/create-campaign/create-campaign.component';
import { HomeComponent } from './pages/home/home.component';
import { HowItWorksComponent } from './pages/how-it-works/how-it-works.component';
import { NotFoundComponent } from './pages/not-found/not-found.component';
import { PrivacyComponent } from './pages/privacy/privacy.component';
import { TrustComponent } from './pages/trust/trust.component';

describe('routes', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  for (const url of ['/no-such-page', '/campaigns/1/extra', '/admin/users', '/About']) {
    it(`shows the 404 page for ${url} and keeps the address`, async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl(url, NotFoundComponent);
      expect(TestBed.inject(Router).url).toBe(url);
      expect(TestBed.inject(Title).getTitle()).toBe('Page not found · SevaFund');
      expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('This page doesn’t exist');
    });
  }

  it('leads home from the 404 page, and asks search engines to skip only that page', async () => {
    const meta = TestBed.inject(Meta);
    meta.updateTag({ name: 'robots', content: 'index, follow' });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/no-such-page', NotFoundComponent);
    expect(meta.getTag('name="robots"')?.content).toBe('noindex');

    harness.routeNativeElement!.querySelector<HTMLAnchorElement>('a.home')!.click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/');
    expect(meta.getTag('name="robots"')?.content).toBe('index, follow');
  });

  it('still leads every existing address to its own page', async () => {
    const pages: [string, Type<unknown>][] = [
      ['', HomeComponent], ['campaigns', CampaignListComponent], ['campaigns/:id', CampaignDetailComponent],
      ['how-it-works', HowItWorksComponent], ['trust', TrustComponent], ['about', AboutComponent],
      ['privacy', PrivacyComponent], ['create', CreateCampaignComponent],
      ['admin', AdminComponent], ['admin', AdminSignInComponent], ['**', NotFoundComponent],
    ];
    expect(routes.map((r) => r.path)).toEqual(pages.map(([path]) => path));
    for (const [i, [, component]] of pages.entries()) expect(await routes[i].loadComponent!()).toBe(component);
  });
});
