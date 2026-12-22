import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * "Your cause could be next" — fills the last slot of a short grid with an invitation to start a fundraiser,
 * instead of leaving a hole.  Give the host the grid's item class so it joins the grid's entrance animation.
 */
@Component({
  selector: 'app-invite-card',
  standalone: true,
  imports: [RouterLink],
  template: `
    <a routerLink="/create" class="invite-card">
      <span class="invite-plus" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>
      </span>
      <span class="invite-title">Your cause could be next</span>
      <span class="invite-text">Start a fundraiser with a hospital estimate or a supplier quote. It is checked, then shared.</span>
      <span class="invite-cta">Start a fundraiser</span>
    </a>
  `,
  styles: [`
    :host { display: block; min-height: 420px; }

    .invite-card {
      display: grid;
      align-content: center;
      justify-items: center;
      gap: 12px;
      height: 100%;
      padding: 32px;
      border: 1.5px dashed var(--slate-300);
      border-radius: var(--radius-xl);
      background: var(--paper-2);
      color: var(--ink);
      text-align: center;
      transition: background-color 0.2s ease, border-color 0.2s ease;
    }

    .invite-card:hover { background: var(--paper-3); border-color: var(--slate-400); }

    .invite-plus {
      display: grid;
      place-items: center;
      width: 60px;
      height: 60px;
      margin-bottom: 6px;
      border-radius: 50%;
      background: var(--accent);
      color: var(--on-accent);
      transition: transform 0.4s var(--ease-spring);
    }

    .invite-plus svg {
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
    }

    .invite-card:hover .invite-plus { transform: rotate(90deg); }

    .invite-title {
      font-size: 21px;
      font-weight: 750;
      letter-spacing: -0.02em;
    }

    .invite-text {
      max-width: 28ch;
      font-size: 15px;
      color: var(--ink-2);
    }

    .invite-cta {
      margin-top: 4px;
      font-weight: 700;
      color: var(--primary);
      text-decoration: underline;
      text-underline-offset: 4px;
      text-decoration-thickness: 1.5px;
    }

    @media (prefers-reduced-motion: reduce) {
      .invite-card, .invite-plus { transition: none; }
    }
  `],
})
export class InviteCardComponent {}
