import { Component } from '@angular/core';
import { NgIf } from '@angular/common';
import { PageHeadComponent } from '../../components/page-head/page-head.component';
import { RevealDirective } from '../../animation';
import { SITE } from '../../shared/site-info';

/**
 * A plain account of what the software does with personal data. It describes the code as it is, so
 * update it when a data flow changes. It is not a substitute for a policy reviewed by a lawyer.
 */
@Component({
  selector: 'app-privacy',
  standalone: true,
  imports: [NgIf, PageHeadComponent, RevealDirective],
  template: `
    <app-page-head heading="What we collect, and who sees it" [weave]="7">
      <p class="lede">A plain description of what this site does with your details.</p>
    </app-page-head>

    <section class="section">
      <div class="container prose-wrap">
        <div class="prose">
          <h2 appReveal>When you donate</h2>
          <p>
            We store the amount, the date, the payment reference and whatever you type in: name, email, mobile number,
            message, and PAN if you want an 80G receipt. Only the amount is required.
          </p>
          <p>
            The fundraiser’s page shows your name, amount, message and the date. If you hide your name, it shows
            “Anonymous Supporter”. Moderators can see all of the details, so that payments can be traced.
          </p>
          <p>You pay in Razorpay’s window. Your card number, UPI PIN and bank login go to Razorpay and never reach us.</p>

          <h2 appReveal>When you start a fundraiser</h2>
          <p>
            Once a moderator approves it, everything in your story, plus the beneficiary’s name, the hospital and the
            place, is public. Until then only you and our moderators can open it. Please leave out anything the patient
            would not want strangers to read.
          </p>
          <p>
            The documents you upload are not public. Donors see only what kind of document it is. Our software reads them
            to work out the check score, and moderators can see what was supplied.
          </p>
          <p>
            Your story and passages from your documents may be sent to Google’s Gemini service for the check. The notes
            you give the writing tool may be sent there too.
          </p>

          <h2 appReveal>When you make an account</h2>
          <p>
            We store your name, your email or mobile number, and a scrambled (hashed) form of your password. If you sign
            in by mobile, an SMS company delivers the code. If you use Google, it tells us your name, email and profile
            picture.
          </p>

          <h2 appReveal>On your device</h2>
          <p>
            Your browser keeps your sign-in, with your name and your email or mobile number, until you sign out. It also
            keeps your light or dark setting. We don’t use advertising or tracking
            cookies. The page’s lettering is loaded from Google Fonts, and the payment window from Razorpay.
          </p>
          <p>
            If you start a fundraiser while signed in, your browser also remembers a few answers until you send it: who it
            is for, the cause, the amount, the closing date and the two tick boxes. They are deleted when you sign out, or
            after 14 days. Nothing you write is kept there: not the title, the story, any name, the hospital, the place or
            your mobile number, and not your documents. If you close the page before sending, you will have to write those again.
          </p>

          <ng-container *ngIf="site.email">
            <h2 appReveal>Questions or corrections</h2>
            <p>Write to <a class="text-link" [href]="'mailto:' + site.email">{{ site.email }}</a>.</p>
          </ng-container>
        </div>
      </div>
    </section>
  `,
})
export class PrivacyComponent {
  readonly site = SITE;
}
