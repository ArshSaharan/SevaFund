export const VERTEX = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

/**
 * Polished metal in a dark studio. The slope of the mark picks which part of the "room" each point
 * reflects; a slow noise field bends the reflection so it looks poured. Red, green and blue are read
 * a little apart near the edges, which gives the thin colour fringe that real polished metal has.
 *
 * uFlow moves only while the visitor is doing something (see LiquidMarkComponent).
 */
export const FRAGMENT = `
precision highp float;
uniform sampler2D uField;
uniform float uTexels;   // field texels per screen pixel, for a one-pixel edge at any size
uniform float uFlow;
uniform float uStir;     // 0 at rest, up to 1 while moving
uniform vec2 uLight;     // where the pointer is, -1 to 1
varying vec2 vUv;

vec2 hash(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return -1.0 + 2.0 * fract(sin(p) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(dot(hash(i), f), dot(hash(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),
    mix(dot(hash(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)), dot(hash(i + 1.0), f - 1.0), u.x),
    u.y);
}

// The room: a wide soft light, a dark wall, a thin strip light, a dim floor.
float room(float t) {
  t = fract(t);
  float v = mix(0.98, 0.70, smoothstep(0.00, 0.34, t));
  v = mix(v, 0.06, smoothstep(0.34, 0.43, t));
  v = mix(v, 0.16, smoothstep(0.46, 0.60, t));
  v = mix(v, 1.00, smoothstep(0.60, 0.64, t));
  v = mix(v, 0.52, smoothstep(0.68, 0.76, t));
  return mix(v, 0.98, smoothstep(0.84, 1.00, t));
}

void main() {
  vec4 field = texture2D(uField, vUv);
  float edge = (field.r - 0.5) * 24.0;              // distance to the outline, in texels
  float cover = clamp(edge / uTexels + 0.5, 0.0, 1.0);
  if (cover <= 0.0) { gl_FragColor = vec4(0.0); return; }

  float swell = noise(vUv * 2.3 + vec2(0.0, uFlow * 0.55));
  float ripple = noise(vUv * 5.0 + vec2(uFlow * 0.4, 3.0));
  vec2 slope = (field.ba - 0.5) * 2.0;
  float height = field.g;

  float t = vUv.y * 1.05 - vUv.x * 0.55;
  t += slope.y * 0.42 - slope.x * 0.30;
  t += swell * 0.42 + ripple * (0.05 + 0.10 * uStir);
  t += dot(uLight, vec2(-0.10, 0.16)) + uFlow * 0.10;

  float split = 0.010 + 0.050 * (1.0 - height);
  vec3 lit = vec3(room(t - split), room(t), room(t + split));

  vec3 shade = vec3(0.075, 0.05, 0.20);             // the darks take the colour of the page
  vec3 colour = mix(shade, vec3(1.0), lit);
  float rim = smoothstep(7.0, 0.0, edge);
  colour = mix(colour, vec3(0.93, 0.92, 1.0), rim * 0.35);

  gl_FragColor = vec4(colour * cover, cover);
}`;
