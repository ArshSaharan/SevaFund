import { ChangeDetectionStrategy, Component, NgZone, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { HeaderComponent } from './components/header/header.component';
import { FooterComponent } from './components/footer/footer.component';
import { RouteProgressComponent } from './components/route-progress/route-progress.component';
import { SmoothScrollService } from './services/smooth-scroll.service';
import { gsap, reducedMotion } from './animation';
import { ThemeService } from './services/theme.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, HeaderComponent, FooterComponent, RouteProgressComponent],
  template: `
    <app-route-progress></app-route-progress>
    <a class="skip-link" href="#main" (click)="skipToContent($event)">Skip to content</a>
    <app-header></app-header>
    <main id="main" class="main-content" tabindex="-1">
      <router-outlet (activate)="pageIn()"></router-outlet>
    </main>
    <app-footer></app-footer>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .main-content {
      display: block;
      /* A full screen even while a page is loading, so the footer never shows first and then jumps */
      min-height: 100vh;
      outline: none;
    }
  `],
})
export class AppComponent {
  title = 'SevaFund';
  // Created once here so scrolling to the top and the theme work on every page.
  private scroll = inject(SmoothScrollService);
  private theme = inject(ThemeService);
  private zone = inject(NgZone);

  private opened = false;

  /** Opacity only: a transform on <main> would break the sticky and fixed scenes inside it. */
  pageIn(): void {
    // The link that led here is behind or gone; the keyboard and screen readers go on from the top of the new page.
    if (this.opened) document.getElementById('main')?.focus({ preventScroll: true });
    this.opened = true;
    if (reducedMotion()) return;
    this.zone.runOutsideAngular(() => gsap.fromTo('#main', { opacity: 0 }, { opacity: 1, duration: 0.5, ease: 'power1.out', clearProps: 'opacity', overwrite: true }));
  }

  skipToContent(event: Event): void {
    event.preventDefault();
    const main = document.getElementById('main');
    main?.focus({ preventScroll: true });
    if (main) this.scroll.scrollTo(main);
  }
}
