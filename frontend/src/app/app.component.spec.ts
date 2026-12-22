import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app.component';

describe('AppComponent', () => {
  beforeEach(async () => {
    localStorage.removeItem('sevafund_token');
    localStorage.removeItem('sevafund_user');
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it(`should have the 'SevaFund' title`, () => {
    const fixture = TestBed.createComponent(AppComponent);
    expect(fixture.componentInstance.title).toEqual('SevaFund');
  });

  it('should render the page shell: skip link, navigation, main area and footer', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('.skip-link')?.textContent).toContain('Skip to content');
    expect(page.querySelector('nav[aria-label="Main"]')?.textContent).toContain('Fundraisers');
    expect(page.querySelector('main#main router-outlet')).toBeTruthy();
    expect(page.querySelector('app-footer footer')).toBeTruthy();
  });

  // Regression: the footer used to be on screen until the page loaded, then jump (layout shift 0.30).
  it('should keep the footer below the screen while a page is still loading', () => {
    const fixture = TestBed.createComponent(AppComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const main = (fixture.nativeElement as HTMLElement).querySelector('main')!;
    expect(main.getBoundingClientRect().height).toBeGreaterThanOrEqual(window.innerHeight);
  });
});
