import { Component, ElementRef, OnDestroy, OnInit, ViewChild, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Subject, Subscription, debounceTime, distinctUntilChanged } from 'rxjs';
import { CampaignService } from '../../services/campaign.service';
import { SmoothScrollService } from '../../services/smooth-scroll.service';
import { Campaign } from '../../models/campaign.model';
import { CampaignRowComponent } from '../../components/campaign-row/campaign-row.component';
import { PageHeadComponent } from '../../components/page-head/page-head.component';
import { RevealDirective } from '../../animation';
import { CATEGORIES, HIGH_SCORE, categoryLabel } from '../../shared/campaign-format';

type SortKey = 'trending' | 'newest' | 'most_funded';

@Component({
  selector: 'app-campaign-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, CampaignRowComponent, PageHeadComponent, RevealDirective],
  template: `
    <app-page-head heading="Fundraisers" [weave]="2">
      <p class="lede">
        A moderator has approved every fundraiser on this page.
        <a routerLink="/trust" class="text-link">What that does and doesn’t mean</a>
      </p>
    </app-page-head>

    <div class="container body" #results>
      <form class="filters" role="search" (ngSubmit)="reload()">
        <div class="field grow">
          <label class="form-label" for="q">Search</label>
          <input id="q" type="search" class="input" name="q" placeholder="Name, hospital, city or illness" [ngModel]="searchQuery" (ngModelChange)="onSearch($event)" />
        </div>
        <div class="field">
          <label class="form-label" for="cat">Cause</label>
          <select id="cat" class="input" name="cat" [ngModel]="selectedCategory" (ngModelChange)="selectCategory($event)">
            <option value="ALL">All causes</option>
            <option *ngFor="let c of categories" [value]="c.value">{{ c.label }}</option>
          </select>
        </div>
        <div class="field">
          <label class="form-label" for="sort">Order by</label>
          <select id="sort" class="input" name="sort" [(ngModel)]="sortBy" (ngModelChange)="reload()">
            <option value="trending">Most donors</option>
            <option value="newest">Newest</option>
            <option value="most_funded">Most raised</option>
          </select>
        </div>
      </form>

      <div class="under">
        <p aria-live="polite">
          <ng-container *ngIf="!loading() && !failed()">
            {{ total }} {{ total === 1 ? 'fundraiser' : 'fundraisers' }}<ng-container *ngIf="selectedCategory !== 'ALL'"> in {{ labelOf(selectedCategory) }}</ng-container><ng-container *ngIf="searchQuery"> matching “{{ searchQuery }}”</ng-container>
          </ng-container>
          <ng-container *ngIf="loading()">Loading fundraisers…</ng-container>
        </p>
        <label class="check-line">
          <input type="checkbox" [(ngModel)]="highScoreOnly" (ngModelChange)="reload()" />
          Only show check scores of 80 or more
        </label>
      </div>

      <p class="notice error" role="alert" *ngIf="failed()">
        The fundraisers could not be loaded. Check your connection, then
        <button type="button" class="text-link" (click)="loadCampaigns()">try again</button>.
      </p>

      <div class="notice" *ngIf="!loading() && !failed() && !campaigns().length">
        <p><strong>No fundraisers match.</strong> Try another word or cause.</p>
        <button class="btn btn-outline btn-sm mt-3" type="button" (click)="resetFilters()">Clear the filters</button>
      </div>

      <h2 class="sr-only">Fundraisers found</h2>
      <div class="results" [class.stale]="loading()">
        <app-campaign-row *ngFor="let c of campaigns(); trackBy: trackById; let i = index" [campaign]="c" appReveal [revealDelay]="(i % 4) * 0.07"></app-campaign-row>
      </div>

      <nav class="pages" *ngIf="totalPages > 1" aria-label="Pages of fundraisers">
        <button class="btn btn-outline btn-sm" type="button" [disabled]="currentPage === 1" (click)="goToPage(currentPage - 1)">Previous</button>
        <span>Page {{ currentPage }} of {{ totalPages }}</span>
        <button class="btn btn-outline btn-sm" type="button" [disabled]="currentPage === totalPages" (click)="goToPage(currentPage + 1)">Next</button>
      </nav>
    </div>
  `,
  styles: [`
    .body { padding-block: clamp(32px, 4vw, 56px) var(--section-y); }

    .filters { display: flex; flex-wrap: wrap; gap: 16px; }
    .field { flex: 0 1 200px; }
    .field.grow { flex: 1 1 320px; }

    .under {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px 24px;
      margin-block: 20px 16px;
      color: var(--ink-3);
      font-size: 1rem;
    }

    .results { transition: opacity 0.3s ease; }
    .stale { opacity: 0.5; }

    .pages { display: flex; align-items: center; justify-content: center; gap: 20px; margin-top: 32px; font-size: 1rem; }

    @media (max-width: 640px) {
      .field { flex: 1 1 140px; }
      .field.grow { flex-basis: 100%; }
    }
  `],
})
export class CampaignListComponent implements OnInit, OnDestroy {
  @ViewChild('results', { static: true }) resultsRef!: ElementRef<HTMLElement>;

