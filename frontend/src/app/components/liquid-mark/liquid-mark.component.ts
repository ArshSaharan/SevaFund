import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, NgZone, OnDestroy, ViewChild, inject, signal } from '@angular/core';
import { NgIf } from '@angular/common';
import { gsap, reducedMotion } from '../../animation';
import { MARK_HOOKS_PATH } from '../logo/brand-mark';
import { FIELD_SIZE, buildMarkField } from './mark-field';
import { FRAGMENT, VERTEX } from './liquid-shader';

/**
 * The two hooks of the SevaFund mark in liquid metal. The coin is not drawn here: it belongs to the
 * page, because it leaves the mark and travels (see HomeComponent).
 *
 * The metal pours once when it appears, then moves only with the visitor's pointer and scrolling.
 * Once it settles, drawing stops completely, so an idle page costs nothing. Without WebGL the plain
 * white mark is shown.
 */
@Component({
  selector: 'app-liquid-mark',
  standalone: true,
  imports: [NgIf],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas #canvas aria-hidden="true" [hidden]="plain()"></canvas>
    <svg *ngIf="plain()" viewBox="0 0 100 100" aria-hidden="true"><path [attr.d]="hooks" fill="#fff"></path></svg>
  `,
  styles: [`
    :host { display: block; aspect-ratio: 1; }
    canvas, svg { display: block; width: 100%; height: 100%; }
    canvas[hidden] { display: none; }
  `],
})
export class LiquidMarkComponent implements AfterViewInit, OnDestroy {
  @ViewChild('canvas', { static: true }) private canvasRef!: ElementRef<HTMLCanvasElement>;
  private zone = inject(NgZone);

  readonly hooks = MARK_HOOKS_PATH;
  readonly plain = signal(false);

  private gl: WebGLRenderingContext | null = null;
  private at: Record<string, WebGLUniformLocation | null> = {};
  private cleanups: (() => void)[] = [];
  private visible = true;
  private running = false;

  private flow = 0;
  private stir = 0;
  private light = { x: 0, y: 0 };
  private lightTo = { x: 0, y: 0 };

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      if (!this.setUp()) {
        this.zone.run(() => this.plain.set(true));
        return;
      }
      this.watchSize();
      if (reducedMotion()) return;
      this.stir = 1;
      this.listen();
      this.wake();
    });
  }

  private setUp(): boolean {
    const canvas = this.canvasRef.nativeElement;
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
    const field = gl && buildMarkField();
    if (!gl || !field) return false;

    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    gl.useProgram(program);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const pos = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, FIELD_SIZE, FIELD_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, field);
    for (const [key, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ]) gl.texParameteri(gl.TEXTURE_2D, key, value);

    for (const name of ['uTexels', 'uFlow', 'uStir', 'uLight']) this.at[name] = gl.getUniformLocation(program, name);

    const lost = (e: Event) => {
      e.preventDefault();
      this.sleep();
      this.gl = null;
      this.zone.run(() => this.plain.set(true));
    };
    canvas.addEventListener('webglcontextlost', lost);
    this.cleanups.push(() => canvas.removeEventListener('webglcontextlost', lost));
    this.gl = gl;
    return true;
  }

  private watchSize(): void {
    const canvas = this.canvasRef.nativeElement;
    const resize = () => {
      const size = Math.round(canvas.clientWidth * Math.min(window.devicePixelRatio || 1, 2));
      if (!size || !this.gl) return;
      canvas.width = canvas.height = size;
      this.gl.viewport(0, 0, size, size);
      this.draw();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    this.cleanups.push(() => ro.disconnect());
    resize();
  }

  private listen(): void {
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      this.lightTo.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.lightTo.y = (e.clientY / window.innerHeight) * 2 - 1;
      this.stirBy(Math.min(0.12, Math.hypot(e.movementX, e.movementY) / 260));
    };
    let lastY = window.scrollY;
    const onScroll = () => {
      this.stirBy(Math.min(0.2, Math.abs(window.scrollY - lastY) / 500));
      lastY = window.scrollY;
    };
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });

    const io = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      if (this.visible) this.wake();
      else this.sleep();
    });
    io.observe(this.canvasRef.nativeElement);

    this.cleanups.push(
      () => window.removeEventListener('pointermove', onPointer),
      () => window.removeEventListener('scroll', onScroll),
      () => io.disconnect(),
      () => this.sleep(),
    );
  }

  private stirBy(amount: number): void {
    this.stir = Math.min(1, this.stir + amount);
    if (this.visible) this.wake();
  }

  private wake(): void {
    if (this.running || !this.gl) return;
    this.running = true;
    gsap.ticker.add(this.tick);
  }

  private sleep(): void {
    this.running = false;
    gsap.ticker.remove(this.tick);
  }

  private tick = (_time: number, deltaMs: number): void => {
    const dt = Math.min(deltaMs, 50) / 1000;
    this.stir *= Math.exp(-dt * 0.75);
    this.flow += dt * this.stir * 1.1;
    const ease = 1 - Math.exp(-dt * 4);
    const dx = this.lightTo.x - this.light.x;
    const dy = this.lightTo.y - this.light.y;
    this.light.x += dx * ease;
    this.light.y += dy * ease;
    this.draw();
    if (this.stir < 0.004 && Math.abs(dx) + Math.abs(dy) < 0.004) this.sleep();
  };

  private draw(): void {
    const gl = this.gl;
    if (!gl) return;
    gl.uniform1f(this.at['uTexels'], FIELD_SIZE / gl.drawingBufferWidth);
    gl.uniform1f(this.at['uFlow'], this.flow);
    gl.uniform1f(this.at['uStir'], this.stir);
    gl.uniform2f(this.at['uLight'], this.light.x, this.light.y);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  ngOnDestroy(): void {
    this.cleanups.forEach((undo) => undo());
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
    this.gl = null;
  }
}
