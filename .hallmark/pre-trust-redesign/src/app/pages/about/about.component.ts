import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MOTION, gsap, ScrollTrigger, isBrowser, prefersReducedMotion } from '../../animation';

@Component({
  selector: 'app-about',
  standalone: true,
  imports: [CommonModule, RouterLink, ...MOTION],
  template: `
    <!-- Hero: the word itself, written out -->
    <section class="seva-hero" #hero aria-labelledby="about-title">
      <div class="seva-glow" aria-hidden="true"></div>

      <figure class="polaroid p1" aria-hidden="true" [appParallax]="0.18">
        <img src="/assets/photos/relief-distribution.jpg" alt="" width="1000" height="667" />
      </figure>
      <figure class="polaroid p2" aria-hidden="true" [appParallax]="-0.12">
        <img src="/assets/photos/students-classroom.jpg" alt="" width="1000" height="667" />
      </figure>
      <figure class="polaroid p3" aria-hidden="true" [appParallax]="0.26">
        <img src="/assets/photos/mother-baby-garden.jpg" alt="" width="1200" height="800" />
      </figure>

      <div class="container seva-inner">
        <p class="eyebrow seva-eyebrow">About SevaFund</p>
        <div class="seva-word" aria-hidden="true">
          <span class="seva-text" lang="hi">सेवा</span>
          <svg class="seva-brush" viewBox="0 0 600 60" preserveAspectRatio="none">
            <path d="M10 42 C 150 14, 290 52, 420 30 S 560 20, 592 34" />
          </svg>
        </div>
        <p class="seva-say" aria-hidden="true">say-vaa</p>
        <h1 id="about-title" class="display-lg about-title" appSplit [splitOnLoad]="true" [splitDelay]="1.3">Seva means selfless service</h1>
        <p class="lede seva-lede">
          It is what you do for someone without expecting anything back. SevaFund exists to make
          that kind of giving safe, for strangers, at internet scale.
        </p>
      </div>
    </section>

    <!-- Mission, read along as you scroll -->
    <section class="mission paper-dots" aria-labelledby="mission-title">
      <div class="container mission-grid">
        <h2 id="mission-title" class="eyebrow">Our mission</h2>
        <p class="mission-text" appScrubText>
          Generosity shouldn’t require blind faith. So we built a place where every fundraiser is
          checked before it asks, every rupee comes with a receipt, and the money for a patient’s
          treatment goes to the hospital that treats them.
        </p>
      </div>
    </section>

    <!-- Four promises, travelling sideways as you scroll down -->
    <section class="promises-h" #hSection aria-labelledby="principles-title">
      <div class="h-track" #hTrack>
        <div class="h-intro">
          <p class="eyebrow">What we hold ourselves to</p>
          <h2 id="principles-title" class="display-md" appTextReveal="flip">Four promises, kept in code</h2>
          <p class="lede">Each one is a rule the platform enforces, not a slogan.</p>
          <p class="h-hint" aria-hidden="true">
            Keep scrolling
            <svg viewBox="0 0 24 24" width="18" height="18"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          </p>
        </div>

        <article class="h-panel" *ngFor="let p of principles; let i = index" [attr.data-tone]="p.tone">
          <div class="h-top">
            <span class="h-num">{{ (i + 1).toString().padStart(2, '0') }}</span>
            <svg class="h-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="p.icon" pathLength="1" /></svg>
          </div>
          <div class="h-body">
            <h3 class="h-title">{{ p.title }}</h3>
            <p class="h-text">{{ p.text }}</p>
            <a *ngIf="p.link" [routerLink]="p.link.path" class="text-link">{{ p.link.label }}</a>
          </div>
        </article>
      </div>
      <div class="h-progress" aria-hidden="true"><span #hFill></span></div>
    </section>

    <!-- A collage that moves at different depths -->
    <section class="collage" aria-labelledby="collage-title">
      <div class="container collage-stage">
        <figure class="c c1" [appParallax]="0.12"><img src="/assets/photos/family-portrait.jpg" alt="A family of five standing together outdoors" loading="lazy" width="1200" height="800" /></figure>
        <figure class="c c2" [appParallax]="-0.1"><img src="/assets/photos/hospital-ward.jpg" alt="A hospital ward with beds and monitors" loading="lazy" width="1000" height="667" /></figure>
        <figure class="c c3" [appParallax]="-0.14"><img src="/assets/photos/doctor-portrait.jpg" alt="A doctor in a white coat with a stethoscope" loading="lazy" width="1000" height="1500" /></figure>
        <figure class="c c4" [appParallax]="0.16"><img src="/assets/photos/animals-rescue.jpg" alt="Two small dogs running along a dirt road" loading="lazy" width="1000" height="667" /></figure>

        <div class="collage-copy">
          <h2 id="collage-title" class="collage-title" appTextReveal="flip">Built for the people who ask, and the people who answer.</h2>
          <a routerLink="/campaigns" class="btn btn-primary btn-lg" appMagnetic>Meet them</a>
        </div>
      </div>
    </section>
  `,
  styles: [`
    :host { display: block; }

    /* ── Hero ── */
    .seva-hero {
      position: relative;
      isolation: isolate;
      overflow: clip;
      padding-block: clamp(56px, 7vw, 104px) clamp(72px, 9vw, 128px);
      border-bottom: 1px solid var(--line);
      background:
        radial-gradient(ellipse 50% 60% at 50% 30%, color-mix(in oklab, var(--accent) 22%, transparent), transparent 70%),
        var(--paper-2);
    }

    .seva-glow {
      position: absolute;
      inset: 0;
      z-index: -1;
      background-image: radial-gradient(circle at 1px 1px, color-mix(in oklab, var(--ink) 14%, transparent) 1px, transparent 1.6px);
      background-size: 22px 22px;
      -webkit-mask-image: radial-gradient(ellipse 55% 60% at 50% 40%, #000 20%, transparent 75%);
      mask-image: radial-gradient(ellipse 55% 60% at 50% 40%, #000 20%, transparent 75%);
    }

    .seva-inner {
      position: relative;
      z-index: 1;
      display: grid;
      justify-items: center;
      text-align: center;
    }

    .seva-word {
      position: relative;
      margin-top: 8px;
      line-height: 1;
    }

    .seva-text {
      display: block;
      padding: 0.08em 0.12em 0.02em;
      font-family: var(--font-devanagari);
      font-size: clamp(6.5rem, 19vw, 15rem);
      line-height: 1.1;
      background: linear-gradient(100deg, oklch(70% 0.18 52), oklch(80% 0.165 75) 45%, oklch(50% 0.2 278));
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
    }

    .seva-brush {
      position: absolute;
      left: 4%;
      right: 4%;
      bottom: -9%;
      width: 92%;
      height: 0.42em;
      font-size: clamp(6.5rem, 19vw, 15rem);
      overflow: visible;
    }

    .seva-brush path {
      fill: none;
      stroke: var(--primary);
      stroke-width: 7;
      stroke-linecap: round;
      vector-effect: non-scaling-stroke;
      opacity: 0.8;
    }

    .seva-say {
      margin-top: 18px;
      font-size: 15px;
      font-weight: 600;
      font-style: italic;
      color: var(--ink-3);
    }

    .about-title { margin: 14px 0 16px; max-width: 16ch; }
    .seva-lede { margin-inline: auto; }

    .polaroid {
      position: absolute;
      z-index: 0;
      width: clamp(150px, 15vw, 220px);
      padding: 10px 10px 34px;
      border-radius: 6px;
      background: #fff;
      box-shadow: 0 24px 48px -24px oklch(25% 0.08 276 / 0.55);
    }

    .polaroid img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 3px; }
    .p1 { top: 14%; left: 4%; rotate: -8deg; }
    .p2 { top: 52%; left: 9%; rotate: 6deg; width: clamp(130px, 12vw, 180px); }
    .p3 { top: 22%; right: 5%; rotate: 7deg; }

    /* ── Mission ── */
    .mission { padding-block: clamp(72px, 9vw, 120px); }

    .mission-grid {
      display: grid;
      grid-template-columns: minmax(0, 0.3fr) minmax(0, 1fr);
      gap: clamp(24px, 4vw, 64px);
      align-items: start;
    }

    .mission-grid .eyebrow { padding-top: 10px; }

    .mission-text {
      max-width: 28ch;
      font-size: clamp(1.75rem, 3.2vw, 2.75rem);
      font-weight: 650;
      line-height: 1.2;
      letter-spacing: -0.025em;
      color: var(--ink);
    }

    /* ── Promises, sideways ── */
    .promises-h {
      position: relative;
      overflow: hidden;
      background:
        radial-gradient(ellipse 40% 60% at 100% 0%, color-mix(in oklab, var(--primary) 8%, transparent), transparent 70%),
        var(--paper-2);
      border-block: 1px solid var(--line-2);
    }

    .h-track {
      display: flex;
      align-items: center;
      gap: 24px;
      width: max-content;
      min-height: calc(100vh - var(--navbar-height));
      padding: 72px max(var(--gutter), calc((100vw - var(--container-max)) / 2 + var(--gutter)));
    }

    .h-intro {
      display: grid;
      gap: 16px;
      width: min(420px, 80vw);
      margin-right: 32px;
    }

    .h-hint {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
      font-weight: 700;
      color: var(--primary);
    }

    .h-hint svg,
    .h-icon {
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .h-hint svg { stroke-width: 2; animation: nudge 1.6s ease-in-out infinite; }

    @keyframes nudge { 50% { transform: translateX(6px); } }

    .h-panel {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 32px;
      width: min(540px, 82vw);
      min-height: min(62vh, 500px);
      padding: clamp(28px, 4vw, 48px);
      border: 1px solid var(--line);
      border-radius: 28px;
      background: var(--surface);
      box-shadow: 0 30px 60px -40px color-mix(in oklab, var(--shadow-tint) 55%, transparent);
    }

    .h-top { display: flex; align-items: flex-start; justify-content: space-between; }

    .h-num {
      font-size: clamp(4rem, 8vw, 6.5rem);
      font-weight: 800;
      line-height: 0.85;
      letter-spacing: -0.06em;
      color: color-mix(in oklab, var(--primary) 22%, transparent);
    }

    .h-icon { width: 56px; height: 56px; color: var(--primary); stroke-width: 1.6; }
    .h-icon path { stroke-dasharray: 1; }

    .h-body { display: grid; gap: 12px; justify-items: start; }

    .h-title {
      font-size: clamp(1.6rem, 2.6vw, 2.25rem);
      font-weight: 750;
      line-height: 1.1;
      letter-spacing: -0.03em;
    }

    .h-text { max-width: 32em; font-size: 17px; color: var(--ink-2); }

    .h-panel[data-tone='accent'] .h-num { color: oklch(100% 0 0 / 0.5); }
    .h-panel[data-tone='night'] .h-num { color: oklch(100% 0 0 / 0.12); }
    .h-panel[data-tone='leaf'] .h-num { color: color-mix(in oklab, var(--leaf) 25%, transparent); }

    .h-panel[data-tone='accent'] {
      --ink: var(--on-accent);
      --ink-2: color-mix(in oklab, var(--on-accent) 82%, transparent);
      --primary: var(--on-accent);
      border-color: var(--accent);
      background: radial-gradient(ellipse 80% 80% at 100% 0%, oklch(100% 0 0 / 0.35), transparent 70%), var(--accent);
    }

    .h-panel[data-tone='night'] {
      --ink: var(--on-night);
      --ink-2: var(--on-night-2);
      --primary: var(--accent);
      border-color: var(--night);
      background: radial-gradient(ellipse 70% 80% at 100% 0%, oklch(45% 0.16 278 / 0.5), transparent 70%), var(--night);
    }

    .h-panel[data-tone='leaf'] {
      --primary: var(--leaf);
      border-color: color-mix(in oklab, var(--leaf) 25%, transparent);
      background: var(--leaf-soft);
    }

    .h-progress {
      position: absolute;
      left: 50%;
      bottom: 28px;
      width: min(320px, 60vw);
      height: 4px;
      translate: -50% 0;
      overflow: hidden;
      border-radius: 4px;
      background: color-mix(in oklab, var(--ink) 10%, transparent);
    }

    .h-progress span {
      display: block;
      height: 100%;
      background: var(--primary);
      transform: scaleX(0);
      transform-origin: left;
    }

    /* ── Collage ── */
    .collage {
      overflow: clip;
      padding-block: clamp(96px, 11vw, 160px);
    }

    .collage-stage {
      position: relative;
      display: grid;
      place-items: center;
      min-height: min(110vh, 900px);
    }

    .c {
      position: absolute;
      overflow: clip;
      border-radius: 22px;
      box-shadow: 0 30px 60px -36px color-mix(in oklab, var(--shadow-tint) 60%, transparent);
    }

    .c img { width: 100%; height: 100%; object-fit: cover; }
    .c1 { top: 4%; left: 0; width: 28%; aspect-ratio: 4 / 3; rotate: -3deg; }
    .c2 { top: 2%; right: 2%; width: 22%; aspect-ratio: 4 / 5; rotate: 3deg; }
    .c3 { bottom: 8%; left: 7%; width: 17%; aspect-ratio: 3 / 4; rotate: 2deg; }
    .c4 { bottom: 6%; right: 6%; width: 25%; aspect-ratio: 4 / 3; rotate: -2deg; }

    .collage-copy {
      position: relative;
      z-index: 2;
      display: grid;
      justify-items: center;
      gap: 28px;
      width: min(100%, 560px);
      text-align: center;
    }

    .collage-title {
      font-size: clamp(2.25rem, 4.4vw, 3.75rem);
      font-weight: 750;
      line-height: 1.08;
      letter-spacing: -0.035em;
    }

    @media (max-width: 900px) {
      .polaroid { display: none; }
      .mission-grid { grid-template-columns: minmax(0, 1fr); }

      .h-track {
        flex-direction: column;
        align-items: stretch;
        width: auto;
        min-height: 0;
        padding: 64px var(--gutter);
      }

      .h-intro, .h-panel { width: auto; margin: 0; }
      .h-hint { display: none; }
      .h-panel { min-height: 0; }
      .h-progress { display: none; }

      .collage-stage { min-height: 0; padding-block: 24px; }
      .c { display: none; }
    }

    @media (prefers-reduced-motion: reduce) {
      .h-hint svg { animation: none; }
    }
  `]
})
export class AboutComponent implements AfterViewInit, OnDestroy {
  @ViewChild('hero', { static: true }) private heroRef!: ElementRef<HTMLElement>;
  @ViewChild('hSection', { static: true }) private hSectionRef!: ElementRef<HTMLElement>;
  @ViewChild('hTrack', { static: true }) private hTrackRef!: ElementRef<HTMLElement>;
  @ViewChild('hFill', { static: true }) private hFillRef!: ElementRef<HTMLElement>;

