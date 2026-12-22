import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, NgZone, OnDestroy, ViewChild, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SplitTextDirective, StepTrackDirective, gsap, reducedMotion } from '../../animation';

/**
 * How a bad fundraiser is caught. An example sits beside the three steps; as each step is reached the
 * example is filled in, marked up and turned away. The marks are the signs the software looks for
 * (app/services/ai_verifier.py). It is labelled as an example because it is one.
 */
@Component({
  selector: 'app-check-story',
  standalone: true,
  imports: [RouterLink, SplitTextDirective, StepTrackDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="section tinted" aria-labelledby="before-title">
      <div class="container">
        <h2 class="title" id="before-title" appSplit>Before a fundraiser is listed</h2>

        <div class="grid" #grid>
          <ol appStepTrack>
            <li>
              <h3>The organiser sends the details</h3>
              <p>Who it is for, the hospital, the amount and what it covers, with documents such as the hospital’s estimate.</p>
            </li>
            <li>
              <h3>Software scores it</h3>
              <p>It compares the amount with typical hospital costs, looks for known scam wording and reads the documents.</p>
            </li>
            <li>
              <h3>A moderator decides</h3>
              <p>They approve it, reject it or ask for more. Every decision is logged. The score cannot approve anything by itself.</p>
              <a routerLink="/trust" class="text-link more">How we check, and what we can’t check</a>
            </li>
          </ol>

          <figure class="example">
            <div class="sheet">
              <p class="kind">Fundraiser, as sent</p>
              <p class="head line">Cancer cure, please send money</p>
              <dl>
                <div class="line"><dt>For</dt><dd><mark>Not named</mark></dd></div>
                <div class="line"><dt>Hospital</dt><dd><mark>None given</mark></dd></div>
                <div class="line"><dt>Amount</dt><dd>₹90,00,000</dd></div>
                <div class="line"><dt>Documents</dt><dd><mark>None</mark></dd></div>
              </dl>
              <p class="line body">
                This remedy <mark>cures every cancer in three days</mark>. <mark>Pay today</mark>, don’t wait.
                <mark>Send it to my own UPI ID</mark>, not through the site.
              </p>
              <p class="verdict"><span>Not listed</span></p>
            </div>
            <figcaption>We wrote this example to show the signs we look for. It is not a real fundraiser.</figcaption>
          </figure>
        </div>
      </div>
    </section>
  `,
  styles: [`
    :host { display: block; --track-ground: var(--paper-2); }
    .grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 0.9fr); gap: 48px clamp(40px, 7vw, 120px); align-items: start; margin-top: clamp(40px, 5vw, 72px); }
    .more { display: inline-block; margin-top: 16px; }

    .example { position: sticky; top: 112px; }

    .sheet {
      position: relative;
      padding: clamp(22px, 2.6vw, 36px);
      border: 1px solid var(--line);
      border-radius: var(--radius-md);
      background: var(--surface);
      box-shadow: var(--shadow-pop);
    }

    .kind { font-size: 1rem; color: var(--ink-3); }
    .head { margin-top: 4px; font-family: var(--font-display); font-size: 1.625rem; font-weight: 600; letter-spacing: -0.015em; line-height: 1.15; }
    dl { margin-block: 18px; }
    dl div { display: grid; grid-template-columns: 7em minmax(0, 1fr); padding-block: 9px; border-top: 1px solid var(--line-2); }
    dt { color: var(--ink-3); }
    .body { color: var(--ink-2); line-height: 1.75; }

    /* A marker pen: the colour is a background, so it can be drawn from left to right */
    mark {
      padding: 0.1em 0.2em;
      margin-inline: -0.2em;
      color: inherit;
      background: linear-gradient(var(--mark-ink), var(--mark-ink)) 0 0 / var(--drawn, 100%) 100% no-repeat;
      -webkit-box-decoration-break: clone;
      box-decoration-break: clone;
      --mark-ink: oklch(88% 0.12 40 / 0.85);
    }
    :host-context([data-theme='dark']) mark { --mark-ink: oklch(45% 0.12 35); }

    .verdict { margin-top: 24px; padding-top: 18px; border-top: 2px solid var(--ink); }
    .verdict span { display: inline-block; font-family: var(--font-display); font-size: 1.5rem; font-weight: 600; letter-spacing: -0.015em; color: var(--danger); }

    figcaption { margin-top: 14px; font-size: 0.9375rem; line-height: 1.4; color: var(--ink-3); }

    @media (min-width: 901px) and (min-height: 700px) {
      .grid li { padding-bottom: 26vh; }
      .grid li:last-child { padding-bottom: 12vh; }
    }

    @media (max-width: 900px) {
      .grid { grid-template-columns: minmax(0, 1fr); }
      .example { position: static; }
    }
  `],
})
export class CheckStoryComponent implements AfterViewInit, OnDestroy {
  @ViewChild('grid', { static: true }) private gridRef!: ElementRef<HTMLElement>;
  private zone = inject(NgZone);
  private ctx?: gsap.Context;

  ngAfterViewInit(): void {
    if (reducedMotion()) return;
    const grid = this.gridRef.nativeElement;
    this.zone.runOutsideAngular(() => {
      this.ctx = gsap.context((self) => {
        const q = self.selector!;
        // Beside the steps the sheet follows the list; on a phone it sits below, so it follows itself.
        const beside = window.innerWidth > 900;
        gsap
          .timeline({
            defaults: { ease: 'none' },
            scrollTrigger: beside
              ? { trigger: grid.querySelector('ol'), start: 'top 72%', end: 'bottom 62%', scrub: 0.5 }
              : { trigger: grid.querySelector('.example'), start: 'top 80%', end: 'bottom 70%', scrub: 0.5 },
          })
          .from(q('.line'), { opacity: 0, y: 14, duration: 0.5, stagger: 0.12, ease: 'power2.out' }, 0)
          .fromTo(q('mark'), { '--drawn': '0%' }, { '--drawn': '100%', duration: 0.35, stagger: 0.16 }, 1.35)
          .from(q('.verdict'), { opacity: 0, y: 18, duration: 0.3, ease: 'power2.out' }, 2.7)
          .to({}, { duration: 0.2 });
      }, grid);
    });
  }

  ngOnDestroy(): void {
    this.ctx?.revert();
  }
}
