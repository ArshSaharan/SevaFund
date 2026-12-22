import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, OnDestroy, OnInit, Output, inject } from '@angular/core';
import { SmoothScrollService } from '../../services/smooth-scroll.service';
import { IconComponent } from '../icon/icon.component';

/**
 * A card over the page. The page behind it is held still for as long as it exists, so show it with *ngIf and remove it
 * when it asks to close: by its Close button, by Escape, or by a click outside the card.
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
      <div class="card" role="dialog" aria-modal="true" [attr.aria-labelledby]="labelledBy" (click)="$event.stopPropagation()">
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
export class DialogComponent implements OnInit, OnDestroy {
  /** The id of the heading that names the dialog. */
  @Input({ required: true }) labelledBy = '';
  @Input() closeLabel = 'Close';
  @Output() readonly closed = new EventEmitter<void>();

  private scroll = inject(SmoothScrollService);

  ngOnInit(): void {
    this.scroll.lock();
  }

  ngOnDestroy(): void {
    this.scroll.unlock();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closed.emit();
  }
}
