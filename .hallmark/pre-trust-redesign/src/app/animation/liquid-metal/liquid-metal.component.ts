import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  ViewChild,
  inject,
} from '@angular/core';
import { gsap, isBrowser, prefersReducedMotion } from '../gsap';
import { LIQUID_FRAGMENT_SHADER, LIQUID_VERTEX_SHADER } from './liquid-shader';
import { HeightMap, heightMap, rasterizeMark } from './height-map';
import { MARKS, MarkId } from './marks';

export type LiquidTone = 'chrome' | 'marigold' | 'indigo';

type Rgb = [number, number, number];

/** The two metal bands for each tone: highlight and shadow. */
const TONES: Record<LiquidTone, { light: Rgb; dark: Rgb }> = {
  chrome: { light: [0.98, 0.98, 1.0], dark: [0.1, 0.1, 0.13] },
  marigold: { light: [1.0, 0.95, 0.8], dark: [0.24, 0.12, 0.02] },
  indigo: { light: [0.96, 0.95, 1.0], dark: [0.1, 0.07, 0.3] },
};

const UNIFORMS = [
  'u_tex_a', 'u_tex_b', 'u_mix', 'u_time', 'u_ratio', 'u_img_ratio', 'u_patternScale', 'u_refraction',
  'u_edge', 'u_patternBlur', 'u_liquid', 'u_light', 'u_dark', 'u_pointer',
] as const;
type UniformName = (typeof UNIFORMS)[number];

/**
 * A mark cast in liquid metal (WebGL2).
 *
 *   <app-liquid-metal mark="brand"></app-liquid-metal>
 *   <app-liquid-metal [mark]="current" tone="marigold" pointer="window"></app-liquid-metal>
 *
 * Changing `mark` melts the current shape into the next one. The cursor tilts
 * the reflections (and speeds the flow while hovering). Rendering pauses when
 * off-screen or in a background tab; with reduced motion it draws one still
 * frame. Without WebGL2 a static metallic silhouette is drawn instead.
 *
 * Size it with CSS — the canvas fills the host and keeps the mark's aspect.
 */
