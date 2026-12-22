import { Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, Subject, catchError, of, switchMap, tap, timer } from 'rxjs';
import { apiErrorMessage } from '../../errors/api-error';
import { AdminDonationItem, AdminDonationsSummary } from '../../models/campaign.model';
import { DonationService } from '../../services/donation.service';

/** Milliseconds without a key press before a search is sent. */
const TYPING_PAUSE = 250;

/** The donations a moderator is looking at. The page provides it, so the search survives a change of tab. */
@Injectable()
export class DonationsLedgerService {
  private donations = inject(DonationService);

  readonly items = signal<AdminDonationItem[]>([]);
  readonly summary = signal<AdminDonationsSummary | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  search = '';
  /** 0 means every fundraiser. */
  campaignId = 0;

  private readonly asked = new Subject<Observable<unknown>>();
  /** What the donations on screen are the answer to; empty while there is no answer. */
  private shown = '';

  constructor() {
    // Each new question drops the one before it: its waiting time, its request and its answer.
    this.asked.pipe(switchMap((when) => when.pipe(switchMap(() => this.fetch()))), takeUntilDestroyed()).subscribe();
  }

  /** Asks the server now. */
  load(): void {
    this.ask(of(0));
  }

  /** Called on every key press: asks once the typing pauses, or at once when the field is emptied. */
  searchChanged(): void {
    if (this.shown === this.question()) {
      // Typed something and took it back: the answer is already here.
      this.asked.next(EMPTY);
      this.loading.set(false);
    } else this.ask(this.search.trim() ? timer(TYPING_PAUSE) : of(0));
  }

  private ask(when: Observable<unknown>): void {
    this.loading.set(true);
    this.error.set('');
    this.asked.next(when);
  }

  private question(): string {
    return JSON.stringify([Number(this.campaignId), this.search.trim()]);
  }

  private fetch(): Observable<unknown> {
    const question = this.question();
    this.shown = '';
    return this.donations.getAdminDonations({
      campaign_id: this.campaignId > 0 ? this.campaignId : undefined,
      search: this.search.trim() || undefined,
    }).pipe(
      tap((res) => {
        this.items.set(res.items || []);
        this.summary.set(res.summary);
        this.shown = question;
        this.loading.set(false);
      }),
      catchError((err) => {
        this.items.set([]);
        this.error.set(apiErrorMessage(err, 'The donations could not be loaded.'));
        this.loading.set(false);
        return EMPTY;
      }),
    );
  }
}
