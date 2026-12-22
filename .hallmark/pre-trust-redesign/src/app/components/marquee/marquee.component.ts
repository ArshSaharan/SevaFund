import { AfterViewInit, Component, ElementRef, Input, NgZone, OnDestroy, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { gsap, ScrollTrigger, isBrowser, prefersReducedMotion } from '../../animation/gsap';

/**
 * Endless ticker whose speed (and direction) follows scroll velocity:
 * scroll fast and it races; scroll up and it runs backwards.
 */
@Component({
  selector: 'app-marquee',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="marquee" [class.ghost]="variant === 'ghost'">
      <ul class="sr-only" *ngIf="variant !== 'ghost'"><li *ngFor="let item of items">{{ item }}</li></ul>
      <div class="marquee-track" #track aria-hidden="true">
        <div class="marquee-group" *ngFor="let copy of [0, 1]">
          <ng-container *ngFor="let item of items">
            <span class="marquee-item">
              <svg *ngIf="variant !== 'ghost'" class="marquee-icon" viewBox="0 0 24 24" width="22" height="22"><path d="M12 3l7 3v6c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6zM9 12l2 2 4-4" /></svg>
              {{ item }}
            </span>
            <span class="marquee-sep"></span>
          </ng-container>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; }

    .marquee {
      overflow: hidden;
      padding: 8px 0;
      -webkit-mask-image: linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent);
      mask-image: linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent);
    }

    .marquee-track {
      display: flex;
      width: max-content;
    }

    .marquee-group {
      display: flex;
      align-items: center;
      flex-shrink: 0;
    }

    .marquee-item {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      font-size: clamp(1.125rem, 1.6vw, 1.375rem);
      font-weight: 650;
      letter-spacing: -0.01em;
      color: var(--ink-2);
      white-space: nowrap;
    }

    .marquee-icon {
      flex: none;
      fill: none;
      stroke: var(--primary);
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .marquee-sep {
      flex: none;
      width: 6px;
      height: 6px;
      margin: 0 clamp(28px, 4vw, 56px);
      border-radius: 50%;
      background: var(--accent);
    }

    /* Ghost: giant translucent words drifting behind a dark band */
    .ghost { padding: 0; -webkit-mask-image: none; mask-image: none; }

    .ghost .marquee-item {
      font-size: clamp(5rem, 15vw, 13rem);
      font-weight: 800;
      line-height: 1;
      letter-spacing: -0.05em;
      color: oklch(100% 0 0 / 0.06);
    }

    .ghost .marquee-sep {
      width: 0.4em;
      height: 0.4em;
      margin: 0 0.35em;
      font-size: clamp(5rem, 15vw, 13rem);
      background: oklch(100% 0 0 / 0.06);
    }
  `]
})
export class MarqueeComponent implements AfterViewInit, OnDestroy {
  @Input() items: string[] = [];
  @Input() variant: 'strip' | 'ghost' = 'strip';
  /** Seconds for one full loop at rest. */
  @Input() duration = 32;

  @ViewChild('track') trackRef!: ElementRef<HTMLElement>;

  private zone = inject(NgZone);
  private ctx?: gsap.Context;

  ngAfterViewInit(): void {
    if (!isBrowser || prefersReducedMotion()) return;

    this.zone.runOutsideAngular(() => {
      this.ctx = gsap.context(() => {
        const loop = gsap.to(this.trackRef.nativeElement, {
          xPercent: -50,
          ease: 'none',
          duration: this.duration,
          repeat: -1,
        });
        // Start deep into the loop so it has room to run backwards when scrolling up.
        loop.totalTime(this.duration * 1000);

        let direction = 1;
        ScrollTrigger.create({
          trigger: this.trackRef.nativeElement,
          start: 'top bottom',
          end: 'bottom top',
          onUpdate: (self) => {
            direction = self.direction;
            const boost = gsap.utils.clamp(1, 6, 1 + Math.abs(self.getVelocity()) / 300);
            gsap.to(loop, { timeScale: boost * direction, duration: 0.2, overwrite: true });
            gsap.to(loop, { timeScale: direction, duration: 1.2, delay: 0.2, ease: 'power2.out' });
          },
        });
      });
    });
  }

  ngOnDestroy(): void {
    this.ctx?.revert();
  }
}
