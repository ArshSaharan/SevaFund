import { Component } from '@angular/core';
import { NgFor, NgIf } from '@angular/common';
import { PageHeadComponent } from '../../components/page-head/page-head.component';
import { CountUpDirective, FillDirective, RevealDirective, SplitTextDirective } from '../../animation';
import { SITE } from '../../shared/site-info';

/**
 * Mirrors app/services/ai_verifier.py (four weighted checks and their thresholds) and
 * app/routers/campaigns.py, where every new fundraiser waits for an admin decision whatever its score.
 */
@Component({
  selector: 'app-trust',
  standalone: true,
  imports: [NgFor, NgIf, PageHeadComponent, CountUpDirective, FillDirective, RevealDirective, SplitTextDirective],
  templateUrl: './trust.component.html',
  styleUrl: './trust.component.css',
})
export class TrustComponent {
  readonly site = SITE;
  readonly percent = (n: number) => `${Math.round(n)}%`;

  readonly checks = [
    {
      question: 'Is the amount realistic?',
      looksAt: 'The goal against typical costs for that treatment in Indian hospitals.',
      weight: 30,
    },
    {
      question: 'Are there details someone could check?',
      looksAt: 'A named hospital, doctor and city, medical terms, a hospital ID, itemised costs.',
      weight: 25,
    },
    {
      question: 'Does it read like a known scam?',
      looksAt: 'Requests to pay a personal UPI ID, miracle cures, pressure to pay at once, a patient who isn’t named.',
      weight: 25,
    },
    {
      question: 'Is there paperwork?',
      looksAt: 'Hospital estimates, discharge summaries, identity documents, and whether they support the story.',
      weight: 20,
    },
  ];

  readonly bands = [
    { range: '80 to 100', from: 80, to: 100, tone: 'ok', text: 'The software recommends approval. A moderator still has to agree.' },
    { range: '50 to 79', from: 50, to: 80, tone: 'look', text: 'Marked for a closer look by a moderator.' },
    { range: '35 to 49', from: 35, to: 50, tone: 'more', text: 'The organiser is asked for hospital bills or other proof. Not listed.' },
    { range: 'Below 35', from: 0, to: 35, tone: 'no', text: 'The software recommends rejection. Not listed.' },
  ];
}
