import { Component, computed, inject } from '@angular/core';
import { NgIf } from '@angular/common';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { LogoComponent } from '../logo/logo.component';

@Component({
  selector: 'app-footer',
  standalone: true,
  imports: [NgIf, RouterLink, LogoComponent],
  template: `
    <footer class="footer">
      <!-- Closing invitation, overlapping the footer (hidden where the visitor is already acting) -->
      <section class="cta" *ngIf="cta() as c" aria-labelledby="cta-title">
        <div class="container">
          <div class="cta-card">
            <div class="cta-copy">
              <h2 id="cta-title">{{ c.title }}</h2>
              <p>{{ c.text }}</p>
              <div class="cta-actions">
                <a [routerLink]="c.primary.link" class="btn btn-primary btn-lg">{{ c.primary.label }}</a>
                <a [routerLink]="c.secondary.link" class="btn btn-outline btn-lg">{{ c.secondary.label }}</a>
              </div>
            </div>
            <div class="cta-photo">
              <img [src]="c.image" [alt]="c.alt" loading="lazy" width="1200" height="800" />
            </div>
          </div>
        </div>
      </section>

      <div class="foot" [class.has-cta]="!!cta()">
        <div class="container">
          <div class="foot-top">
            <div class="foot-brand">
              <a routerLink="/" class="foot-logo" aria-label="SevaFund home"><app-logo tone="light"></app-logo></a>
              <p>
                SevaFund helps a family facing a hospital bill ask for help plainly, so everyone who gives can see exactly where their money went.
              </p>
              <ul class="pay" aria-label="Ways to pay">
                <li>UPI</li><li>RuPay</li><li>Cards</li><li>Netbanking</li>
              </ul>
            </div>

            <nav class="foot-col" aria-label="Donate">
              <h3>Donate</h3>
              <ul>
                <li><a routerLink="/campaigns">All fundraisers</a></li>
                <li><a routerLink="/campaigns" [queryParams]="{ category: 'MEDICAL' }">Medical treatment</a></li>
                <li><a routerLink="/campaigns" [queryParams]="{ category: 'EMERGENCY' }">Accident &amp; ICU</a></li>
                <li><a routerLink="/campaigns" [queryParams]="{ category: 'EDUCATION' }">Education</a></li>
                <li><a routerLink="/campaigns" [queryParams]="{ category: 'COMMUNITY' }">Community</a></li>
                <li><a routerLink="/campaigns" [queryParams]="{ category: 'ANIMALS' }">Animal rescue</a></li>
              </ul>
            </nav>

            <nav class="foot-col" aria-label="Fundraise">
              <h3>Fundraise</h3>
              <ul>
                <li><a routerLink="/create">Start a fundraiser</a></li>
                <li><a routerLink="/how-it-works">How it works</a></li>
                <li><a routerLink="/trust">Verification &amp; trust score</a></li>
              </ul>
            </nav>

            <nav class="foot-col" aria-label="Company">
              <h3>Company</h3>
              <ul>
                <li><a routerLink="/about">About SevaFund</a></li>
                <li><a routerLink="/trust">Trust &amp; safety</a></li>
                <li><a routerLink="/admin">Moderator portal</a></li>
              </ul>
            </nav>
          </div>

          <div class="foot-bottom">
            <p>© 2026 SevaFund India Technologies Private Limited</p>
            <ul class="legal">
              <li>Terms of use</li>
              <li>Privacy policy</li>
              <li>AML &amp; KYC</li>
              <li>80G compliance</li>
            </ul>
            <p class="credit">Photographs from <a href="https://unsplash.com" target="_blank" rel="noopener">Unsplash</a></p>
          </div>
        </div>
      </div>
    </footer>
  `,
  styles: [`
    :host { display: block; }

    /* ── Closing invitation ─────────────────────────────────── */
    .cta {
      position: relative;
      padding-top: clamp(64px, 8vw, 112px);
      background: linear-gradient(var(--paper) 58%, var(--night) 58%);
    }

    .cta-card {
      display: grid;
      grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
      overflow: clip;
      border: 1px solid var(--line);
      border-radius: 28px;
      background:
        radial-gradient(ellipse 70% 90% at 0% 0%, color-mix(in oklab, var(--accent) 22%, transparent), transparent 70%),
        var(--paper-2);
      box-shadow: 0 40px 80px -48px color-mix(in oklab, var(--shadow-tint) 60%, transparent);
    }

    .cta-copy {
      display: grid;
      align-content: center;
      gap: 18px;
      padding: clamp(32px, 5vw, 64px);
    }

    .cta-copy h2 {
      font-size: clamp(1.875rem, 3.2vw, 2.75rem);
      line-height: 1.1;
    }

    .cta-copy p {
      max-width: 34em;
      font-size: 17px;
      color: var(--ink-2);
    }

    .cta-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-top: 8px;
    }

    .cta-photo { min-height: 320px; }

    .cta-photo img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: 50% 35%;
    }

    /* ── Footer ─────────────────────────────────────────────── */
    .foot {
      padding-top: clamp(64px, 7vw, 96px);
      background: var(--night);
      color: var(--on-night-2);
    }

    .foot.has-cta { padding-top: clamp(56px, 6vw, 80px); }

    .foot-top {
      display: grid;
      grid-template-columns: minmax(0, 1.6fr) repeat(3, minmax(0, 1fr));
      gap: clamp(32px, 5vw, 72px);
      padding-bottom: clamp(48px, 6vw, 72px);
    }

    .foot-logo { display: inline-flex; border-radius: var(--radius-sm); }
    .foot-logo:focus-visible { outline-color: var(--accent); }

    .foot-brand { display: grid; align-content: start; gap: 20px; }

    .foot-brand p {
      max-width: 30em;
      font-size: 15px;
      line-height: 1.6;
    }

    .pay {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      list-style: none;
    }

    .pay li {
      padding: 5px 12px;
      border: 1px solid var(--night-line);
      border-radius: var(--radius-full);
      font-size: 13px;
      font-weight: 600;
      color: var(--on-night);
    }

    .foot-col h3 {
      margin-bottom: 16px;
      font-size: 15px;
      font-weight: 700;
      letter-spacing: 0;
      color: var(--on-night);
    }

    .foot-col ul {
      display: grid;
      gap: 10px;
      list-style: none;
    }

    .foot-col a {
      font-size: 15px;
      color: var(--on-night-2);
      transition: color 0.2s ease;
    }

    .foot-col a:hover { color: var(--on-night); }
    .foot-col a:focus-visible { outline-color: var(--accent); }

    .foot-bottom {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px 28px;
      padding-block: 24px 32px;
      border-top: 1px solid var(--night-line);
      font-size: 13.5px;
    }

    .legal {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 22px;
      list-style: none;
    }

    .credit a {
      color: var(--on-night);
      text-decoration: underline;
      text-underline-offset: 3px;
      text-decoration-color: oklch(100% 0 0 / 0.3);
    }

    @media (max-width: 960px) {
      .foot-top { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .foot-brand { grid-column: 1 / -1; }
    }

    @media (max-width: 760px) {
      .cta-card { grid-template-columns: minmax(0, 1fr); }
      .cta-photo { min-height: 220px; order: -1; }
      .cta-photo img { aspect-ratio: 16 / 9; }
    }

    @media (max-width: 560px) {
      .foot-top { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .foot-bottom { flex-direction: column; align-items: flex-start; }
    }
  `],
})
export class FooterComponent {
  private router = inject(Router);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects.split('?')[0]),
    ),
    { initialValue: '/' },
  );

  /**
   * Each page closes with its own invitation; none where the visitor is
   * already acting (starting a fundraiser, moderating).
   */
  readonly cta = computed<Cta | null>(() => {
    const url = this.url();
    if (/^\/(create|admin)\b/.test(url)) return null;
    if (/^\/campaigns\/[^/]+/.test(url)) return CTAS['fundraiser'];
    if (url.startsWith('/campaigns')) return CTAS['explore'];
    if (url.startsWith('/how-it-works')) return CTAS['how'];
    if (url.startsWith('/trust')) return CTAS['trust'];
    if (url.startsWith('/about')) return CTAS['about'];
    return CTAS['home'];
  });
}