  private zone = inject(NgZone);
  private ctx?: gsap.Context;
  private mm?: gsap.MatchMedia;

  readonly principles = [
    {
      title: 'No cut, ever.',
      text: 'SevaFund charges a 0% platform fee. We do not take a percentage of what you give.',
      tone: 'surface',
      icon: 'M19 5 5 19M7.5 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM16.5 18a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
    },
    {
      title: 'Verify before you ask.',
      text: 'Every fundraiser is scored by our verifier on cost, specificity, red flags and documents, and borderline cases are reviewed by a person.',
      tone: 'accent',
      icon: 'M12 3l7 3v6c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6zM9 12l2 2 4-4',
      link: { path: '/trust', label: 'How the score works' },
    },
    {
      title: 'Money follows the patient.',
      text: 'For verified medical cases, funds are settled directly with the hospital’s registered account, not passed through an individual.',
      tone: 'night',
      icon: 'M3 10l9-6 9 6M5 10v9h14v-9M9 19v-5h6v5',
    },
    {
      title: 'A receipt for every rupee.',
      text: 'Instant payment confirmations, Section 80G certificates where eligible, and updates from organisers as treatment progresses.',
      tone: 'leaf',
      icon: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h4',
      link: { path: '/campaigns', label: 'See it on a live fundraiser' },
    },
  ];

