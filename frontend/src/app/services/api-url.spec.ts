import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { environment as development } from '../../environments/environment.development';
import { AdminComponent } from '../pages/admin/admin.component';
import { AiService } from './ai.service';
import { AuthService } from './auth.service';
import { CampaignService } from './campaign.service';
import { DonationService } from './donation.service';

/** Regression: the API address was written into each service as http://localhost:8000, which broke any deployed site. */
describe('API address', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.removeItem('sevafund_token');
    localStorage.removeItem('sevafund_user');
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function expectRequest(call: Observable<unknown>, path: string): void {
    call.subscribe();
    const sent = http.match(() => true);
    expect(sent.map((s) => s.request.url)).toEqual([environment.apiUrl + path]);
    sent.forEach((s) => s.flush({}));
  }

  it('is on the same domain in production and on the local server in development', () => {
    expect(environment.apiUrl).toBe('/api');
    expect(development.apiUrl).toBe('http://localhost:8000/api');
  });

  it('is used by AuthService', () => {
    expectRequest(TestBed.inject(AuthService).getSignInMethods(), '/auth/methods');
  });

  it('is used by CampaignService', () => {
    expectRequest(TestBed.inject(CampaignService).getCampaign(7), '/campaigns/7');
  });

  it('is used by DonationService for the Razorpay order', () => {
    expectRequest(TestBed.inject(DonationService).createGatewayOrder(7, 500), '/donations/create-order');
  });

  it('is used by AiService, including document upload', () => {
    const ai = TestBed.inject(AiService);
    expectRequest(ai.checkCostBenchmark('MEDICAL', 'x', 1), '/ai/benchmark-cost');
    expectRequest(ai.uploadProofDocument(new File(['x'], 'x.txt')), '/documents/upload');
  });

  it('is used by the decision log on the moderation page', () => {
    const admin = TestBed.runInInjectionContext(() => new AdminComponent());
    admin.loadAuditLogs();
    http.expectOne(environment.apiUrl + '/admin/audit-logs').flush([]);
    expect(admin.loadingAuditLogs()).toBeFalse();
  });
});
