import {
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  DirectionalLight,
  DoubleSide,
  EquirectangularReflectionMapping,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';

/**
 * The decorative gold ribbon: an original, narrow, gently folded band swept
 * along a curve. It is abstract brand art — not the logo, not a traced G and
 * not a model of anything at the property.
 *
 * Budget: one mesh (~3k vertices), one material, two lights, a 64px
 * procedural environment. No downloaded models, textures or post-processing.
 */

const SEGMENTS = 280; // along the length
const HALF_WIDTH = 0.2; // widest half-width of the band
const HALF_THICK = 0.014;
const BEVEL = 0.008;
const RIBBON_HEIGHT = 3.5; // world units the camera must frame vertically

/** Smooth 0→1 step centred on `at`, spread over `span`. */
function fold(t: number, at: number, span: number): number {
  const x = Math.min(1, Math.max(0, (t - (at - span / 2)) / span));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function buildGeometry(): BufferGeometry {
  // Centre line: a slow S that drifts toward and away from the viewer, so
  // perspective and shading change along its length.
  const curve = new CatmullRomCurve3(
    [
      new Vector3(-0.1, 1.72, -0.28),
      new Vector3(0.24, 1.12, 0.22),
      new Vector3(-0.26, 0.4, 0.3),
      new Vector3(0.22, -0.34, -0.3),
      new Vector3(-0.22, -1.04, 0.2),
      new Vector3(0.08, -1.72, -0.05),
    ],
    false,
    'catmullrom',
    0.5,
  );
  const frames = curve.computeFrenetFrames(SEGMENTS, false);
  const points = curve.getSpacedPoints(SEGMENTS);

  // Chamfered rectangle cross-section (8 corners). Shared vertices plus
  // computed normals turn the chamfers into soft bevels.
  const profileFor = (w: number, h: number, b: number): [number, number][] => [
    [w - b, h],
    [w, h - b],
    [w, -(h - b)],
    [w - b, -h],
    [-(w - b), -h],
    [-w, -(h - b)],
    [-w, h - b],
    [-(w - b), h],
  ];
  const RING = 8;

  const positions: number[] = [];
  const indices: number[] = [];
  const side = new Vector3();
  const up = new Vector3();

  for (let i = 0; i <= SEGMENTS; i++) {
    const t = i / SEGMENTS;
    // Two unhurried half-turns: the "folds".
    const twist = 0.35 + Math.PI * fold(t, 0.33, 0.3) + Math.PI * fold(t, 0.7, 0.28);
    // Calligraphic taper toward both ends.
    const taper = Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t))), 0.62);
    const w = Math.max(0.0015, HALF_WIDTH * taper);
    const h = Math.max(0.001, HALF_THICK * Math.min(1, taper * 3));
    const b = Math.min(BEVEL, w * 0.45, h * 0.6);

    const n = frames.normals[i];
    const bn = frames.binormals[i];
    side.copy(bn).multiplyScalar(Math.cos(twist)).addScaledVector(n, -Math.sin(twist));
    up.copy(n).multiplyScalar(Math.cos(twist)).addScaledVector(bn, Math.sin(twist));

    const p = points[i];
    for (const [x, y] of profileFor(w, h, b)) {
      positions.push(p.x + side.x * x + up.x * y, p.y + side.y * x + up.y * y, p.z + side.z * x + up.z * y);
    }

    if (i < SEGMENTS) {
      const a = i * RING;
      const c = (i + 1) * RING;
      for (let j = 0; j < RING; j++) {
        const k = (j + 1) % RING;
        indices.push(a + j, c + j, a + k, a + k, c + j, c + k);
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** A 64×32 gradient "room": warm ivory above, deep wine below, one soft window. */
function buildEnvironment(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 32;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const g = ctx.createLinearGradient(0, 0, 0, 32);
  g.addColorStop(0, '#fffdf8');
  g.addColorStop(0.44, '#efe6d6');
  g.addColorStop(0.6, '#9a8468');
  g.addColorStop(1, '#3d2a2c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 32);
  const win = ctx.createRadialGradient(18, 9, 0, 18, 9, 12);
  win.addColorStop(0, 'rgba(255,255,255,0.95)');
  win.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = win;
  ctx.fillRect(0, 0, 64, 32);
  return c;
}

export type RibbonScene = {
  resize(width: number, height: number): void;
  /** reveal 0–1 draws the band on from the top; turn is rotation in radians. */
  render(reveal: number, turn: number): void;
  dispose(): void;
};

export function createRibbonScene(canvas: HTMLCanvasElement): RibbonScene {
  // Throws when WebGL is unavailable — the caller falls back to the static G.
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = SRGBColorSpace;

  const scene = new Scene();
  const camera = new PerspectiveCamera(26, 1, 0.1, 50);

  const envCanvas = buildEnvironment();
  const envSource = new CanvasTexture(envCanvas);
  envSource.mapping = EquirectangularReflectionMapping;
  envSource.colorSpace = SRGBColorSpace;
  const pmrem = new PMREMGenerator(renderer);
  const envTarget = pmrem.fromEquirectangular(envSource);
  scene.environment = envTarget.texture;
  envSource.dispose();
  pmrem.dispose();

  const geometry = buildGeometry();
  const indexCount = geometry.index ? geometry.index.count : 0;
  const perSegment = indexCount / SEGMENTS;

  const material = new MeshStandardMaterial({
    color: 0xb99a66,
    metalness: 0.78,
    roughness: 0.42,
    envMapIntensity: 1.1,
    side: DoubleSide,
  });
  const mesh = new Mesh(geometry, material);
  const group = new Group();
  group.add(mesh);
  scene.add(group);

  const key = new DirectionalLight(0xfff6ea, 2.2);
  key.position.set(-2.2, 3, 4);
  const rim = new DirectionalLight(0xf3e3c4, 0.9);
  rim.position.set(3, -1, -2);
  scene.add(key, rim, new HemisphereLight(0xf5efe6, 0x32131c, 0.7));

  let lastW = 0;
  let lastH = 0;

  return {
    resize(width, height) {
      if (width < 2 || height < 2) return;
      if (width === lastW && height === lastH) return;
      lastW = width;
      lastH = height;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      // Frame the full height; pull back further if the slot is very narrow.
      const halfFov = (camera.fov * Math.PI) / 360;
      const fitHeight = RIBBON_HEIGHT / 2 / Math.tan(halfFov);
      const fitWidth = (HALF_WIDTH * 2 + 0.75) / 2 / (Math.tan(halfFov) * camera.aspect);
      camera.position.set(0, 0, Math.max(fitHeight, fitWidth) * 1.06);
      camera.updateProjectionMatrix();
    },
    render(reveal, turn) {
      const r = Math.min(1, Math.max(0, reveal));
      geometry.setDrawRange(0, Math.round(r * SEGMENTS) * perSegment);
      group.rotation.set(-0.06 + (1 - r) * 0.05, turn, 0);
      renderer.render(scene, camera);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      envTarget.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