  ngAfterViewInit(): void {
    if (!isBrowser || prefersReducedMotion()) return;
    const hero = this.heroRef.nativeElement;

    this.zone.runOutsideAngular(() => {
      // The word is written left to right, then underlined with a brush stroke.
      this.ctx = gsap.context(() => {
        gsap
          .timeline({ delay: 0.2 })
          .fromTo('.seva-text', { clipPath: 'inset(-10% 100% -10% 0%)', y: 20 }, { clipPath: 'inset(-10% 0% -10% 0%)', y: 0, duration: 1.6, ease: 'power2.inOut', clearProps: 'clipPath' })
          .fromTo('.seva-brush path', { drawSVG: '0%' }, { drawSVG: '100%', duration: 0.9, ease: 'power2.out' }, 1.1)
          .from('.seva-say, .seva-eyebrow', { autoAlpha: 0, y: 10, duration: 0.6, stagger: 0.1 }, 1.2)
          .from('.seva-lede', { autoAlpha: 0, y: 16, duration: 0.8 }, 1.8)
          .from('.polaroid img', { autoAlpha: 0, scale: 1.15, duration: 1.4, stagger: 0.12, ease: 'expo.out', clearProps: 'transform,opacity,visibility' }, 0.6);
      }, hero);

      // The promises slide past sideways while the section is pinned (wide screens only).
      const section = this.hSectionRef.nativeElement;
      const track = this.hTrackRef.nativeElement;
      const fill = this.hFillRef.nativeElement;
      this.mm = gsap.matchMedia();
      this.mm.add('(min-width: 901px)', () => {
        const header = () => (document.querySelector('.site-header') as HTMLElement | null)?.offsetHeight ?? 72;
        const distance = () => Math.max(0, track.scrollWidth - section.clientWidth);
        const slide = gsap.to(track, {
          x: () => -distance(),
          ease: 'none',
          scrollTrigger: {
            trigger: section,
            start: () => `top ${header()}`,
            end: () => `+=${distance()}`,
            pin: true,
            scrub: 0.8,
            invalidateOnRefresh: true,
            onUpdate: (self) => (fill.style.transform = `scaleX(${self.progress.toFixed(3)})`),
          },
        });
        // Each promise's icon draws itself as its panel slides in.
        section.querySelectorAll<HTMLElement>('.h-panel').forEach((panel) => {
          gsap.fromTo(
            panel.querySelector('.h-icon path'),
            { strokeDashoffset: 1 },
            { strokeDashoffset: 0, duration: 1.2, ease: 'power2.inOut', scrollTrigger: { trigger: panel, containerAnimation: slide, start: 'left 75%', once: true } },
          );
          gsap.from(panel, {
            rotation: 3,
            y: 40,
            autoAlpha: 0.4,
            ease: 'none',
            scrollTrigger: { trigger: panel, containerAnimation: slide, start: 'left 100%', end: 'left 60%', scrub: true },
          });
        });
      });
      ScrollTrigger.refresh();
    });
  }

  ngOnDestroy(): void {
    this.ctx?.revert();
    this.mm?.revert();
  }
}