interface Cta {
  title: string;
  text: string;
  primary: { label: string; link: string };
  secondary: { label: string; link: string };
  image: string;
  alt: string;
}

const CTAS: Record<string, Cta> = {
  home: {
    title: 'Need help with a hospital bill?',
    text: 'Start a verified fundraiser in minutes. We check the estimate, you share it, and the money is paid straight to the hospital. No platform fee.',
    primary: { label: 'Start a fundraiser', link: '/create' },
    secondary: { label: 'See how it works', link: '/how-it-works' },
    image: '/assets/photos/family-portrait.jpg',
    alt: 'A family of five standing together outdoors',
  },
  explore: {
    title: 'Can’t find the cause you were looking for?',
    text: 'Start one for someone who needs it. It is checked before it goes live, and you can share it the same day.',
    primary: { label: 'Start a fundraiser', link: '/create' },
    secondary: { label: 'How verification works', link: '/trust' },
    image: '/assets/photos/students-classroom.jpg',
    alt: 'Two schoolgirls studying at a desk',
  },
  fundraiser: {
    title: 'Know a family who needs this kind of help?',
    text: 'Point them to SevaFund. Their fundraiser gets the same checks, and the money goes to the hospital that treats them.',
    primary: { label: 'Start a fundraiser', link: '/create' },
    secondary: { label: 'Explore more fundraisers', link: '/campaigns' },
    image: '/assets/photos/mother-child-wall.jpg',
    alt: 'A mother holding her child in front of a painted wall',
  },
  how: {
    title: 'Ready for the first stop?',
    text: 'All you need to begin is the hospital estimate. Our story assistant helps with the rest, and the checks happen before anyone is asked to give.',
    primary: { label: 'Start a fundraiser', link: '/create' },
    secondary: { label: 'Read about the trust score', link: '/trust' },
    image: '/assets/photos/hospital-room.jpg',
    alt: 'A clean hospital room with two beds',
  },
  trust: {
    title: 'Give with proof, not hope.',
    text: 'Every fundraiser shows its trust score, its hospital and its documents before you give a single rupee.',
    primary: { label: 'Explore fundraisers', link: '/campaigns' },
    secondary: { label: 'Start a fundraiser', link: '/create' },
    image: '/assets/photos/doctor-portrait.jpg',
    alt: 'A doctor in a white coat with a stethoscope',
  },
  about: {
    title: 'Seva is something we do together.',
    text: 'Give to a verified cause, or start one for someone who needs it. Either way, every rupee is accounted for.',
    primary: { label: 'Explore fundraisers', link: '/campaigns' },
    secondary: { label: 'Start a fundraiser', link: '/create' },
    image: '/assets/photos/relief-distribution.jpg',
    alt: 'Women in colourful saris carrying bags of relief supplies',
  },
};
