import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, NgZone, OnDestroy, ViewChild, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LogoComponent } from '../logo/logo.component';
import { gsap, reducedMotion } from '../../animation';
import { HAS_CONTACT, SITE } from '../../shared/site-info';

@Component({
  selector: 'app-footer',
  imports: [RouterLink, LogoComponent],
  template: `
    <footer class="foot night">
      <div class="container">
        <div class="cols">
          <div class="brand">
            <a routerLink="/" aria-label="SevaFund home"><app-logo tone="light"></app-logo></a>
            <p>Only donate through the payment window on this site. We never ask you to pay a personal UPI ID or phone number.</p>
          </div>

          <nav aria-label="Donate">
            <h2>Donate</h2>
            <ul>
              <li><a routerLink="/campaigns">All fundraisers</a></li>
              <li><a routerLink="/campaigns" [queryParams]="{ category: 'MEDICAL' }">Medical</a></li>
              <li><a routerLink="/campaigns" [queryParams]="{ category: 'EMERGENCY' }">Emergency</a></li>
              <li><a routerLink="/campaigns" [queryParams]="{ category: 'EDUCATION' }">Education</a></li>
            </ul>
          </nav>

          <nav aria-label="Raise money">
            <h2>Raise money</h2>
            <ul>
              <li><a routerLink="/create">Start a fundraiser</a></li>
              <li><a routerLink="/how-it-works">How it works</a></li>
              <li><a routerLink="/how-it-works" fragment="fees">Fees</a></li>
            </ul>
          </nav>

          <nav aria-label="About SevaFund">
            <h2>SevaFund</h2>
            <ul>
              <li><a routerLink="/about">About</a></li>
              <li><a routerLink="/trust">How we check</a></li>
              <li><a routerLink="/privacy">Privacy</a></li>
              <li><a routerLink="/admin">Moderator sign-in</a></li>
            </ul>
          </nav>

          @if (hasContact) {
            <address>
              <h2>Contact</h2>
              @if (site.email) {
                <p><a [href]="'mailto:' + site.email">{{ site.email }}</a></p>
              }
              @if (site.phone) {
                <p><a [href]="'tel:' + site.phone">{{ site.phone }}</a></p>
              }
              @if (site.address) {
                <p>{{ site.address }}</p>
              }
              @if (site.grievanceOfficer) {
                <p>Grievance officer: {{ site.grievanceOfficer }}</p>
              }
            </address>
          }
        </div>

        <p class="base">
          © {{ year }} {{ site.legalName || 'SevaFund' }}@if (site.registration) { · {{ site.registration }}}
        </p>
      </div>
      <!-- The name, set as large as the page: its letters rise as the page runs out -->
      <p class="wordmark" #wordmark aria-hidden="true">@for (l of letters; track $index) {<span>{{ l }}</span>}</p>
    </footer>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .foot { overflow: clip; font-size: 1rem; }

    .cols {
      display: grid;
      grid-template-columns: minmax(0, 1.8fr) repeat(auto-fit, minmax(150px, 1fr));
      gap: 32px 48px;
      padding-block: clamp(48px, 6vw, 88px) 48px;
      border-top: 1px solid var(--line);
    }

    .brand { display: grid; align-content: start; justify-items: start; gap: 14px; }
    .brand p { max-width: 24em; color: var(--ink-2); }

    h2 { margin-bottom: 10px; font-size: 1.0625rem; letter-spacing: 0; }
    ul { display: grid; gap: 4px; list-style: none; }
    nav a, address a { display: inline-block; padding-block: 3px; color: var(--ink-2); }
    nav a:hover, address a:hover { color: var(--primary); text-decoration: underline; text-underline-offset: 3px; }
    address { font-style: normal; color: var(--ink-2); }

    .base { padding-block: 18px 28px; border-top: 1px solid var(--line); color: var(--ink-3); }

    .wordmark {
      display: flex;
      justify-content: center;
      height: 0.74em;
      overflow: clip;
      font-family: var(--font-brand);
      font-size: 21.8vw;
      font-weight: 700;
      letter-spacing: -0.045em;
      line-height: 0.98;
      color: var(--paper-2);
      user-select: none;
    }

    .wordmark span { display: block; }

    @media (max-width: 860px) {
      .cols { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .brand { grid-column: 1 / -1; }
    }
  `],
})
export class FooterComponent implements AfterViewInit, OnDestroy {
  @ViewChild('wordmark', { static: true }) private wordmarkRef!: ElementRef<HTMLElement>;
  private zone = inject(NgZone);
  private rise?: gsap.core.Tween;
  readonly letters = 'SevaFund'.split('');

  readonly site = SITE;
  readonly hasContact = HAS_CONTACT;
  readonly year = new Date().getFullYear();

  ngAfterViewInit(): void {
    if (reducedMotion()) return;
    const el = this.wordmarkRef.nativeElement;
    this.zone.runOutsideAngular(() => {
      this.rise = gsap.from(el.children, {
        yPercent: 85,
        stagger: 0.06,
        ease: 'power2.out',
        scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom bottom', scrub: 0.6 },
      });
    });
  }

  ngOnDestroy(): void {
    this.rise?.scrollTrigger?.kill();
    this.rise?.kill();
  }
}
