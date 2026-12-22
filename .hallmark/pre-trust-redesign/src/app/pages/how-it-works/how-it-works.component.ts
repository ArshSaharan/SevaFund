import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MOTION } from '../../animation';
import { RoadStop, RoadStoryComponent } from '../../components/road-story/road-story.component';
import { UnderHeaderDirective } from '../../components/navbar/under-header.directive';

@Component({
  selector: 'app-how-it-works',
  standalone: true,
  imports: [CommonModule, RouterLink, RoadStoryComponent, UnderHeaderDirective, ...MOTION],
  templateUrl: './how-it-works.component.html',
  styleUrl: './how-it-works.component.css',
})
export class HowItWorksComponent {
  readonly steps: RoadStop[] = [
    {
      title: 'Start a fundraiser',
      text: 'Add the patient, the hospital, the city and the amount needed in a short guided form.',
      icon: 'M12 8v8M8 12h8M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
      tags: ['Patient & beneficiary', 'Hospital & city', 'Goal amount'],
      link: { path: '/create', label: 'Open the form' },
    },
    {
      title: 'Tell the story, with help',
      text: 'Our AI story assistant turns medical details into a clear, honest story, and points out what is missing, like the doctor’s name or the UHID.',
      icon: 'M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4',
      tags: ['AI drafting', 'Missing-detail prompts'],
    },
    {
      title: 'Attach the proof',
      text: 'Upload the hospital estimate on letterhead, a discharge summary or a prescription. Every document strengthens the case.',
      icon: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h4',
      tags: ['Estimate letter', 'Discharge summary', 'Govt ID'],
    },
    {
      title: 'AI verification',
      text: 'The verifier scores cost plausibility, specificity, red-flag screening and documentation. 80 and above goes live; 50–79 goes to a human moderator; lower scores must add proof or are rejected.',
      icon: 'M12 3l7 3v6c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6zM9 12l2 2 4-4',
      tags: ['4 weighted checks', 'Human review'],
      link: { path: '/trust', label: 'See the scoring' },
    },
    {
      title: 'Donors give',
      text: 'Supporters pay by UPI, RuPay, card or netbanking through Razorpay. There is no platform fee, and eligible fundraisers issue 80G receipts instantly.',
      icon: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
      tags: ['UPI', '0% platform fee', 'Section 80G'],
    },
    {
      title: 'Settlement & updates',
      text: 'For verified medical cases, payouts go straight to the hospital’s registered account by NEFT/RTGS. Organisers post updates so donors can follow the outcome.',
      icon: 'M3 10l9-6 9 6M5 10v9h14v-9M9 19v-5h6v5',
      tags: ['Direct to hospital', 'Progress updates'],
    },
  ];

  readonly donorPoints = [
    'See the trust score and its breakdown on every fundraiser',
    'Pay with UPI, RuPay, card or netbanking',
    'Get an instant 80G receipt where eligible',
    'Give anonymously if you prefer',
  ];

  readonly organiserPoints = [
    'A guided setup with an AI story assistant',
    'Know what is missing before you publish',
    'Zero platform fee on what you raise',
    'Funds settled directly with the hospital',
  ];

  readonly faqs = [
    {
      q: 'Does SevaFund charge a fee?',
      a: 'No. SevaFund charges a 0% platform fee — your receipt shows the platform fee as ₹0.',
    },
    {
      q: 'What does the AI actually check?',
      a: 'Four things: whether the amount is plausible for the treatment against typical Indian hospital costs, how specific the request is (hospital, doctor, city, UHID), whether the story contains known scam patterns, and how many supporting documents are attached.',
    },
    {
      q: 'Who reviews borderline fundraisers?',
      a: 'Fundraisers scoring 50–79 are flagged for a human moderator, who can approve them, ask the organiser for more information, or reject them.',
    },
    {
      q: 'Will I get a tax receipt?',
      a: 'Fundraisers marked 80G-eligible issue a Section 80G receipt as soon as your payment is confirmed. Add your PAN at checkout to claim the deduction.',
    },
    {
      q: 'Can I donate anonymously?',
      a: 'Yes. Tick the anonymity option at checkout and your name will not appear on the public supporters list.',
    },
    {
      q: 'Where does the money go?',
      a: 'For verified medical fundraisers, funds are settled directly to the hospital’s registered account by NEFT/RTGS rather than to an individual.',
    },
  ];
}
