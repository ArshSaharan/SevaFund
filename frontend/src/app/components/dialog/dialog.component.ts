import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, EventEmitter, HostListener, Input, OnDestroy, OnInit, Output,
  ViewChild, inject,
} from '@angular/core';
import { SmoothScrollService } from '../../services/smooth-scroll.service';
import { IconComponent } from '../icon/icon.component';

const FOCUSABLE = 'a[href], button, input, select, textarea, iframe, summary, [tabindex]';

/**
 * A card over the page. The page behind it is held still for as long as it exists, so show it with *ngIf and remove it
 * when it asks to close: by its Close button, by Escape, or by a click outside the card.
 *
 * Focus moves to the card, stays inside it, and goes back to where it was when the card closes. If that place is gone by
 * then (the "Sign in" button, once someone has signed in), focus goes to the page's main part.
 *
 *   <app-dialog *ngIf="open()" labelledBy="title" closeLabel="Close sign-in" (closed)="open.set(false)">
 *     <h2 id="title">Sign in</h2> …
 *   </app-dialog>
 */
@Component({
  selector: 'app-dialog',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- Clicking outside is a shortcut for the mouse; the keyboard has Escape and the Close button. -->
    <!-- eslint-disable @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -->
    <div class="overlay" data-lenis-prevent (click)="closed.emit()">
      <div class="card" #card role="dialog" aria-modal="true" tabindex="-1" [attr.aria-labelledby]="labelledBy" (click)="$event.stopPropagation()">
        <!-- eslint-enable @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -->
        <button class="close" type="button" (click)="closed.emit()" [attr.aria-label]="closeLabel">
          <app-icon name="close" [size]="16"></app-icon>
        </button>
        <ng-content></ng-content>
      </div>
    </div>
  `,
  styles: [`
    .overlay {
      position: fixed;
      inset: 0;
      z-index: 1000;
      display: grid;
      place-items: center;
      padding: 20px;
      overflow-y: auto;
      background: var(--scrim);
      animation: dim 0.3s ease;
    }

    @keyframes dim { from { opacity: 0; } }
    @keyframes lift { from { opacity: 0; transform: translateY(28px) scale(0.97); } }

    .card {
      position: relative;
      width: 100%;
      max-width: 440px;
      padding: 28px;
      border-radius: var(--radius-lg);
      background: var(--surface);
      box-shadow: var(--shadow-pop);
      animation: lift 0.55s var(--ease-out);
      outline: none; /* only a starting point for Tab; the controls inside show their own focus */
    }

    .close {
      position: absolute;
      top: 16px;
      right: 16px;
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border: 0;
      border-radius: var(--radius-md);
      background: none;
      color: var(--ink-2);
      cursor: pointer;
    }

    .close:hover { background: var(--paper-2); color: var(--ink); }
  `],
})
export class DialogComponent implements OnInit, AfterViewInit, OnDestroy {
  /** The id of the heading that names the dialog. */
  @Input({ required: true }) labelledBy = '';
  @Input() closeLabel = 'Close';
  @Output() readonly closed = new EventEmitter<void>();

  @ViewChild('card') private cardRef!: ElementRef<HTMLElement>;
  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private scroll = inject(SmoothScrollService);
  private openedFrom: Element | null = null;
  private background: Element[] = [];

  ngOnInit(): void {
    this.openedFrom = document.activeElement;
    this.scroll.lock();
  }

  ngAfterViewInit(): void {
    // Everything beside the dialog, at every level up to <body>, can't be focused, clicked or read out meanwhile.
    for (let el: Element = this.host; el.parentElement && el !== document.body; el = el.parentElement) {
      this.background.push(...Array.from(el.parentElement.children).filter((other) => other !== el && !other.hasAttribute('inert')));
    }
    this.background.forEach((el) => el.setAttribute('inert', ''));
    this.cardRef.nativeElement.focus({ preventScroll: true });
  }

  ngOnDestroy(): void {
    this.background.forEach((el) => el.removeAttribute('inert'));
    this.scroll.unlock();
    const back = this.openedFrom;
    if (back instanceof HTMLElement && back !== document.body) back.focus({ preventScroll: true });
    if (document.activeElement !== back || back === document.body) document.getElementById('main')?.focus({ preventScroll: true });
  }

  /** Tab goes round inside the card, also when the control that had focus has just disappeared. */
  @HostListener('document:keydown.tab', ['$event'])
  @HostListener('document:keydown.shift.tab', ['$event'])
  onTab(event: Event): void {
    const card = this.cardRef.nativeElement;
    const stops = Array.from(card.querySelectorAll<HTMLElement>(FOCUSABLE))
      .filter((el) => el.tabIndex >= 0 && !el.matches(':disabled') && el.offsetWidth > 0); // Google's button brings an empty frame
    const at = document.activeElement;
    const back = (event as KeyboardEvent).shiftKey;
    const edge = back ? stops[0] : stops[stops.length - 1];
    if (at !== edge && at !== card && card.contains(at)) return; // the browser knows the next one
    event.preventDefault();
    stops[back ? stops.length - 1 : 0]?.focus();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closed.emit();
  }
}
