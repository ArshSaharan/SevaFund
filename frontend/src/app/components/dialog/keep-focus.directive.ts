import { AfterViewInit, Directive, ElementRef, HostListener, OnDestroy, inject } from '@angular/core';

/**
 * For a button that is disabled while it works. Browsers take the focus away from a disabled button and don't give it
 * back; this does, unless the person has moved on to something else meanwhile.
 *
 *   <button appKeepFocus [disabled]="saving()" (click)="save()">Save</button>
 */
@Directive({ selector: 'button[appKeepFocus]', standalone: true })
export class KeepFocusDirective implements AfterViewInit, OnDestroy {
  private button = inject<ElementRef<HTMLButtonElement>>(ElementRef).nativeElement;
  private pressed = false;
  private observer = new MutationObserver(() => {
    if (this.button.disabled || !this.pressed) return;
    this.pressed = false;
    if (document.activeElement === document.body) this.button.focus({ preventScroll: true });
  });

  ngAfterViewInit(): void {
    this.observer.observe(this.button, { attributeFilter: ['disabled'] });
  }

  @HostListener('click')
  onPress(): void {
    this.pressed = true;
  }

  ngOnDestroy(): void {
    this.observer.disconnect();
  }
}