@Component({
  selector: 'app-liquid-metal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `<canvas #canvas></canvas>`,
  styles: [`
    :host {
      display: block;
      position: relative;
    }

    canvas {
      width: 100%;
      height: 100%;
      object-fit: contain;
      opacity: 0;
      scale: 0.9;
      filter: blur(8px);
      transition: opacity 1s var(--ease-expo), scale 1.4s var(--ease-expo), filter 1s var(--ease-expo);
    }

    :host(.is-ready) canvas {
      opacity: 1;
      scale: 1;
      filter: none;
    }
  `],
})
export class LiquidMetalComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() mark: MarkId = 'brand';
  @Input() tone: LiquidTone = 'chrome';
  @Input() speed = 0.3;
  @Input() patternScale = 2;
  @Input() refraction = 0.015;
  @Input() edge = 0.4;
  @Input() patternBlur = 0.005;
  @Input() liquid = 0.07;
  /** Where the cursor steers the reflections from. */
  @Input() pointer: 'host' | 'window' | 'none' = 'host';
  /** Cap on device-pixel ratio (small marks can afford 2, big ones less). */
  @Input() maxDpr = 2;

  @ViewChild('canvas', { static: true }) private canvasRef!: ElementRef<HTMLCanvasElement>;

  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private zone = inject(NgZone);

  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private buffer: WebGLBuffer | null = null;
  private loc = {} as Record<UniformName, WebGLUniformLocation | null>;
  /** [0] holds the shown mark, [1] the one being melted in. */
  private textures: [WebGLTexture | null, WebGLTexture | null] = [null, null];

  private shown: MarkId | null = null;
  private morphing = false;
  private morphTween?: gsap.core.Tween;

  private state = { mix: 0, time: 1600, speedMul: 1, px: 0, py: 0 };
  private target = { px: 0, py: 0, speedMul: 1 };

  private frame = 0;
  private last = 0;
  private running = false;
  private visible = false;
  private reduced = false;
  private destroyed = false;
  private cleanups: Array<() => void> = [];

  ngAfterViewInit(): void {
    if (!isBrowser) return;
    this.reduced = prefersReducedMotion();
    this.zone.runOutsideAngular(() => {
      if (this.initGl()) {
        this.observe();
        this.listen();
        this.showFirst(this.mark);
      } else {
        this.drawFallback(this.mark);
      }
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.gl) return;
    if (changes['mark'] && !changes['mark'].firstChange) {
      this.zone.runOutsideAngular(() => this.morphTo(this.mark));
    }
    if (changes['tone'] || changes['patternScale'] || changes['refraction'] || changes['edge'] ||
        changes['patternBlur'] || changes['liquid']) {
      this.applyParams();
      this.requestDraw();
    }
  }

  /* ------------------------------------------------------------------ */
  /* WebGL setup                                                         */
  /* ------------------------------------------------------------------ */

  private initGl(): boolean {
    const canvas = this.canvasRef.nativeElement;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
    if (!gl) return false;

    const compile = (type: number, src: string): WebGLShader | null => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error('[liquid-metal] shader compile failed:', gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vs = compile(gl.VERTEX_SHADER, LIQUID_VERTEX_SHADER);
    const fs = compile(gl.FRAGMENT_SHADER, LIQUID_FRAGMENT_SHADER);
    const program = gl.createProgram();
    if (!vs || !fs || !program) return false;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('[liquid-metal] program link failed:', gl.getProgramInfoLog(program));
      return false;
    }
    gl.useProgram(program);

    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const pos = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

    for (const name of UNIFORMS) this.loc[name] = gl.getUniformLocation(program, name);

    // Both texture units start as a 1×1 "outside" texel so nothing is drawn until a mark arrives.
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.textures = [gl.createTexture(), gl.createTexture()];
    for (const tex of this.textures) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.uniform1i(this.loc.u_tex_a, 0);
    gl.uniform1i(this.loc.u_tex_b, 1);
    gl.uniform1f(this.loc.u_img_ratio, MARKS[this.mark].aspect);

    this.gl = gl;
    this.program = program;
    this.bindTextures();
    this.applyParams();

    const lost = (e: Event) => {
      e.preventDefault();
      this.stop();
      this.gl = null;
    };
    canvas.addEventListener('webglcontextlost', lost);
    this.cleanups.push(() => canvas.removeEventListener('webglcontextlost', lost));
    return true;
  }

  private applyParams(): void {
    const gl = this.gl;
    if (!gl) return;
    const tone = TONES[this.tone] ?? TONES.chrome;
    gl.uniform1f(this.loc.u_patternScale, this.patternScale);
    gl.uniform1f(this.loc.u_refraction, this.refraction);
    gl.uniform1f(this.loc.u_edge, this.edge);
    gl.uniform1f(this.loc.u_patternBlur, this.patternBlur);
    gl.uniform1f(this.loc.u_liquid, this.liquid);
    gl.uniform3fv(this.loc.u_light, tone.light);
    gl.uniform3fv(this.loc.u_dark, tone.dark);
  }

  private bindTextures(): void {
    const gl = this.gl;
    if (!gl) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.textures[0]);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.textures[1]);
  }

  private upload(slot: 0 | 1, map: HeightMap): void {
    const gl = this.gl;
    if (!gl) return;
    gl.activeTexture(slot === 0 ? gl.TEXTURE0 : gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.textures[slot]);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, map.width, map.height, 0, gl.RED, gl.UNSIGNED_BYTE, map.data);
    gl.uniform1f(this.loc.u_img_ratio, map.width / map.height);
  }

  /* ------------------------------------------------------------------ */
  /* Marks                                                               */
  /* ------------------------------------------------------------------ */

  private async showFirst(id: MarkId): Promise<void> {
    try {
      const map = await heightMap(id);
      if (this.destroyed || !this.gl) return;
      this.upload(0, map);
      this.shown = id;
      this.host.nativeElement.classList.add('is-ready');
      this.sync();
      // A mark change may have arrived while the first map was being solved.
      if (this.mark !== id) this.morphTo(this.mark);
    } catch {
      if (!this.destroyed) this.drawFallback(id);
    }
  }

  /** Melt the shown mark into `id`. Changes that arrive mid-melt are queued. */
  private async morphTo(id: MarkId): Promise<void> {
    if (this.morphing || !this.shown || id === this.shown) return;
    this.morphing = true;
    let map: HeightMap;
    try {
      map = await heightMap(id);
    } catch {
      this.morphing = false;
      return;
    }
    if (this.destroyed || !this.gl) return;
    this.upload(1, map);

    const finish = () => {
      this.textures = [this.textures[1], this.textures[0]];
      this.bindTextures();
      this.state.mix = 0;
      this.shown = id;
      this.morphing = false;
      this.requestDraw();
      if (this.mark !== id) this.morphTo(this.mark);
    };

    if (this.reduced) {
      finish();
      return;
    }

    this.state.mix = 0;
    this.target.speedMul = 3.2; // the metal stirs while it changes shape
    this.morphTween = gsap.to(this.state, {
      mix: 1,
      duration: 1.15,
      ease: 'power2.inOut',
      onUpdate: () => this.requestDraw(),
      onComplete: () => {
        this.target.speedMul = this.hovering ? 2.4 : 1;
        finish();
      },
    });
  }

  /* ------------------------------------------------------------------ */
  /* Rendering                                                           */
  /* ------------------------------------------------------------------ */

  private draw(): void {
    const gl = this.gl;
    if (!gl) return;
    gl.uniform1f(this.loc.u_time, this.state.time);
    gl.uniform1f(this.loc.u_mix, this.state.mix);
    gl.uniform2f(this.loc.u_pointer, this.state.px, this.state.py);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private tick = (now: number): void => {
    if (!this.running) return;
    const dt = Math.min(64, now - this.last);
    this.last = now;

    // Ease toward the pointer target and hover speed (frame-rate independent).
    const k = 1 - Math.exp(-dt / 260);
    this.state.px += (this.target.px - this.state.px) * k;
    this.state.py += (this.target.py - this.state.py) * k;
    this.state.speedMul += (this.target.speedMul - this.state.speedMul) * (1 - Math.exp(-dt / 420));
    this.state.time += dt * this.speed * this.state.speedMul;

    this.draw();
    this.frame = requestAnimationFrame(this.tick);
  };

  /** Run the loop only while there's something to see. */
  private sync(): void {
    const shouldRun = !!this.gl && !!this.shown && this.visible && !document.hidden && !this.reduced;
    if (shouldRun && !this.running) {
      this.running = true;
      this.last = performance.now();
      this.frame = requestAnimationFrame(this.tick);
    } else if (!shouldRun) {
      this.stop();
      this.requestDraw();
    }
  }

  private stop(): void {
    this.running = false;
    cancelAnimationFrame(this.frame);
  }

  /** A single frame, for when the loop isn't running (reduced motion, param change). */
  private drawQueued = false;
  private requestDraw(): void {
    if (this.running || this.drawQueued || !this.gl) return;
    this.drawQueued = true;
    requestAnimationFrame(() => {
      this.drawQueued = false;
      this.draw();
    });
  }

  private resize(): void {
    const gl = this.gl;
    const canvas = this.canvasRef.nativeElement;
    const w = this.host.nativeElement.clientWidth;
    const h = this.host.nativeElement.clientHeight;
    if (!gl || !w || !h) return;
    let dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);
    dpr = Math.min(dpr, 2048 / Math.max(w, h));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(this.loc.u_ratio, w / h);
    this.requestDraw();
  }

  private observe(): void {
    const host = this.host.nativeElement;

    const ro = new ResizeObserver(() => this.resize());
    ro.observe(host);

    const io = new IntersectionObserver(
      ([entry]) => {
        this.visible = entry.isIntersecting;
        this.sync();
      },
      { rootMargin: '120px' },
    );
    io.observe(host);

    const onVisibility = () => this.sync();
    document.addEventListener('visibilitychange', onVisibility);

    this.resize();
    this.cleanups.push(() => {
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Pointer                                                             */
  /* ------------------------------------------------------------------ */

  private hovering = false;

  private listen(): void {
    if (this.pointer === 'none' || this.reduced) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    const host = this.host.nativeElement;
    const clamp = (v: number) => Math.max(-1.4, Math.min(1.4, v));

    if (this.pointer === 'host') {
      const move = (e: PointerEvent) => {
        const r = host.getBoundingClientRect();
        this.target.px = clamp(((e.clientX - r.left) / r.width - 0.5) * 2);
        this.target.py = clamp(((e.clientY - r.top) / r.height - 0.5) * 2);
      };
      const enter = () => {
        this.hovering = true;
        if (!this.morphing) this.target.speedMul = 2.4;
      };
      const leave = () => {
        this.hovering = false;
        this.target.px = 0;
        this.target.py = 0;
        if (!this.morphing) this.target.speedMul = 1;
      };
      host.addEventListener('pointermove', move, { passive: true });
      host.addEventListener('pointerenter', enter);
      host.addEventListener('pointerleave', leave);
      this.cleanups.push(() => {
        host.removeEventListener('pointermove', move);
        host.removeEventListener('pointerenter', enter);
        host.removeEventListener('pointerleave', leave);
      });
    } else {
      const move = (e: PointerEvent) => {
        this.target.px = clamp((e.clientX / window.innerWidth - 0.5) * 2);
        this.target.py = clamp((e.clientY / window.innerHeight - 0.5) * 2);
      };
      window.addEventListener('pointermove', move, { passive: true });
      this.cleanups.push(() => window.removeEventListener('pointermove', move));
    }
  }

  /* ------------------------------------------------------------------ */
  /* No-WebGL fallback: a still, brushed-metal silhouette                */
  /* ------------------------------------------------------------------ */

  private async drawFallback(id: MarkId): Promise<void> {
    try {
      const src = await rasterizeMark(MARKS[id]);
      if (this.destroyed) return;
      const canvas = this.canvasRef.nativeElement;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      canvas.width = src.width;
      canvas.height = src.height;
      ctx.drawImage(src, 0, 0);
      ctx.globalCompositeOperation = 'source-in';
      const g = ctx.createLinearGradient(0, 0, src.width, src.height);
      const tone = TONES[this.tone] ?? TONES.chrome;
      const rgb = (c: Rgb) => `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`;
      g.addColorStop(0, rgb(tone.light));
      g.addColorStop(0.45, rgb(tone.dark));
      g.addColorStop(0.55, rgb(tone.light));
      g.addColorStop(1, rgb(tone.dark));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, src.width, src.height);
      this.host.nativeElement.classList.add('is-ready');
    } catch {
      /* nothing to draw — the host stays empty */
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stop();
    this.morphTween?.kill();
    this.cleanups.forEach((fn) => fn());
    const gl = this.gl;
    if (gl) {
      this.textures.forEach((t) => t && gl.deleteTexture(t));
      if (this.buffer) gl.deleteBuffer(this.buffer);
      if (this.program) gl.deleteProgram(this.program);
      // Free the context now rather than waiting for GC (browsers cap live contexts).
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      this.gl = null;
    }
  }
}
