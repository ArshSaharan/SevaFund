import { ChangeDetectionStrategy, Component, ElementRef, HostListener, ViewChild, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { EMPTY, catchError } from 'rxjs';
import { KeepFocusDirective } from '../../components/dialog/keep-focus.directive';
import { PageHeadComponent } from '../../components/page-head/page-head.component';
import { AuthService } from '../../services/auth.service';
import { SmoothScrollService } from '../../services/smooth-scroll.service';
import { BasicInformationStepComponent } from './basic-information-step.component';
import { CreateFormService } from './create-form.service';
import { FormProgressComponent } from './form-progress.component';
import { ReviewStepComponent } from './review-step.component';
import { StoryStepComponent } from './story-step.component';
import { SupportingDocumentsStepComponent } from './supporting-documents-step.component';

/** "Start a fundraiser": moves between the four parts. The answers live in CreateFormService. */
@Component({
  selector: 'app-create-campaign',
  imports: [
    BasicInformationStepComponent,
    DatePipe,
    FormProgressComponent,
    FormsModule,
    KeepFocusDirective,
    PageHeadComponent,
    ReviewStepComponent,
    StoryStepComponent,
    SupportingDocumentsStepComponent
],
  providers: [CreateFormService],
  template: `
    <app-page-head heading="Start a fundraiser" [weave]="8" [narrow]="true">
      <p class="lede">
        Four short parts. A moderator reads what you send before anything is listed, so clear details and a written
        estimate help the most.
      </p>
    </app-page-head>

    <div class="container narrow body">
      @if (!auth.isAuthenticated()) {
        <p class="notice warn">
          <strong>Sign in first.</strong> You need an account to upload documents and send the form. Use “Sign in” at the top of the page.
        </p>
      }

      @if (state.restored(); as saved) {
        <div class="notice" role="status">
          <strong>Some of your answers from {{ saved.savedAt | date: 'd MMMM' }} are back:</strong> {{ saved.answers }}.
          Nothing you write, such as the title, the names or the story, is kept on this device, and neither are your documents, so please add those again.
          <button type="button" class="text-link" (click)="state.startAgain()">Start again</button>
        </div>
      }

      <app-form-progress #progress [steps]="steps" [current]="currentStep"></app-form-progress>

      <form (ngSubmit)="submit()" [class.back]="goingBack" (input)="state.changed()" (change)="state.changed()">
        @if (currentStep === 0) {
          <app-basic-information-step></app-basic-information-step>
        }
        @if (currentStep === 1) {
          <app-story-step></app-story-step>
        }
        @if (currentStep === 2) {
          <app-supporting-documents-step></app-supporting-documents-step>
        }
        @if (currentStep === 3) {
          <app-review-step></app-review-step>
        }

        <div class="nav">
          @if (currentStep > 0) {
            <button type="button" class="btn btn-outline" (click)="prevStep()">Back</button>
          }
          @if (currentStep < 3) {
            <button type="button" class="btn btn-primary" (click)="nextStep()">Continue</button>
          }
          @if (currentStep === 3) {
            <button type="submit" class="btn btn-primary" appKeepFocus [disabled]="state.submitting() || state.hasBlanks()">{{ state.submitting() ? 'Sending…' : 'Send to a moderator' }}</button>
          }
        </div>

        @if (state.submitError()) {
          <p class="notice error" role="alert">{{ state.submitError() }}</p>
        }
      </form>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .narrow { max-width: 800px; }
    .body { padding-block: 28px var(--section-y); }


    form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; }
    .notice { animation: settle 0.5s var(--ease-out); }
    @keyframes settle { from { opacity: 0; transform: translateY(16px); } }
    .nav { display: flex; gap: 12px; padding-top: 24px; border-top: 1px solid var(--line); }
  `],
})
export class CreateCampaignComponent {
  @ViewChild('progress', { read: ElementRef }) private progressRef!: ElementRef<HTMLElement>;
  readonly state = inject(CreateFormService);
  readonly auth = inject(AuthService);
  private scroll = inject(SmoothScrollService);
  private router = inject(Router);
  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly steps = ['Who and how much', 'What happened', 'Documents', 'Check and send'];
  currentStep = 0;
  /** Which way the last move went, so a part slides in from the matching side. */
  goingBack = false;

  nextStep(): void {
    if (this.currentStep === 2 && !this.state.uploadsFinished('continuing')) return;
    this.goTo(this.currentStep + 1);
    this.focusPart();
    if (this.currentStep === 3) this.state.runCheck();
  }

  prevStep(): void {
    this.goTo(this.currentStep - 1);
    this.focusPart();
  }

  /** The keyboard and screen readers go to the new part too: its heading, once it is there. */
  private focusPart(): void {
    setTimeout(() => {
      const heading = this.host.querySelector<HTMLElement>('form h2');
      if (!heading) return;
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    });
  }

  constructor() {
    // Started again, or signed out: an empty form begins at its first part.
    this.state.emptied.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.currentStep > 0) this.goTo(0);
    });
  }

  submit(): void {
    if (!this.state.uploadsFinished('submitting')) return;
    // A failure is already on the form.
    this.state.send().pipe(catchError(() => EMPTY)).subscribe((c) => this.router.navigate(['/campaigns', c.id]));
  }

  /** Closing or reloading the tab doesn't destroy the page, so save what was typed last. */
  @HostListener('window:pagehide')
  onLeave(): void {
    this.state.saveNow();
  }

  /** Each part starts at its heading, not wherever the last one was scrolled to. */
  private goTo(step: number): void {
    this.goingBack = step < this.currentStep;
    this.currentStep = step;
    this.scroll.scrollTo(this.progressRef.nativeElement);
  }
}