  private campaignService = inject(CampaignService);
  private scroll = inject(SmoothScrollService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  campaigns = signal<Campaign[]>([]);
  loading = signal(true);
  failed = signal(false);

  readonly categories = CATEGORIES;
  readonly labelOf = categoryLabel;
  selectedCategory = 'ALL';
  searchQuery = '';
  sortBy: SortKey = 'trending';
  highScoreOnly = false;
  currentPage = 1;
  totalPages = 1;
  total = 0;
  readonly pageSize = 10;

  private search$ = new Subject<string>();
  private subs = new Subscription();
  private request?: Subscription;

  ngOnInit(): void {
    // The cause lives in the address (?category=…), so links from other pages and the back button work.
    this.subs.add(
      this.route.queryParamMap.subscribe((params) => {
        const category = (params.get('category') || 'ALL').toUpperCase();
        this.selectedCategory = CATEGORIES.some((c) => c.value === category) ? category : 'ALL';
        this.reload();
      }),
    );
    this.subs.add(this.search$.pipe(debounceTime(300), distinctUntilChanged()).subscribe(() => this.reload()));
  }

  loadCampaigns(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.request?.unsubscribe();
    this.request = this.campaignService
      .getListedCampaigns({
        page: this.currentPage,
        limit: this.pageSize,
        category: this.selectedCategory,
        search: this.searchQuery.trim() || undefined,
        sortBy: this.sortBy,
        minScore: this.highScoreOnly ? HIGH_SCORE : undefined,
      })
      .subscribe({
        next: (res) => {
          this.campaigns.set(res.campaigns || res.items || []);
          this.total = res.total || 0;
          this.totalPages = Math.ceil(this.total / this.pageSize) || 1;
          this.loading.set(false);
        },
        error: () => {
          this.campaigns.set([]);
          this.total = 0;
          this.totalPages = 1;
          this.failed.set(true);
          this.loading.set(false);
        },
      });
  }

  reload(): void {
    this.currentPage = 1;
    this.loadCampaigns();
  }

  onSearch(value: string): void {
    this.searchQuery = value;
    this.search$.next(value.trim());
  }

  selectCategory(category: string): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { category: category === 'ALL' ? null : category } });
  }

  resetFilters(): void {
    this.searchQuery = '';
    this.highScoreOnly = false;
    if (this.selectedCategory === 'ALL') this.reload();
    else this.selectCategory('ALL');
  }

  goToPage(page: number): void {
    this.currentPage = page;
    this.loadCampaigns();
    this.scroll.scrollTo(this.resultsRef.nativeElement);
  }

  trackById(_: number, c: Campaign): number {
    return c.id;
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
    this.request?.unsubscribe();
  }
}
