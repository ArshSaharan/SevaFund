import { CountUpDirective } from './count-up.directive';
import { DrawDirective } from './draw.directive';
import { ParticleFieldDirective } from './particle-field.directive';
import { TextRevealDirective } from './text-reveal.directive';
import { LiquidMetalComponent } from './liquid-metal/liquid-metal.component';
import { ParallaxDirective } from './parallax.directive';
import { MagneticDirective, SpotlightDirective, TiltDirective } from './pointer.directives';
import { RevealDirective } from './reveal.directive';
import { ScrubTextDirective } from './scrub-text.directive';
import { SplitTextDirective } from './split-text.directive';

export * from './gsap';
export { celebrate } from './celebrate';
export { sweepHighlights } from './text-reveal.directive';
export type { TextRevealVariant } from './text-reveal.directive';
export type { LiquidTone } from './liquid-metal/liquid-metal.component';
export type { MarkId } from './liquid-metal/marks';
export { preloadMarks } from './liquid-metal/height-map';
export {
  CountUpDirective,
  DrawDirective,
  LiquidMetalComponent,
  ParticleFieldDirective,
  TextRevealDirective,
  MagneticDirective,
  ParallaxDirective,
  RevealDirective,
  ScrubTextDirective,
  SpotlightDirective,
  SplitTextDirective,
  TiltDirective,
};

/** Convenience bundle for a standalone component's `imports`. */
export const MOTION = [
  RevealDirective,
  SplitTextDirective,
  ScrubTextDirective,
  CountUpDirective,
  ParallaxDirective,
  SpotlightDirective,
  TiltDirective,
  MagneticDirective,
  TextRevealDirective,
  ParticleFieldDirective,
  DrawDirective,
  LiquidMetalComponent,
] as const;
