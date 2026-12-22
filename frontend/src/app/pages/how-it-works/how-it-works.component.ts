import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PageHeadComponent } from '../../components/page-head/page-head.component';
import { CountUpDirective, RevealDirective, SplitTextDirective, StepTrackDirective } from '../../animation';
import { gatewayFee, rupees } from '../../shared/campaign-format';

@Component({
  selector: 'app-how-it-works',
  imports: [PageHeadComponent, CountUpDirective, RevealDirective, SplitTextDirective, StepTrackDirective],
  templateUrl: './how-it-works.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './how-it-works.component.css',
})
export class HowItWorksComponent {
  readonly rupees = rupees;
  readonly gatewayFee = gatewayFee;
  readonly examples = [500, 1000, 5000, 25000];

  readonly faqs = [
    {
      q: 'Does the money go straight to the hospital?',
      a: 'It can. The organiser can ask for payouts to go to the hospital’s bank account, and the fundraiser’s page says so when they have. Otherwise the payout goes to the bank account the organiser gives us.',
    },
    {
      q: 'What if someone else is raising money for the patient?',
      a: 'That is fine, as long as they name the patient and say how they are related. The checks mark a fundraiser down when the patient is not named.',
    },
    {
      q: 'Can I donate without showing my name?',
      a: 'Yes. Tick “Hide my name on this page” and the public list shows “Anonymous Supporter”. Moderators can still see who paid, so that payments can be traced.',
    },
    {
      q: 'Will I get an 80G receipt?',
      a: 'Only if the money goes to an institution registered under Section 80G and the organiser has marked the fundraiser as eligible. Enter your PAN when you donate. Donations to an individual patient do not qualify.',
    },
    {
      q: 'I was charged but the page showed an error. What now?',
      a: 'Do not pay again. The error message includes a Razorpay payment ID. Keep it, because it is what lets us trace the payment.',
    },
  ];
}
