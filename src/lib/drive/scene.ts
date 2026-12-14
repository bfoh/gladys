import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  NormalBlending,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  Quaternion,
  Scene,
  ShaderChunk,
  ShaderMaterial,
  ShadowMaterial,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Texture,
  Vector3,
  type Material,
  type WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createCar } from './car';
import { canvasTexture, createGate, createHouse } from './lodge';
import { paperAt, ramp, type Drive, type Path, type Shot, type Town } from './shot';

/**
 * The model town and the drive through it. Everything stands on paper of the page's own colour, and the far
 * edges fade into it, so the drawing has no border. `render(p)` draws any moment of the drive; nothing in
 * here remembers the moment before, so scrolling back plays it backwards exactly.
 */

// The model's edges fade into the paper, over and above the distance. Every fogged material here gets it.
const EDGE = { west: -2250, east: 1350, north: -900, south: 850, soft: 320 };
let edged = false;
function fadeEdges(): void {
  if (edged) return;
  edged = true;
  ShaderChunk.fog_pars_vertex = ShaderChunk.fog_pars_vertex.replace('varying float vFogDepth;', 'varying float vFogDepth;\nvarying vec2 vGround;');
  ShaderChunk.fog_vertex = ShaderChunk.fog_vertex.replace(
    'vFogDepth = - mvPosition.z;',
    `vFogDepth = - mvPosition.z;
    vec4 ground = vec4( transformed, 1.0 );
    #ifdef USE_INSTANCING
      ground = instanceMatrix * ground;
    #endif
    vGround = ( modelMatrix * ground ).xz;`,
  );
  ShaderChunk.fog_pars_fragment = ShaderChunk.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth;\nvarying vec2 vGround;');
  ShaderChunk.fog_fragment = ShaderChunk.fog_fragment.replace(
    'gl_FragColor.rgb = mix(',
    `vec2 into = min( vGround - vec2( ${EDGE.west}.0, ${EDGE.north}.0 ), vec2( ${EDGE.east}.0, ${EDGE.south}.0 ) - vGround );
    fogFactor = max( fogFactor, 1.0 - smoothstep( 0.0, ${EDGE.soft}.0, min( into.x, into.y ) ) );
    gl_FragColor.rgb = mix(`,
  );
}

/** Colours by day, in the last of the light, and by lamplight. */
const TONES = {
  paper: ['#f5efe6', '#965e5f', '#32131c'],
  main: ['#cdb588', '#9c7459', '#7d5a3a'],
  road: ['#9d666d', '#6f3441', '#693343'],
  street: ['#ddcdc1', '#84504f', '#532a36'],
  kerb: ['#ebe0d4', '#8e5859', '#3f1a26'],
  dash: ['#f5efe6', '#e8c9ae', '#b98d6d'],
  wall: ['#fffdf8', '#d6ada4', '#a98a98'],
  tree: ['#ffffff', '#b99a93', '#8d7486'],
  word: ['#fffaf0', '#fbe9d6', '#f3dcc0'],
  pane: ['#8b746c', '#6b4147', '#3c1a25'],
  glow: ['#8b746c', '#e8a15a', '#ffb850'],
} as const;
type Tone = keyof typeof TONES;
const ROOFS = ['#b5a69b', '#a39389', '#c6baab', '#98877f', '#d0c7ba', '#8f7671', '#a67f76'];
const LEAVES = ['#8d9069', '#7c8662', '#9d976c', '#868f6a'];
const HALF = [12, 9, 5.5, 3.5];

const hash = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

/** White, fading out from the middle. */
const glowTexture = () =>
  canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let i = 0; i <= 10; i += 1) {
      const t = i / 10;
      g.addColorStop(t, `rgba(255,255,255,${((1 - t) ** 2.6).toFixed(4)})`);
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });

/** Two flat ribbons with round ends, joined at their corners. */
function ribbons(lines: { points: [number, number][]; half: number }[], y: number): BufferGeometry {
  const position: number[] = [];
  const index: number[] = [];
  for (const { points, half } of lines) {
    const base = position.length / 3;
    points.forEach((p, i) => {
      const a = points[i - 1] ?? p;
      const b = points[i + 1] ?? p;
      const inward = i ? Math.atan2(p[1] - a[1], p[0] - a[0]) : null;
      const outward = i < points.length - 1 ? Math.atan2(b[1] - p[1], b[0] - p[0]) : null;
      const bend = inward !== null && outward !== null ? Math.atan2(Math.sin(outward - inward), Math.cos(outward - inward)) : 0;
      const angle = (inward ?? outward ?? 0) + bend / 2;
      const reach = half / Math.max(0.5, Math.cos(bend / 2));
      const [nx, nz] = [-Math.sin(angle) * reach, Math.cos(angle) * reach];
      position.push(p[0] + nx, y, p[1] + nz, p[0] - nx, y, p[1] - nz);
      if (i) {
        const k = base + i * 2;
        index.push(k - 2, k, k - 1, k - 1, k, k + 1);
      }
    });
    for (const [end, next] of [
      [points[0], points[1]],
      [points[points.length - 1], points[points.length - 2]],
    ]) {
      const back = Math.atan2(end[1] - next[1], end[0] - next[0]);
      const centre = position.length / 3;
      position.push(end[0], y, end[1]);
      const N = 7;
      for (let i = 0; i <= N; i += 1) {
        const a = back - Math.PI / 2 + (i / N) * Math.PI;
        position.push(end[0] + Math.cos(a) * half, y, end[1] + Math.sin(a) * half);
        if (i) index.push(centre, centre + i + 1, centre + i);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  return geometry;
}

/** A strip along the drive from s0 to s1, `side` metres to the right of the car's line, with pictures laid along it. */
function strip(path: Path, s0: number, s1: number, side: number, width: number, y: number): BufferGeometry {
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const N = Math.max(2, Math.round((s1 - s0) / 4));
  for (let i = 0; i <= N; i += 1) {
    const p = path.at(s0 + ((s1 - s0) * i) / N);
    for (const e of [-1, 1]) {
      const d = side + (e * width) / 2;
      position.push(p.x - Math.sin(p.heading) * d, y, p.z + Math.cos(p.heading) * d);
      uv.push(i / N, e < 0 ? 1 : 0);
    }
    if (i) {
      const k = i * 2;
      index.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

/** Walls of a house 1 × 1 × 1, a little darker where they meet the ground. */
function wallGeometry(): BufferGeometry {
  const geometry = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const { position } = geometry.attributes;
  const tint: number[] = [];
  for (let i = 0; i < position.count; i += 1) tint.push(...Array<number>(3).fill(position.getY(i) > 0.5 ? 1 : 0.7));
  geometry.setAttribute('color', new Float32BufferAttribute(tint, 3));
  return geometry;
}
/** A hipped roof over the same plan, standing on y = 0. */
function roofGeometry(): BufferGeometry {
  const [e, k] = [0.56, 0.2];
  const eaves = [[-e, 0, -e], [e, 0, -e], [e, 0, e], [-e, 0, e]];
  const ridge = [[-k, 1, 0], [k, 1, 0]];
  const faces = [
    [eaves[3], eaves[2], ridge[1]], [eaves[3], ridge[1], ridge[0]],
    [eaves[1], eaves[0], ridge[0]], [eaves[1], ridge[0], ridge[1]],
    [eaves[2], eaves[1], ridge[1]],
    [eaves[0], eaves[3], ridge[0]],
  ];
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(faces.flat(2), 3));
  geometry.computeVertexNormals();
  return geometry;
}
/** `n` windows along each long wall, just proud of it. */
function windowGeometry(n: number): BufferGeometry {
  const position: number[] = [];
  const half = 0.22 / n;
  for (const z of [0.506, -0.506])
    for (let i = 0; i < n; i += 1) {
      const x = (i + 0.5) / n - 0.5;
      const [a, b, c, d] = [[x - half, 0.34, z], [x + half, 0.34, z], [x + half, 0.74, z], [x - half, 0.74, z]];
      position.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  return geometry;
}
/** A round-headed tree 1 high and about 0.9 across, shaded from below. */
function treeGeometry(): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const colour: number[] = [];
  const add = (geometry: BufferGeometry, shade: (y: number) => number) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const [p, n] = [g.attributes.position, g.attributes.normal];
    for (let i = 0; i < p.count; i += 1) {
      position.push(p.getX(i), p.getY(i), p.getZ(i));
      normal.push(n.getX(i), n.getY(i), n.getZ(i));
      colour.push(...Array<number>(3).fill(shade(p.getY(i))));
    }
  };
  const blob = (r: number, x: number, y: number, z: number) => {
    const ball = new IcosahedronGeometry(r, 1);
    const { position: p, normal: n } = ball.attributes;
    for (let i = 0; i < p.count; i += 1) {
      const v = new Vector3(p.getX(i), p.getY(i), p.getZ(i)).normalize();
      n.setXYZ(i, v.x, v.y, v.z);
    }
    add(ball.scale(1, 0.86, 1).translate(x, y, z), (h) => 0.6 + 0.45 * Math.min(1, Math.max(0, (h - 0.3) / 0.6)));
  };
  blob(0.36, 0, 0.64, 0);
  blob(0.27, 0.2, 0.5, 0.08);
  add(new CylinderGeometry(0.035, 0.05, 0.4, 5).translate(0, 0.2, 0), () => 0.45);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colour, 3));
  return geometry;
}

type Standing = { x: number; z: number; matrix: Matrix4; colour?: Color };
/** Many copies of one thing, in tiles of the town, so only the tiles in view are drawn. */
function scatter(scene: Scene, geometry: BufferGeometry, material: Material, things: Standing[], shadows: boolean, order = 0): InstancedMesh[] {
  const made: InstancedMesh[] = [];
  const tiles = new Map<string, Standing[]>();
  for (const thing of things) {
    const key = `${Math.floor(thing.x / 800)},${Math.floor(thing.z / 800)}`;
    const tile = tiles.get(key);
    if (tile) tile.push(thing);
    else tiles.set(key, [thing]);
  }
  for (const tile of tiles.values()) {
    const mesh = new InstancedMesh(geometry, material, tile.length);
    tile.forEach((thing, i) => {
      mesh.setMatrixAt(i, thing.matrix);
      if (thing.colour) mesh.setColorAt(i, thing.colour);
    });
    mesh.computeBoundingSphere();
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    mesh.renderOrder = order;
    scene.add(mesh);
    made.push(mesh);
  }
  return made;
}

const GATE = { x: 0, z: -2.5, turn: -0.14, size: 2.5 };
const HOUSE = { x: 5, z: -27, turn: -0.14, size: 1.62 };
/** Where the page hangs the lodge's name: the middle of the gate, above its lamps. */
export const LODGE: [number, number, number] = [HOUSE.x, 19, HOUSE.z];

export type DriveOptions = {
  /** Phones: smaller shadows, fewer trees, and no words beside the scene. */
  light: boolean;
  /** The page's body face, for the names painted on the roads. */
  font: string;
};

export class DriveScene {
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(30, 1, 4, 9000);
  private readonly sun = new DirectionalLight('#fff', 1);
  private readonly sky = new HemisphereLight('#fff', '#e6d3c4', 1);
  private readonly lampLight = new PointLight('#ffb347', 0, 120, 1.1);
  private readonly fog = new Fog('#f5efe6', 100, 1000);
  private readonly toned: { material: { color: Color }; hours: readonly number[][] }[] = [];
  private car!: ReturnType<typeof createCar>;
  private gate!: ReturnType<typeof createGate>;
  private house!: ReturnType<typeof createHouse>;
  private line!: ShaderMaterial;
  private halo!: ShaderMaterial;
  private readonly shade = new ShadowMaterial({ opacity: 0.2, depthWrite: false });
  private contact!: MeshBasicMaterial;
  private beams!: MeshBasicMaterial;
  private underCar!: MeshBasicMaterial;
  private readonly glows: Sprite[] = [];
  private pool!: MeshBasicMaterial;
  private rears!: Sprite;
  private readonly words: MeshBasicMaterial[] = [];
  private woods: InstancedMesh[] = [];
  private readonly owned: { dispose(): void }[] = [];
  private readonly paper = new Color();

  private constructor(
    private readonly renderer: WebGLRenderer,
    private readonly drive: Drive,
  ) {}

  /** In slices, so a phone can go on scrolling while the town is put up. */
  static async create(renderer: WebGLRenderer, town: Town, drive: Drive, options: DriveOptions): Promise<DriveScene> {
    const made = new DriveScene(renderer, drive);
    for (const _ of made.build(town, options)) await new Promise((resolve) => window.setTimeout(resolve, 0));
    // Every shader too, before the first picture is asked for.
    await renderer.compileAsync(made.scene, made.camera);
    return made;
  }

  private *build(town: Town, options: DriveOptions): Generator<void> {
    fadeEdges();
    const { renderer } = this;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.outputColorSpace = SRGBColorSpace;
    const { scene } = this;
    scene.fog = this.fog;
    scene.background = this.paper;
    const pmrem = new PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const environment = pmrem.fromScene(room, 0.05);
    room.dispose();
    pmrem.dispose();
    this.owned.push(environment);
    yield;
    this.car = createCar();
    yield;
    this.gate = createGate();
    this.house = createHouse();
    yield;

    const toned = <M extends Material & { color: Color }>(material: M, tone: Tone): M => {
      // Kept as screen values, so they turn in step with the paper, which the page's own colour must match.
      this.toned.push({ material, hours: TONES[tone].map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)) });
      return material;
    };
    const flat = (geometry: BufferGeometry, material: Material, order = 0) => {
      const mesh = new Mesh(geometry, material);
      mesh.renderOrder = order;
      scene.add(mesh);
      return mesh;
    };

    // ---- Ground and streets ----
    flat(new PlaneGeometry(16000, 16000).rotateX(-Math.PI / 2), toned(new MeshBasicMaterial(), 'paper'));
    const streets = town.streets.map(([kind, ...d]) => {
      const points: [number, number][] = [];
      let [x, z] = [0, 0];
      for (let i = 0; i < d.length; i += 2) {
        x += d[i];
        z += d[i + 1];
        points.push([x / 2, z / 2]);
      }
      return { kind, points };
    });
    flat(ribbons(streets.map((s) => ({ points: s.points, half: HALF[s.kind] + 1.3 })), 0.1), toned(new MeshBasicMaterial(), 'kerb'));
    for (const [kind, tone, y] of [[3, 'street', 0.2], [2, 'street', 0.25], [1, 'road', 0.4], [0, 'main', 0.5]] as const)
      flat(ribbons(streets.filter((s) => s.kind === kind).map((s) => ({ points: s.points, half: HALF[kind] })), y), toned(new MeshBasicMaterial(), tone));
    const dashes: { points: [number, number][]; half: number }[] = [];
    for (const { kind, points } of streets) {
      if (kind > 1) continue;
      for (let i = 1; i < points.length; i += 1) {
        const [a, b] = [points[i - 1], points[i]];
        const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const at = (s: number): [number, number] => [a[0] + ((b[0] - a[0]) * s) / long, a[1] + ((b[1] - a[1]) * s) / long];
        for (let s = 4; s + 5 < long; s += 14) dashes.push({ points: [at(s), at(s + 5)], half: 0.26 });
      }
    }
    flat(ribbons(dashes, 0.6), toned(new MeshBasicMaterial(), 'dash'));
    const catcher = flat(new PlaneGeometry(16000, 16000).rotateX(-Math.PI / 2).translate(0, 0.75, 0), this.shade, 1);
    catcher.receiveShadow = true;

    yield;
    // ---- The names, painted on the road ----
    const paint = (text: string, s: number, side: number, height: number) => {
      const size = 120;
      const font = `650 ${size}px ${options.font}`;
      let width = 0;
      const texture = canvasTexture(2048, 160, (ctx) => {
        ctx.font = font;
        ctx.textBaseline = 'middle';
        if ('letterSpacing' in ctx) ctx.letterSpacing = '6px';
        width = Math.min(2048, ctx.measureText(text).width + 8);
        ctx.fillStyle = '#fff';
        ctx.fillText(text, 4, 84);
      });
      texture.repeat.set(width / 2048, 1);
      texture.anisotropy = 8;
      const long = (height * width) / 160;
      const material = toned(new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }), 'word');
      this.words.push(material);
      this.owned.push(texture);
      flat(strip(this.drive.path, s, s + long, side, height, 0.8), material, 2);
    };
    const [one, two] = this.drive.path.turns;
    // The car keeps 2.6 m right of the middle: the names lie on the other side.
    paint('Ejura–Kumasi Road', 215, -8.4, 7.4);
    paint('Ejura–Kumasi Road', 455, -8.4, 7.4);
    for (const s of [one + 190, one + 520, one + 850]) paint('Dumanafo Road', s, -7, 6.6);

    yield;
    // ---- Houses ----
    const count = town.houses.length / 5;
    const wallMaterial = toned(new MeshLambertMaterial({ vertexColors: true }), 'wall');
    const roofMaterial = toned(new MeshLambertMaterial(), 'wall');
    const [walls, roofs, contacts]: Standing[][] = [[], [], []];
    /** Windows by how many the wall takes, then dark or lit. */
    const panes: Record<number, [Standing[], Standing[]]> = { 2: [[], []], 3: [[], []], 5: [[], []] };
    const soft = canvasTexture(64, 64, (ctx) => {
      ctx.filter = 'none';
      const data = ctx.createImageData(64, 64);
      for (let y = 0; y < 64; y += 1)
        for (let x = 0; x < 64; x += 1) {
          const d = Math.min(x, y, 63 - x, 63 - y) / 14;
          const a = Math.min(1, d);
          data.data.set([255, 255, 255, Math.round(255 * a * a * (3 - 2 * a))], (y * 64 + x) * 4);
        }
      ctx.putImageData(data, 0, 0);
    });
    this.contact = new MeshBasicMaterial({ color: '#5a2c2c', map: soft, transparent: true, opacity: 0.3, depthWrite: false });
    const [q, at, size, up] = [new Quaternion(), new Vector3(), new Vector3(), new Vector3(0, 1, 0)];
    const put = (list: Standing[], y: number, w: number, h: number, d: number, colour?: string, towards?: string, much = 0) => {
      const matrix = new Matrix4().compose(at.setY(y), q, size.set(w, h, d));
      list.push({ x: at.x, z: at.z, matrix, colour: colour ? new Color(colour).lerp(new Color(towards ?? colour), much) : undefined });
    };
    for (let i = 0; i < count; i += 1) {
      const [x, z, w0, d0, a0] = [0, 1, 2, 3, 4].map((k) => town.houses[i * 5 + k]);
      let [w, d, a] = [w0 / 5, d0 / 5, a0 / 100];
      // The ridge runs the long way.
      if (d > w) [w, d, a] = [d, w, a + Math.PI / 2];
      const big = w * d > 320;
      const h = (big ? 4.2 : 3.3) + hash(i) * 1.7;
      q.setFromAxisAngle(up, -a);
      at.set(x / 5, 0, z / 5);
      put(walls, 0.1, w, h, d, '#ffffff', '#e6d2c4', hash(i + 0.3));
      put(contacts, 0.7, w + 7, 1, d + 7);
      put(roofs, 0.1 + h, w, Math.min(3, d * (big ? 0.14 : 0.27)), d, ROOFS[Math.floor(hash(i + 0.7) * ROOFS.length)]);
      const near = Math.hypot(at.x, at.z) < 130;
      put(panes[w < 13.5 ? 2 : w < 22 ? 3 : 5][hash(i + 0.9) < (near ? 0.75 : 0.5) ? 1 : 0], 0.1, w, h, d);
    }
    const dark = toned(new MeshBasicMaterial({ side: DoubleSide }), 'pane');
    const lit = toned(new MeshBasicMaterial({ side: DoubleSide }), 'glow');
    scatter(scene, wallGeometry(), wallMaterial, walls, true);
    scatter(scene, roofGeometry(), roofMaterial, roofs, true);
    scatter(scene, new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.contact, contacts, false, 1);
    for (const [n, [off, on]] of Object.entries(panes)) {
      const geometry = windowGeometry(Number(n));
      scatter(scene, geometry, dark, off, false);
      scatter(scene, geometry, lit, on, false);
    }
    this.owned.push(soft);

    yield;
    // ---- Trees ----
    const trees: Standing[] = [];
    for (let i = 0; i < town.trees.length / 3; i += options.light ? 2 : 1) {
      const [x, z, s] = [0, 1, 2].map((k) => town.trees[i * 3 + k] / 5);
      q.setFromAxisAngle(up, hash(i) * 6.28);
      at.set(x, 0, z);
      put(trees, 0, s, s * (0.85 + hash(i + 0.5) * 0.35), s, LEAVES[Math.floor(hash(i + 0.2) * LEAVES.length)]);
    }
    this.woods = scatter(scene, treeGeometry(), toned(new MeshLambertMaterial({ vertexColors: true }), 'tree'), trees, true);

    yield;
    // ---- The way, a line of amber light ----
    const { x, z, heading } = this.drive.path;
    const centre: number[] = [];
    const normal: number[] = [];
    const along: number[] = [];
    const index: number[] = [];
    x.forEach((_, i) => {
      for (const e of [-1, 1]) {
        centre.push(x[i], 0, z[i]);
        normal.push(-Math.sin(heading[i]) * e, 0, Math.cos(heading[i]) * e);
        along.push(i * 2, e);
      }
      if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    });
    const way = new BufferGeometry();
    way.setAttribute('position', new Float32BufferAttribute(centre, 3));
    way.setAttribute('normal', new Float32BufferAttribute(normal, 3));
    way.setAttribute('along', new Float32BufferAttribute(along, 2));
    way.setIndex(index);
    const stroke = (halo: boolean) =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: halo ? AdditiveBlending : NormalBlending,
        uniforms: {
          uHalf: { value: 1 },
          uHead: { value: 0 },
          uCar: { value: 0 },
          uGap: { value: 10 },
          uNight: { value: 0 },
          uLight: { value: 1 },
        },
        vertexShader: /* glsl */ `
          attribute vec2 along;
          uniform float uHalf;
          varying vec2 vAlong;
          void main() {
            vAlong = along;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * uHalf + vec3(0.0, ${halo ? '0.95' : '1.05'}, 0.0), 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uHalf, uHead, uCar, uGap, uNight, uLight;
          varying vec2 vAlong;
          void main() {
            float s = vAlong.x;
            float e = abs(vAlong.y);
            float drawn = 1.0 - smoothstep(uHead - uHalf, uHead, s);
            ${
              halo
                ? `float a = pow(1.0 - e, 2.4) * (0.5 * uNight) * drawn * mix(0.3, 1.0, step(uCar, s)) * uLight;
            gl_FragColor = vec4(vec3(1.0, 0.56, 0.16) * a, a);`
                : `vec3 ink = mix(vec3(0.85, 0.46, 0.06), vec3(1.0, 0.72, 0.31), uNight);
            // Arrowheads run ahead of the car.
            float v = fract((s + e * uHalf * 1.1 - uCar) / uGap);
            float w = fwidth((s + e * uHalf * 1.1) / uGap);
            float arrow = smoothstep(0.0, w, v) * (1.0 - smoothstep(0.2, 0.2 + w, v)) * step(uCar, s) * (1.0 - smoothstep(0.42, 0.58, e)) * (1.0 - smoothstep(0.3, 0.7, w));
            ink = mix(ink, mix(vec3(1.0, 0.95, 0.86), vec3(1.0), uNight), arrow * 0.85);
            // By day a thin ivory border keeps it clear of the gold road.
            float f = fwidth(vAlong.y);
            ink = mix(ink, vec3(0.99, 0.965, 0.92), smoothstep(0.7 - f, 0.7 + f, e) * (1.0 - uNight));
            float edge = 1.0 - smoothstep(1.0 - fwidth(vAlong.y) * 1.2, 1.0, e);
            gl_FragColor = vec4(ink, edge * drawn * mix(0.3, 1.0, step(uCar, s)) * uLight);`
            }
            #include <colorspace_fragment>
          }
        `,
      });
    this.line = stroke(false);
    this.halo = stroke(true);
    // The line's colours above are written as they should appear: no conversion on the way out.
    for (const material of [this.line, this.halo]) material.fragmentShader = material.fragmentShader.replace('#include <colorspace_fragment>', '');
    for (const [material, order] of [[this.halo, 3], [this.line, 4]] as const) flat(way, material, order).frustumCulled = false;

    // ---- The lodge ----
    this.gate.group.position.set(GATE.x, 0, GATE.z);
    this.gate.group.rotation.y = GATE.turn;
    this.gate.group.scale.setScalar(GATE.size);
    scene.add(this.gate.group);
    this.house.group.position.set(HOUSE.x, 0, HOUSE.z);
    this.house.group.rotation.y = HOUSE.turn;
    this.house.group.scale.setScalar(HOUSE.size);
    scene.add(this.house.group);
    const glow = glowTexture();
    this.owned.push(glow, this.gate.scroll, this.house.metal);
    for (const s of [-1, 1]) {
      const sprite = new Sprite(new SpriteMaterial({ map: glow, color: '#ff8f1f', transparent: true, depthWrite: false, fog: false }));
      const lamp = new Vector3(s * 1.07, 3.25, 0).applyMatrix4(this.matrixOf(this.gate.group));
      sprite.position.copy(lamp);
      sprite.renderOrder = 7;
      const bulb = new Mesh(new IcosahedronGeometry(0.27, 2), this.gate.bulb);
      bulb.position.copy(lamp).y -= 0.15;
      bulb.renderOrder = 8;
      this.glows.push(sprite);
      scene.add(sprite, bulb);
    }
    this.lampLight.position.set(GATE.x, 12, GATE.z + 9);
    scene.add(this.lampLight);
    this.pool = new MeshBasicMaterial({ map: glow, color: '#ff9d3a', transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, fog: false });
    flat(new PlaneGeometry(92, 70).rotateX(-Math.PI / 2).translate(GATE.x, 0.9, GATE.z + 8), this.pool, 2);

    // ---- The car ----
    const { car } = this;
    this.setEnvironment(environment.texture);
    this.underCar = new MeshBasicMaterial({ map: soft, color: '#2a0d14', transparent: true, opacity: 0.5, depthWrite: false, fog: false });
    const under = new Mesh(new PlaneGeometry(5.1, 2.5).rotateX(-Math.PI / 2), this.underCar);
    under.position.y = 0.02;
    under.renderOrder = 5;
    const beam = canvasTexture(256, 128, (ctx) => {
      const data = ctx.createImageData(256, 128);
      for (let j = 0; j < 128; j += 1)
        for (let i = 0; i < 256; i += 1) {
          const [u, v] = [i / 255, (j / 127) * 2 - 1];
          let a = 0;
          for (const c of [-0.16, 0.16]) {
            const spread = 0.1 + 0.62 * u;
            a += Math.exp(-(((v - c * (1 + u)) / spread) ** 2) * 2.6);
          }
          a *= Math.min(1, u * 12) * (1 - u) ** 1.5 * 0.7;
          data.data.set([255, 255, 255, Math.round(255 * Math.min(1, a * Math.min(1, (1 - Math.abs(v)) * 5)))], (j * 256 + i) * 4);
        }
      ctx.putImageData(data, 0, 0);
    });
    this.owned.push(beam);
    this.beams = new MeshBasicMaterial({ map: beam, color: '#ffe2a8', transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, fog: false });
    const beams = new Mesh(new PlaneGeometry(11, 7.4).rotateX(-Math.PI / 2).translate(7.6, 0.05, 0), this.beams);
    beams.renderOrder = 5;
    this.rears = new Sprite(new SpriteMaterial({ map: glow, color: '#ff2a1c', transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, fog: false }));
    this.rears.position.set(-2.4, 0.85, 0);
    this.rears.scale.set(1.4, 1.1, 1);
    this.rears.renderOrder = 6;
    car.group.add(under, beams, this.rears);
    scene.add(car.group);

    // ---- Light ----
    this.sun.castShadow = true;
    const map = options.light ? 1024 : 2048;
    this.sun.shadow.mapSize.set(map, map);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.radius = 2.5;
    scene.add(this.sun, this.sun.target, this.sky);
  }

  /** Only the car and the gate reflect a room; the paper town does not. */
  private setEnvironment(texture: Texture): void {
    this.scene.environment = texture;
  }

  private matrixOf(group: Group): Matrix4 {
    group.updateMatrix();
    return group.matrix;
  }

  render(p: number, width: number, height: number): Shot {
    const shot = this.drive.shot(p, width / height);
    const { camera, sun, sky, car, fog, scene } = this;
    const { range, gold, night, target, eye } = shot;

    camera.aspect = width / height;
    camera.fov = shot.fov;
    camera.near = Math.max(2, range * 0.08);
    camera.far = range * 6 + 600;
    camera.position.set(...eye);
    camera.lookAt(...target);
    camera.setViewOffset(width, height, -(shot.focus[0] - 0.5) * width, -(shot.focus[1] - 0.5) * height, width, height);

    // ---- The hour ----
    for (const { material, hours } of this.toned) {
      const [a, b, t] = night < 0.5 ? [hours[0], hours[1], night * 2] : [hours[1], hours[2], night * 2 - 1];
      material.color.setRGB(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, SRGBColorSpace);
    }
    this.paper.set(paperAt(shot));
    this.toned[0].material.color.copy(this.paper);
    fog.color.copy(this.paper);
    fog.near = range * 1.15;
    fog.far = range * 3.1;
    sun.color.set('#fffaf2').lerp(new Color('#ffc98a'), gold).lerp(new Color('#b9a0c8'), night);
    sun.intensity = 1.62 + 0.4 * gold - 1.5 * night;
    sky.color.set('#ffffff').lerp(new Color('#ffe7cf'), gold).lerp(new Color('#a58bb0'), night);
    sky.groundColor.set('#e3cfc0').lerp(new Color('#5d2c38'), night);
    sky.intensity = 1.42 - 0.22 * gold - 0.42 * night;
    scene.environmentIntensity = 0.75 - 0.4 * night;
    this.shade.color.set('#4a2030').lerp(new Color('#12040a'), night);
    this.shade.opacity = 0.2 + 0.1 * gold + 0.12 * night;
    this.contact.color.set('#5a2c2c').lerp(new Color('#12040a'), night);

    // ---- Sun and shadows, over what the camera sees ----
    const [azimuth, height01] = [-2.35 + 0.5 * gold, 1.05 - 0.5 * gold + 0.28 * night];
    const reach = Math.min(1900, range * 0.62 + 20);
    const toSun = new Vector3(Math.cos(azimuth) * Math.cos(height01), Math.sin(height01), Math.sin(azimuth) * Math.cos(height01));
    const ahead = new Vector3(target[0] - eye[0], 0, target[2] - eye[2]).normalize().multiplyScalar(reach * 0.22);
    const middle = new Vector3(target[0], 0, target[2]).add(ahead);
    sun.target.position.copy(middle);
    sun.position.copy(middle).addScaledVector(toSun, reach * 2.4);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: reach * 0.2, far: reach * 4.6 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = reach / 420;
    // From high up a tree's shadow is a speck, and there are thousands.
    this.woods.forEach((mesh) => (mesh.castShadow = range < 1400));

    // ---- The way ----
    for (const [material, half] of [[this.line, 1 + range / 360], [this.halo, 5 + range / 60]] as const) {
      const u = material.uniforms;
      u.uHalf.value = half;
      u.uHead.value = shot.drawn;
      u.uCar.value = shot.car.travelled;
      u.uGap.value = Math.max(5, range / 11);
      u.uNight.value = night;
      u.uLight.value = 1 - 0.55 * shot.arrive;
    }
    this.words.forEach((word) => (word.opacity = (0.92 - 0.2 * night) * ramp(p, 0.14, 0.2)));

    // ---- The car ----
    const { x, z, heading, size, steer, lean, travelled } = shot.car;
    car.group.position.set(x, 1.1, z);
    car.group.rotation.set(0, -heading, 0);
    car.group.scale.setScalar(size);
    car.group.rotation.order = 'YXZ';
    car.group.rotation.x = lean;
    car.front.forEach((hub) => (hub.rotation.y = -steer));
    car.wheels.forEach((wheel, i) => (wheel.rotation.z = (i % 2 ? 1 : -1) * (travelled / (0.36 * size))));
    const dark = ramp(night, 0, 0.6);
    car.lamps.color.set('#efe6d6').lerp(new Color('#fff6df'), dark);
    car.tails.color.set('#8f1420').lerp(new Color('#ff3a2a'), dark);
    this.beams.opacity = 0.85 * dark;
    (this.rears.material as SpriteMaterial).opacity = 0.5 * dark;
    this.underCar.opacity = 0.42 + 0.2 * night;

    // ---- The lodge's lamps ----
    const beacon = 5 + range * 0.02;
    for (const glow of this.glows) {
      glow.scale.setScalar(beacon * (1 + 0.5 * night));
      const material = glow.material as SpriteMaterial;
      material.blending = night > 0.5 ? AdditiveBlending : NormalBlending;
      material.opacity = 0.35 + 0.2 * night;
    }
    this.gate.glass.color.set('#d98a33').lerp(new Color('#e87a12'), night);
    this.gate.bulb.color.set('#ffe2a6').lerp(new Color('#fff8e6'), night);
    this.house.cream.emissiveIntensity = 0.62 * night;
    this.house.lit.color.set('#3a4046').lerp(new Color('#ffc46a'), night);
    this.house.pane.color.set('#3a4046').lerp(new Color('#2b1620'), night);
    this.pool.opacity = 0.42 * night;
    this.lampLight.intensity = 62 * night;

    this.renderer.render(scene, camera);
    return shot;
  }

  dispose(): void {
    this.scene.traverse((o) => {
      if (o instanceof Mesh || o instanceof Sprite) {
        if (o instanceof Mesh) o.geometry.dispose();
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((material: Material) => material.dispose());
      }
      if (o instanceof InstancedMesh) o.dispose();
    });
    this.sun.shadow.map?.dispose();
    this.owned.forEach((thing) => thing.dispose());
  }
}
