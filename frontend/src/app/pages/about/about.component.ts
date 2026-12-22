import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageHeadComponent } from '../../components/page-head/page-head.component';
import { RevealDirective, ScrubTextDirective } from '../../animation';
import { HAS_CONTACT, SITE } from '../../shared/site-info';

@Component({
  selector: 'app-about',
  imports: [PageHeadComponent, RevealDirective, ScrubTextDirective, RouterLink],
  template: `
    <app-page-head heading="About SevaFund" [weave]="5">
      <p class="lede">A fundraising site for hospital bills and community causes in India.</p>
    </app-page-head>

    <section class="section">
      <div class="container grid">
        <div class="prose">
          <p class="opening" appScrubText>
            When a family can’t pay a hospital bill, friends and strangers are often willing to help. What stops them is
            doubt. Is the patient real? Is that what the treatment costs? Where will the money go?
          </p>
          <p appReveal>
            SevaFund asks organisers to answer those questions before they ask for money, and shows donors the answers.
            Each fundraiser’s page says who it is for, which hospital, what the money covers, which documents were
            supplied and how it scored on our checks.
          </p>
          <p appReveal>
            We also try to be plain about the limits. Approval is
            <a routerLink="/trust" class="text-link">a check, not a guarantee</a>, and payments
            <a routerLink="/how-it-works" fragment="fees" class="text-link">do cost something</a>, even though we take no
            fee ourselves.
          </p>

          <h2 appReveal>The name</h2>
          <p><em>Seva</em> means service to others without expecting anything back.</p>

          <h2 appReveal>The pictures on this site</h2>
          <p>
            Photos on a fundraiser come from its organiser. When there isn’t one, we leave the space empty and don’t fill
            it with a model or a stranger. We don’t use AI-generated pictures. The one library photo we use is captioned
            and credited.
          </p>
        </div>

        @if (hasDetails) {
          <aside class="record" aria-labelledby="who-title">
            <h2 id="who-title" class="record-title">Who runs it</h2>
            <dl>
              @if (site.legalName) {
                <div class="record-row"><dt>Name</dt><dd>{{ site.legalName }}</dd></div>
              }
              @if (site.registration) {
                <div class="record-row"><dt>Registration</dt><dd>{{ site.registration }}</dd></div>
              }
              @if (site.address) {
                <div class="record-row"><dt>Address</dt><dd>{{ site.address }}</dd></div>
              }
              @if (site.email) {
                <div class="record-row"><dt>Email</dt><dd><a class="text-link" [href]="'mailto:' + site.email">{{ site.email }}</a></dd></div>
              }
              @if (site.phone) {
                <div class="record-row"><dt>Phone</dt><dd><a class="text-link" [href]="'tel:' + site.phone">{{ site.phone }}</a></dd></div>
              }
              @if (site.grievanceOfficer) {
                <div class="record-row"><dt>Grievances</dt><dd>{{ site.grievanceOfficer }}</dd></div>
              }
            </dl>
          </aside>
        }
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .opening { max-width: 21em; margin-bottom: 1.2em; font-family: var(--font-display); font-size: clamp(1.625rem, 1.2rem + 1.7vw, 2.5rem); font-weight: 500; letter-spacing: -0.02em; line-height: 1.18; }
    .grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 400px); gap: 40px clamp(32px, 5vw, 72px); align-items: start; }
    @media (max-width: 900px) { .grid { grid-template-columns: minmax(0, 1fr); } }
  `],
})
export class AboutComponent {
  readonly site = SITE;
  readonly hasDetails = !!SITE.legalName || HAS_CONTACT;
}
