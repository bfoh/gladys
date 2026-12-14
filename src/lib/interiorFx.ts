import {
  CanvasTexture,
  LinearFilter,
  Mesh,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { InteriorFxState } from './interior';

/**
 * The light layer over the interior walkthrough: one full-screen shader on a transparent canvas
 * that sits above the film. It never draws the film itself, so losing it only loses the finish.
 *
 * - a warm bloom as the camera crosses a doorway, swelling out of the frame's own highlights
 *   (the film canvas is copied to a small texture, which also blurs it);
 * - the faintest vignette and fine grain, the grain moving only when the scroll does;
 * - a gold rim on the arch the chapter opens through.
 *
 * Budget: one quad, one 192px texture, no post-processing. Drawn only when asked.
 */
export type InteriorFx = {
  resize(width: number, height: number): void;
  render(state: InteriorFxState, film: HTMLCanvasElement | null): void;
  dispose(): void;
};

const LUMA_W = 192;
const LUMA_H = 108;

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Output is premultiplied: rgb is light added over the film, alpha is how much it darkens it.
const FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D uFilm;
  uniform float uHasFilm;
  uniform vec2 uSize;
  uniform float uBloom;
  uniform float uLens;
  uniform float uSeed;
  uniform float uRim;
  uniform vec3 uArch; // top inset (of height), side inset (of width), corner radius (of width)

  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  // Signed distance to the arch: a rectangle to the bottom edge with a rounded top. Negative inside.
  float arch(vec2 p) {
    float half_w = 0.5 * uSize.x - uArch.y * uSize.x;
    float r = min(uArch.z * uSize.x, half_w);
    float x = abs(p.x - 0.5 * uSize.x);
    float y = p.y - uArch.x * uSize.y;
    float d = max(x - half_w, -y);
    if (y < r && x > half_w - r) d = length(vec2(x - (half_w - r), y - r)) - r;
    return d;
  }

  void main() {
    vec2 px = vec2(vUv.x, 1.0 - vUv.y) * uSize;
    vec2 c = vUv - 0.5;
    vec3 light = vec3(0.0);

    float shade = smoothstep(0.16, 0.6, dot(c, c * vec2(1.0, 1.3))) * 0.08 * uLens;

    // One value per drawn pixel: coarser cells, or a weaker hash, show up as a woven grid on flat walls.
    float n = hash(floor(gl_FragCoord.xy) + mod(uSeed, 512.0) * vec2(17.0, 31.0)) - 0.5;
    float grain = abs(n) * 0.034 * uLens;
    light += step(0.0, n) * grain;
    shade += grain * (1.0 - shade);

    if (uBloom > 0.001) {
      float l = uHasFilm > 0.5 ? dot(texture2D(uFilm, vUv).rgb, vec3(0.299, 0.587, 0.114)) : 0.5;
      float glow = smoothstep(0.35, 0.95, l);
      float veil = 0.25 + 0.5 * (1.0 - smoothstep(0.0, 0.7, length(c * vec2(1.0, 1.3))));
      light += vec3(1.0, 0.86, 0.62) * uBloom * (0.14 * glow + 0.3 * veil);
    }

    if (uRim > 0.001) {
      float d = arch(px);
      float line = 1.0 - smoothstep(0.0, 2.2, abs(d));
      float halo = step(0.0, d) * exp(-d / (0.018 * uSize.x));
      light += vec3(0.86, 0.72, 0.47) * uRim * (0.85 * line + 0.2 * halo);
    }

    gl_FragColor = vec4(light, shade);
  }
`;

export function createInteriorFx(canvas: HTMLCanvasElement): InteriorFx {
  // Ask for the context first: where WebGL is off this throws quietly, instead of three.js
  // logging errors for a layer the page does not need.
  const attributes: WebGLContextAttributes = {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: true,
    powerPreference: 'low-power',
  };
  const context = canvas.getContext('webgl2', attributes) ?? canvas.getContext('webgl', attributes);
  if (!context) throw new Error('WebGL is not available');
  const renderer = new WebGLRenderer({ canvas, context, ...attributes });
  renderer.setClearColor(0x000000, 0);

  const luma = document.createElement('canvas');
  luma.width = LUMA_W;
  luma.height = LUMA_H;
  const lumaCtx = luma.getContext('2d', { alpha: false });
  const texture = new CanvasTexture(luma);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;

  const uniforms = {
    uFilm: { value: texture },
    uHasFilm: { value: 0 },
    uSize: { value: new Vector2(1, 1) },
    uBloom: { value: 0 },
    uLens: { value: 0 },
    uSeed: { value: 0 },
    uRim: { value: 0 },
    uArch: { value: new Vector3(0, 0, 0) },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
  });
  const geometry = new PlaneGeometry(2, 2);
  const scene = new Scene();
  scene.add(new Mesh(geometry, material));
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let width = 0;
  let height = 0;

  return {
    resize(w, h) {
      if (w === width && h === height) return;
      width = w;
      height = h;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
      renderer.setSize(Math.max(1, w), Math.max(1, h), false);
      uniforms.uSize.value.set(Math.max(1, w), Math.max(1, h));
    },
    render(state, film) {
      // The film is only read while a doorway bloom needs its highlights.
      let hasFilm = 0;
      if (state.bloom > 0.001 && film && film.width > 0 && lumaCtx) {
        try {
          lumaCtx.drawImage(film, 0, 0, LUMA_W, LUMA_H);
          texture.needsUpdate = true;
          hasFilm = 1;
        } catch {
          hasFilm = 0;
        }
      }
      uniforms.uHasFilm.value = hasFilm;
      uniforms.uBloom.value = state.bloom;
      uniforms.uLens.value = state.lens;
      uniforms.uSeed.value = state.seed;
      uniforms.uRim.value = state.rim;
      uniforms.uArch.value.set(state.arch.top, state.arch.side, state.arch.radius);
      renderer.render(scene, camera);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      texture.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
