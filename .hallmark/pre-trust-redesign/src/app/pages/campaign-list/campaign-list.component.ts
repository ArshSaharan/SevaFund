import { Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { Subject, Subscription, debounceTime, distinctUntilChanged } from 'rxjs';
import { CampaignService } from '../../services/campaign.service';
import { SmoothScrollService } from '../../services/smooth-scroll.service';
import { Campaign } from '../../models/campaign.model';
import { CampaignCardComponent } from '../../components/campaign-card/campaign-card.component';
import { InviteCardComponent } from '../../components/invite-card/invite-card.component';
import { MOTION, gsap, ScrollTrigger, isBrowser, prefersReducedMotion } from '../../animation';

type SortKey = 'trending' | 'newest' | 'most_funded';

const CATEGORIES: { value: string; label: string }[] = [
  { value: 'ALL', label: 'All causes' },
  { value: 'MEDICAL', label: 'Medical' },
  { value: 'EMERGENCY', label: 'Emergency' },
  { value: 'EDUCATION', label: 'Education' },
  { value: 'COMMUNITY', label: 'Community' },
  { value: 'MEMORIAL', label: 'Memorial' },
  { value: 'ANIMALS', label: 'Animals' },
];

/** Matches the backend's auto-approve threshold. */
const VERIFIED_SCORE = 80;

@Component({
  selector: 'app-campaign-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, CampaignCardComponent, InviteCardComponent, ...MOTION],
  template: `
    <!-- Page header: centred, with the causes floating around it -->
    <section class="explore-hero page-band" #hero>
      <div class="bubbles" aria-hidden="true">
        <span
          *ngFor="let b of bubbles"
          class="bubble"
          [style.--x]="b.x"
          [style.--y]="b.y"
          [style.--s]="b.size"
          [style.--d]="b.float"
          [style.--depth]="b.depth"
        >
          <img [src]="b.image" alt="" loading="lazy" />
          <span class="bubble-tag" *ngIf="b.tag">{{ b.tag }}</span>
        </span>
      </div>

      <div class="container hero-center">
        <p class="eyebrow" appReveal="fade">Donate</p>
        <h1 class="display-lg explore-title" appSplit [splitOnLoad]="true" [splitDelay]="0.1">Explore verified fundraisers</h1>
        <p class="lede" appReveal [revealDelay]="0.3">
          Every fundraiser carries a trust score built from cost benchmarks, specificity,
          red-flag screening and documents. Look for it before you give.
        </p>
        <p class="live-pill" *ngIf="!loading() && total > 0" appReveal="fade" [revealDelay]="0.5">
          <span class="live-dot" aria-hidden="true"></span>
          {{ total }} {{ total === 1 ? 'fundraiser' : 'fundraisers' }} live right now
        </p>
      </div>
    </section>

    <section class="explore-wrap paper-dots" aria-label="Fundraisers"><div class="container explore-body" #results id="campaigns">
      <!-- Toolbar -->
      <div class="toolbar">
        <div class="search-wrap">
          <svg class="search-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          <label class="sr-only" for="campaign-search">Search fundraisers</label>
          <input
            id="campaign-search"
            type="search"
            class="input search-input"
            placeholder="Search by cause, patient, hospital or city…"
            [ngModel]="searchQuery"
            (ngModelChange)="onSearch($event)"
          />
        </div>

        <div class="toolbar-right">
          <label class="verified-toggle">
            <input type="checkbox" [(ngModel)]="verifiedOnly" (ngModelChange)="reload()" />
            <span class="switch" aria-hidden="true"></span>
            Verified only (80+)
          </label>
          <label class="sr-only" for="campaign-sort">Sort fundraisers</label>
          <select id="campaign-sort" class="input sort-select" [(ngModel)]="sortBy" (ngModelChange)="reload()">
            <option value="trending">Trending</option>
            <option value="newest">Newest</option>
            <option value="most_funded">Most funded</option>
          </select>
        </div>
      </div>

      <div class="category-row" role="group" aria-label="Filter by category">
        <button
          *ngFor="let cat of categories"
          type="button"
          class="chip"
          [class.active]="selectedCategory === cat.value"
          [attr.aria-pressed]="selectedCategory === cat.value"
          (click)="selectCategory(cat.value)"
        >{{ cat.label }}</button>
      </div>

      <p class="result-count" aria-live="polite">
        <ng-container *ngIf="!loading()">
          {{ total }} {{ total === 1 ? 'fundraiser' : 'fundraisers' }}
          <span *ngIf="selectedCategory !== 'ALL'">in {{ categoryLabel(selectedCategory) }}</span>
          <span *ngIf="searchQuery">matching “{{ searchQuery }}”</span>
        </ng-container>
      </p>

      <!-- Loading -->
      <div class="grid" *ngIf="loading()" aria-busy="true">
        <div class="skeleton skeleton-card" *ngFor="let s of [1, 2, 3, 4, 5, 6]"></div>
      </div>

      <!-- Empty -->
      <div class="empty-state" *ngIf="!loading() && campaigns().length === 0" appReveal="scale">
        <span class="empty-icon" aria-hidden="true">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
            <circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
        </span>
        <p class="display-sm">No fundraisers match yet</p>
        <p>Try a different search or category{{ verifiedOnly ? ', or include fundraisers still under review' : '' }}.</p>
        <div class="empty-actions">
          <button class="btn btn-outline btn-sm" type="button" (click)="resetFilters()">Reset filters</button>
          <a class="btn btn-primary btn-sm" routerLink="/create">Start a fundraiser</a>
        </div>
      </div>

      <!-- Grid -->
      <div class="grid" #grid *ngIf="!loading() && campaigns().length > 0">
        <app-campaign-card *ngFor="let c of campaigns(); trackBy: trackById" [campaign]="c" class="grid-item"></app-campaign-card>
        <!-- On the last page, the next slot invites a new fundraiser -->
        <app-invite-card *ngIf="currentPage === totalPages" class="grid-item"></app-invite-card>
      </div>

      <!-- Pagination -->
      <nav class="pagination" *ngIf="totalPages > 1" aria-label="Pagination">
        <button class="btn btn-outline btn-sm" type="button" [disabled]="currentPage === 1" (click)="goToPage(currentPage - 1)">Previous</button>
        <span class="page-indicator">Page {{ currentPage }} of {{ totalPages }}</span>
        <button class="btn btn-outline btn-sm" type="button" [disabled]="currentPage === totalPages" (click)="goToPage(currentPage + 1)">Next</button>
      </nav>
    </div></section>
  `,
  styles: [`
    :host { display: block; }

    .explore-hero {
      padding: clamp(56px, 7vw, 104px) 0 clamp(104px, 10vw, 140px);
    }

    .hero-center {
      position: relative;
      z-index: 1;
      display: grid;
      justify-items: center;
      text-align: center;
    }

    .hero-center .lede { margin-inline: auto; max-width: 36em; }

    .explore-title { margin: 12px 0 16px; max-width: 14ch; }

    .live-pill {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      margin-top: 22px;
      padding: 8px 16px 8px 12px;
      border: 1px solid var(--line);
      border-radius: var(--radius-full);
      background: var(--surface);
      font-size: 14px;
      font-weight: 650;
      color: var(--ink-2);
    }

    .live-dot {
      position: relative;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--leaf);
    }

    .live-dot::after {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: 50%;
      background: var(--leaf);
      animation: live-ping 1.8s ease-out infinite;
    }

    @keyframes live-ping { to { transform: scale(2.6); opacity: 0; } }

    /* Floating cause photos: they drift on their own and lean toward the pointer */
    .bubbles { position: absolute; inset: 0; pointer-events: none; }

    .bubble {
      position: absolute;
      left: calc(var(--x) * 1%);
      top: calc(var(--y) * 1%);
      width: calc(var(--s) * 1px);
      aspect-ratio: 1;
      translate: calc(var(--mx, 0) * var(--depth) * 1px) calc(var(--my, 0) * var(--depth) * 1px);
      transition: translate 0.8s cubic-bezier(0.2, 0.9, 0.25, 1);
      animation: bob calc(var(--d) * 1s) ease-in-out infinite alternate;
    }

    .bubble img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      border: 5px solid var(--surface);
      border-radius: 50%;
      box-shadow: 0 20px 40px -20px color-mix(in oklab, var(--shadow-tint) 60%, transparent);
    }

    .bubble-tag {
      position: absolute;
      left: 50%;
      bottom: -10px;
      translate: -50% 0;
      padding: 4px 10px;
      border-radius: var(--radius-full);
      background: var(--ink);
      color: var(--paper);
      font-size: 12px;
      font-weight: 700;
      white-space: nowrap;
    }

    @keyframes bob {
      from { transform: translateY(0) rotate(-2deg); }
      to { transform: translateY(-16px) rotate(3deg); }
    }

    @media (max-width: 860px) {
      .bubbles { display: none; }
    }

    @media (prefers-reduced-motion: reduce) {
      .bubble { animation: none; transition: none; }
      .live-dot::after { animation: none; }
    }

    .explore-body { padding-bottom: clamp(32px, 4vw, 56px); }

    /* The toolbar is raised over the header band's lower edge */
    .toolbar {
      position: relative;
      z-index: 1;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin-top: -36px;
      padding: 10px;
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: var(--radius-full);
      box-shadow: 0 24px 48px -28px color-mix(in oklab, var(--shadow-tint) 45%, transparent), 0 2px 6px -2px color-mix(in oklab, var(--shadow-tint) 8%, transparent);
    }

    .search-wrap { position: relative; flex: 1; min-width: 240px; }

    .search-icon {
      position: absolute;
      left: 16px;
      top: 50%;
      transform: translateY(-50%);
      color: var(--ink-3);
    }

    .search-input {
      height: 46px;
      padding-left: 44px;
      border: none;
      border-radius: var(--radius-full);
      background: transparent;
      font-size: 15px;
    }

    .search-input:focus { box-shadow: none; }
    .search-wrap:focus-within { outline: 2px solid var(--primary); outline-offset: 2px; border-radius: var(--radius-full); }

    .toolbar-right { display: flex; align-items: center; gap: 12px; }

    .sort-select {
      height: 46px;
      min-width: 160px;
      border-radius: var(--radius-full);
      background-color: var(--paper);
    }

    .verified-toggle {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 0 8px;
      font-size: 13.5px;
      font-weight: 600;
      color: var(--ink-2);
      cursor: pointer;
      white-space: nowrap;
    }

    .verified-toggle input { position: absolute; opacity: 0; pointer-events: none; }

    .switch {
      position: relative;
      width: 36px;
      height: 20px;
      border-radius: var(--radius-full);
      background: var(--slate-200);
      transition: background-color 0.3s ease;
    }

    .switch::after {
      content: '';
      position: absolute;
      top: 3px;
      left: 3px;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: var(--surface);
      box-shadow: var(--shadow-sm);
      transition: transform 0.4s var(--ease-expo);
    }

    .verified-toggle input:checked + .switch { background: var(--leaf); }
    .verified-toggle input:checked + .switch::after { transform: translateX(16px); }
    .verified-toggle input:focus-visible + .switch { outline: 2px solid var(--accent); outline-offset: 2px; }

    .category-row {
      display: flex;
      gap: 8px;
      margin: 20px 0 12px;
      overflow-x: auto;
      padding-bottom: 4px;
      scrollbar-width: none;
    }

    .result-count {
      min-height: 24px;
      margin-bottom: 24px;
      font-size: 14px;
      color: var(--ink-3);
    }

    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
      gap: 28px;
    }

    .skeleton-card { height: 440px; border-radius: var(--radius-xl); }

    .empty-state {
      display: grid;
      justify-items: center;
      gap: 12px;
      padding: 80px 24px;
      text-align: center;
      color: var(--ink-2);
      border: 1px dashed var(--line);
      border-radius: var(--radius-2xl);
    }

    .empty-icon {
      display: grid;
      place-items: center;
      width: 64px;
      height: 64px;
      margin-bottom: 4px;
      border-radius: 50%;
      background: var(--primary-light);
      color: var(--primary);
    }

    .empty-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin-top: 4px; }

    .pagination {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 16px;
      margin-top: 56px;
    }

    .page-indicator { font-size: 14px; font-weight: 600; color: var(--ink-3); }

    @media (max-width: 760px) {
      .toolbar { border-radius: var(--radius-xl); }
      .toolbar-right { width: 100%; justify-content: space-between; gap: 8px; }
      .sort-select { min-width: 0; flex: 0 1 150px; }
    }
  `]
})
export class CampaignListComponent implements OnInit, OnDestroy {
  @ViewChild('results', { static: true }) resultsRef!: ElementRef<HTMLElement>;
  @ViewChild('hero', { static: true }) heroRef!: ElementRef<HTMLElement>;

  /** Cause photos floating around the header; positions in %, size in px, float in s. */
  readonly bubbles = [
    { image: '/assets/photos/doctor-masked.jpg', x: 5, y: 14, size: 124, float: 5.5, depth: 26, tag: 'Medical' },
    { image: '/assets/photos/students-classroom.jpg', x: 12, y: 60, size: 98, float: 6.5, depth: 14, tag: 'Education' },
    { image: '/assets/photos/hospital-ward.jpg', x: 1, y: 44, size: 70, float: 4.8, depth: 10, tag: '' },
    { image: '/assets/photos/relief-distribution.jpg', x: 85, y: 12, size: 112, float: 6, depth: 22, tag: 'Community' },
    { image: '/assets/photos/animals-rescue.jpg', x: 80, y: 58, size: 132, float: 7, depth: 32, tag: 'Animal rescue' },
    { image: '/assets/photos/family-portrait.jpg', x: 93, y: 40, size: 74, float: 5.2, depth: 12, tag: '' },
  ];

  private campaignService = inject(CampaignService);
  private smoothScroll = inject(SmoothScrollService);
  private route = inject(ActivatedRoute);
  private zone = inject(NgZone);

  campaigns = signal<Campaign[]>([]);
  loading = signal(true);

  readonly categories = CATEGORIES;
  selectedCategory = 'ALL';
  searchQuery = '';
  sortBy: SortKey = 'trending';
  verifiedOnly = false;
  currentPage = 1;
  totalPages = 1;
  total = 0;
  readonly pageSize = 9;

  private search$ = new Subject<string>();
  private subs = new Subscription();
  private request?: Subscription;
  private ctx?: gsap.Context;

  ngOnInit(): void {
    this.leanBubbles();
    // Footer & other pages deep-link here with ?category=…
    this.subs.add(
      this.route.queryParamMap.subscribe((params) => {
        const category = (params.get('category') || 'ALL').toUpperCase();
        this.selectedCategory = CATEGORIES.some((c) => c.value === category) ? category : 'ALL';
        this.currentPage = 1;
        this.loadCampaigns();
      }),
    );

    this.subs.add(
      this.search$.pipe(debounceTime(300), distinctUntilChanged()).subscribe(() => this.reload()),
    );
  }

  loadCampaigns(): void {
    this.loading.set(true);
    this.request?.unsubscribe();

    const category = this.selectedCategory === 'ALL' ? undefined : this.selectedCategory;
    this.request = this.campaignService
      .getCampaigns(
        this.currentPage,
        this.pageSize,
        category,
        this.searchQuery.trim() || undefined,
        this.sortBy,
        this.verifiedOnly ? VERIFIED_SCORE : undefined,
      )
      .subscribe({
        next: (res) => {
          this.campaigns.set(res.campaigns || res.items || []);
          this.total = res.total || 0;
          this.totalPages = Math.ceil(this.total / this.pageSize) || 1;
          this.loading.set(false);
          this.zone.runOutsideAngular(() => setTimeout(() => this.animateCards(), 0));
        },
        error: () => {
          this.campaigns.set([]);
          this.total = 0;
          this.loading.set(false);
          this.smoothScroll.refresh();
        },
      });
  }

  /** Cards rise in batches as they scroll into view. */
  private animateCards(): void {
    if (!isBrowser) return;
    this.ctx?.revert();

    if (!prefersReducedMotion()) {
      this.ctx = gsap.context(() => {
        const cards = this.resultsRef.nativeElement.querySelectorAll('.grid-item');
        gsap.set(cards, { autoAlpha: 0, y: 56 });
        ScrollTrigger.batch(cards, {
          start: 'top 92%',
          once: true,
          onEnter: (batch) =>
            gsap.to(batch, {
              autoAlpha: 1,
              y: 0,
              stagger: 0.08,
              duration: 1,
              clearProps: 'transform,opacity,visibility',
            }),
        });
      }, this.resultsRef.nativeElement);
    }
    this.smoothScroll.refresh();
  }

  reload(): void {
    this.currentPage = 1;
    this.loadCampaigns();
  }

  onSearch(value: string): void {
    this.searchQuery = value;
    this.search$.next(value.trim());
  }

  selectCategory(cat: string): void {
    if (this.selectedCategory === cat) return;
    this.selectedCategory = cat;
    this.reload();
  }

  resetFilters(): void {
    this.selectedCategory = 'ALL';
    this.searchQuery = '';
    this.verifiedOnly = false;
    this.reload();
  }

  categoryLabel(value: string): string {
    return CATEGORIES.find((c) => c.value === value)?.label ?? value;
  }

  goToPage(page: number): void {
    this.currentPage = page;
    this.loadCampaigns();
    this.smoothScroll.scrollTo(this.resultsRef.nativeElement, { offset: -100, duration: 1.1 });
  }

  trackById(_: number, c: Campaign): number {
    return c.id;
  }

  /** The bubbles lean a little toward the pointer, each by its own depth. */
  private leanBubbles(): void {
    if (!isBrowser || prefersReducedMotion() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const hero = this.heroRef.nativeElement;
    this.zone.runOutsideAngular(() => {
      let frame = 0;
      const move = (e: PointerEvent) => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          const r = hero.getBoundingClientRect();
          hero.style.setProperty('--mx', (((e.clientX - r.left) / r.width) * 2 - 1).toFixed(3));
          hero.style.setProperty('--my', (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(3));
        });
      };
      const leave = () => {
        hero.style.setProperty('--mx', '0');
        hero.style.setProperty('--my', '0');
      };
      hero.addEventListener('pointermove', move, { passive: true });
      hero.addEventListener('pointerleave', leave);
      this.subs.add(() => {
        cancelAnimationFrame(frame);
        hero.removeEventListener('pointermove', move);
        hero.removeEventListener('pointerleave', leave);
      });
    });
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
    this.request?.unsubscribe();
    this.ctx?.revert();
  }
}
