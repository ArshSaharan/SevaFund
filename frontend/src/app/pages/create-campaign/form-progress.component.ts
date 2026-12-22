import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { NgFor, NgIf } from '@angular/common';

/** The names of the parts, with the finished ones marked and a line that fills as they are done. */
@Component({
  selector: 'app-form-progress',
  standalone: true,
  imports: [NgFor, NgIf],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="progress" [style.--part]="(current + 1) / steps.length" aria-label="Parts of the form">
      <li *ngFor="let s of steps; let i = index" [class.done]="current > i" [class.now]="current === i" [attr.aria-current]="current === i ? 'step' : null">
        <span class="sr-only" *ngIf="current > i">Done: </span>{{ i + 1 }}. {{ s }}
      </li>
    </ol>
  `,
  styles: [`
    :host { display: block; }
    .progress { display: flex; flex-wrap: wrap; gap: 8px 28px; position: relative; margin-block: 24px 32px; padding-bottom: 16px; border-bottom: 1px solid var(--line); list-style: none; font-size: 1rem; color: var(--ink-3); }
    .progress li { transition: color 0.3s ease; }
    /* The line under the parts fills as they are finished */
    .progress::after { content: ''; position: absolute; inset: auto 0 -2px; height: 3px; background: var(--primary); transform: scaleX(var(--part)); transform-origin: 0 50%; transition: transform 0.8s var(--ease-out); }

    .progress .now { font-weight: 600; color: var(--ink); }
    .progress .done { color: var(--leaf); }
  `],
})
export class FormProgressComponent {
  @Input({ required: true }) steps: string[] = [];
  @Input({ required: true }) current = 0;
}
