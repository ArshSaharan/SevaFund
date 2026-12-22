import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuditLogEntry, Campaign, CampaignAudit, CampaignListResponse, CampaignQueue, CampaignUpdate, VerificationResult } from '../models/campaign.model';
import { LISTED_MIN_SCORE } from '../shared/campaign-format';

@Injectable({
  providedIn: 'root'
})
export class CampaignService {
  private http = inject(HttpClient);
  private apiUrl = environment.apiUrl;

  getCampaigns(
    page: number = 1,
    limit: number = 12,
    category?: string,
    search?: string,
    sortBy?: 'trending' | 'newest' | 'most_funded',
    minScore?: number,
    status?: string,
  ): Observable<CampaignListResponse> {
    let params = new HttpParams().set('page', page).set('limit', limit);
    if (category && category !== 'ALL') {
      params = params.set('category', category);
    }
    if (search) {
      params = params.set('search', search);
    }
    if (sortBy) {
      params = params.set('sort_by', sortBy);
    }
    if (minScore != null) {
      params = params.set('min_score', minScore);
    }
    if (status) {
      params = params.set('status', status);
    }
    return this.http.get<CampaignListResponse>(`${this.apiUrl}/campaigns`, { params });
  }

  /**
   * What the public pages list: fundraisers a moderator has approved. The API also returns ones still
   * waiting for a decision unless a status is given, so always ask for ACTIVE here.
   */
  getListedCampaigns(options: {
    page?: number;
    limit?: number;
    category?: string;
    search?: string;
    sortBy?: 'trending' | 'newest' | 'most_funded';
    minScore?: number;
  } = {}): Observable<CampaignListResponse> {
    const minScore = Math.max(LISTED_MIN_SCORE, options.minScore ?? 0);
    return this.getCampaigns(options.page, options.limit, options.category, options.search, options.sortBy, minScore, 'ACTIVE');
  }

  getCampaign(id: number): Observable<Campaign> {
    return this.http.get<Campaign>(`${this.apiUrl}/campaigns/${id}`);
  }

  /** The latest result of the automatic checks. Responds 404 when the fundraiser has none on record. */
  getCampaignAudit(id: number): Observable<CampaignAudit> {
    return this.http.get<CampaignAudit>(`${this.apiUrl}/campaigns/${id}/audit`);
  }

  /** @deprecated use getCampaign */
  /** Organiser updates for a fundraiser, newest first as the backend returns them. */
  getCampaignUpdates(id: number): Observable<CampaignUpdate[]> {
    return this.http.get<CampaignUpdate[]>(`${this.apiUrl}/campaigns/${id}/updates`);
  }

  getCampaignById(id: number): Observable<Campaign> {
    return this.getCampaign(id);
  }

  createCampaign(campaignData: Partial<Campaign>): Observable<Campaign> {
    return this.http.post<Campaign>(`${this.apiUrl}/campaigns`, campaignData);
  }

  verifyCampaign(id: number): Observable<VerificationResult> {
    return this.http.post<VerificationResult>(`${this.apiUrl}/campaigns/${id}/verify`, {});
  }

  getAuditLogs(): Observable<AuditLogEntry[]> {
    return this.http.get<AuditLogEntry[]>(`${this.apiUrl}/admin/audit-logs`);
  }

  getAdminQueue(): Observable<CampaignQueue> {
    return this.http.get<CampaignQueue>(`${this.apiUrl}/admin/flagged`);
  }

  adminDecision(id: number, decision: string, notes?: string): Observable<Campaign> {
    return this.http.post<Campaign>(`${this.apiUrl}/admin/campaigns/${id}/decision`, { decision, notes });
  }

  /** @deprecated use getAdminQueue */
  getFlaggedCampaigns(): Observable<Campaign[]> {
    return this.http.get<Campaign[]>(`${this.apiUrl}/admin/flagged`);
  }

  /** @deprecated use adminDecision */
  submitAdminDecision(id: number, decision: string, notes?: string): Observable<Campaign> {
    return this.adminDecision(id, decision, notes);
  }
}
