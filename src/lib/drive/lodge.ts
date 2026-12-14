import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  Vector2,
  type Material,
} from 'three';
import { KNOT, SCROLL } from '../gate/ornament';
import { melt } from './melt';

export function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** The lodge's own gate, as photographed: two posts with moulded caps and amber lamps, low walls, a black leaf with gold. */
export function createGate() {
  const group = new Group();
  const post = new MeshStandardMaterial({ color: '#5d6470', roughness: 0.9 });
  const wall = new MeshStandardMaterial({ color: '#b3b6b6', roughness: 0.9 });
  const iron = new MeshStandardMaterial({ color: '#17130f', roughness: 0.5, metalness: 0.4 });
  const gold = new MeshStandardMaterial({ color: '#d8ab55', roughness: 0.28, metalness: 1, emissive: '#6b4310', emissiveIntensity: 0.25 });
  const glass = new MeshBasicMaterial({ color: '#e08a22', transparent: true, opacity: 0.74, side: DoubleSide, depthWrite: false });
  const bulb = new MeshBasicMaterial({ color: '#ffe9b8', transparent: true });
  const stone = new MeshStandardMaterial({ color: '#9b8a80', roughness: 1 });
  const brick = new MeshStandardMaterial({ color: '#9c5a45', roughness: 1 });
  const add = (parent: Group, geometry: BufferGeometry, material: Material, x: number, y: number, z: number) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = material !== glass && material !== bulb;
    parent.add(mesh);
    return mesh;
  };
  const moulding = (w: number, d: number, h: number) => {
    // A slab with a half-round edge, like the gateposts' caps.
    const g = new BoxGeometry(w, h, d, 1, 6, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i += 1) {
      const t = (p.getY(i) / h) * 2;
      const out = Math.sqrt(Math.max(0, 1 - t * t)) * h * 0.5;
      p.setX(i, Math.sign(p.getX(i)) * (w / 2 - h * 0.5 + out));
      p.setZ(i, Math.sign(p.getZ(i)) * (d / 2 - h * 0.5 + out));
    }
    g.computeVertexNormals();
    return g;
  };
  add(group, new BoxGeometry(11, 0.16, 1.3), stone, 1.85, 0.08, 0);
  add(group, new BoxGeometry(1.5, 0.05, 2.6), brick, 0, 0.17, 0.5);
  const egg = new LatheGeometry(
    Array.from({ length: 23 }, (_, i) => {
      const t = i / 22;
      return new Vector2(0.25 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.8) + 0.001, t * 0.7);
    }),
    28,
  );
  for (const s of [-1, 1]) {
    add(group, new BoxGeometry(0.62, 2.45, 0.62), post, s * 1.07, 1.35, 0);
    add(group, new BoxGeometry(0.74, 0.22, 0.74), post, s * 1.07, 0.27, 0);
    [0.78, 0.85, 0.92].forEach((w, i) => add(group, moulding(w, w, 0.13), post, s * 1.07, 2.58 + i * 0.125, 0));
    add(group, new CylinderGeometry(0.12, 0.14, 0.07, 20), iron, s * 1.07, 2.94, 0);
    add(group, egg, glass, s * 1.07, 2.96, 0).renderOrder = 6;
    const long = s < 0 ? 1.9 : 5.6;
    add(group, new BoxGeometry(long, 1.45, 0.34), wall, s * (1.38 + long / 2), 0.88, 0);
    [0.44, 0.54].forEach((d, i) => add(group, moulding(long, d, 0.11), post, s * (1.38 + long / 2), 1.65 + i * 0.105, 0));
    // The wall ends in a lower post with the same cap.
    const end = s * (1.38 + long + 0.22);
    add(group, new BoxGeometry(0.5, 1.6, 0.5), post, end, 0.9, 0);
    [0.6, 0.68].forEach((w, i) => add(group, moulding(w, w, 0.12), post, end, 1.74 + i * 0.115, 0));
  }
  const leaf = new Group();
  leaf.position.set(0.75, 0, 0);
  leaf.rotation.y = 0.95;
  add(leaf, new BoxGeometry(1.44, 1.85, 0.06), iron, -0.73, 1.16, 0);
  for (const y of [1.9, 1.74, 1.58]) add(leaf, new CylinderGeometry(0.05, 0.05, 1.34, 10).rotateZ(Math.PI / 2), iron, -0.73, y, 0.03);
  for (const x of [-1.32, -0.93, -0.53, -0.14]) {
    add(leaf, new ConeGeometry(0.05, 0.25, 8), gold, x, 2.28, 0);
    add(leaf, new CylinderGeometry(0.035, 0.035, 0.06, 8), gold, x, 2.12, 0);
  }
  // The gold scrollwork, from the same drawing as the page's bands.
  const scroll = canvasTexture(256, 256, (ctx) => {
    ctx.translate(128, 128);
    ctx.scale(4.4, 4.4);
    ctx.fillStyle = '#e3b65c';
    for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      ctx.save();
      ctx.scale(a, b);
      ctx.fill(new Path2D(SCROLL));
      ctx.restore();
    }
    ctx.fill(new Path2D(KNOT));
  });
  add(leaf, new PlaneGeometry(1.02, 1.02), new MeshBasicMaterial({ map: scroll, transparent: true, depthWrite: false }), -0.76, 1.02, 0.045).castShadow = false;
  melt(leaf);
  melt(group);
  group.add(leaf);
  return { group, glass, bulb, scroll };
}


/** Sheet metal laid in standing seams, a seam every half metre. */
const seams = () => {
  const texture = canvasTexture(64, 4, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 64, 4);
    ctx.fillStyle = '#b9aca4';
    ctx.fillRect(0, 0, 7, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(7, 0, 4, 4);
  });
  texture.wrapS = RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
};

/** A hipped roof on a w × d plan, `rise` high, its sheets running up from the eaves. */
function hipped(w: number, d: number, rise: number): BufferGeometry {
  const [x, z, k] = [w / 2, d / 2, Math.max(0.01, w / 2 - d / 2)];
  const [a, b, c, e] = [[-x, 0, z], [x, 0, z], [x, 0, -z], [-x, 0, -z]];
  const [l, m] = [[-k, rise, 0], [k, rise, 0]];
  const faces: [number[][], 0 | 2][] = [
    [[a, b, m, a, m, l], 0],
    [[c, e, l, c, l, m], 0],
    [[b, c, m], 2],
    [[e, a, l], 2],
  ];
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(faces.flatMap(([points]) => points.flat()), 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(faces.flatMap(([points, axis]) => points.flatMap((p) => [p[axis] / 0.55, 0])), 2));
  geometry.computeVertexNormals();
  return geometry;
}

/** The house behind the gate, after the owner's photograph: two storeys, and the long veranda with its five columns. */
export function createHouse() {
  const group = new Group();
  const wall = new MeshLambertMaterial({ color: '#a9b3bc' });
  const trim = new MeshLambertMaterial({ color: '#66707c' });
  const white = new MeshLambertMaterial({ color: '#f4f1ea' });
  const cream = new MeshLambertMaterial({ color: '#e6d09a', emissive: '#f08a2c', emissiveIntensity: 0 });
  const steel = new MeshLambertMaterial({ color: '#d9dcdc' });
  const metal = seams();
  const roof = new MeshLambertMaterial({ color: '#7d6a5f', map: metal });
  const fascia = new MeshLambertMaterial({ color: '#3a3433' });
  const pane = new MeshBasicMaterial({ color: '#2e3338' });
  const lit = new MeshBasicMaterial({ color: '#2e3338' });
  const add = (geometry: BufferGeometry, material: Material, x: number, y: number, z: number) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = material !== pane && material !== lit;
    group.add(mesh);
  };
  const [W, D, FLOOR, TOP] = [19, 12, 3.2, 6.5];
  const front = D / 2;
  add(new BoxGeometry(W, TOP, D), wall, 0, TOP / 2, 0);
  add(new BoxGeometry(W + 1.7, 0.26, D + 1.7), fascia, 0, TOP + 0.06, 0);
  add(hipped(W + 1.8, D + 1.8, 3.5), roof, 0, TOP + 0.18, 0);
  // The veranda: its back wall is cream, and stands in from the columns.
  const [vw, vd, vx] = [11.4, 2.5, 1.2];
  add(new BoxGeometry(vw - 0.1, TOP - FLOOR - 0.5, 0.08), cream, vx, FLOOR + (TOP - FLOOR - 0.5) / 2, front + 0.05);
  add(new BoxGeometry(vw, 0.34, vd), wall, vx, FLOOR, front + vd / 2);
  add(new BoxGeometry(vw, 0.62, vd), wall, vx, TOP - 0.31, front + vd / 2);
  add(new BoxGeometry(vw + 1.3, 0.26, vd + 1.1), fascia, vx, TOP + 0.06, front + vd / 2 + 0.3);
  add(hipped(vw + 1.4, vd * 2 + 5.4, 2.6), roof, vx, TOP + 0.18, front - 1.15);
  for (let i = 0; i < 5; i += 1) {
    const x = vx - vw / 2 + 0.45 + (i * (vw - 0.9)) / 4;
    const z = front + vd - 0.32;
    for (const [y, tall] of [[0, FLOOR - 0.17], [FLOOR + 0.17, TOP - FLOOR - 0.79]]) {
      add(new CylinderGeometry(0.2, 0.22, tall, 14), trim, x, y + tall / 2, z);
      add(new CylinderGeometry(0.36, 0.22, 0.42, 14), white, x, y + tall - 0.21, z);
    }
    if (i < 4) for (let k = 0; k < 4; k += 1) add(new BoxGeometry((vw - 0.9) / 4 - 0.42, 0.05, 0.05), steel, x + (vw - 0.9) / 8, FLOOR + 0.42 + k * 0.22, z);
  }
  // Gablets on the ridge, each with its small window.
  for (const [x, z] of [[-1.6, 1.1], [2.2, 2.5]]) {
    const gablet = new BufferGeometry();
    const [a, b, t, u] = [[-1.5, 0, 1.2], [1.5, 0, 1.2], [0, 1.15, 1.2], [0, 1.15, -1.4]];
    gablet.setAttribute('position', new Float32BufferAttribute([...a, ...b, ...t, ...b, ...u, ...t, ...a, ...t, ...u], 3));
    gablet.setAttribute('uv', new Float32BufferAttribute(Array<number>(18).fill(0.5), 2));
    gablet.computeVertexNormals();
    add(gablet, roof, x, TOP + 2.75, z);
    add(new BoxGeometry(0.95, 0.4, 0.05), pane, x, TOP + 3.1, z + 1.21);
  }
  const window = (x: number, y: number, z: number, w: number, on: boolean) => {
    add(new BoxGeometry(w + 0.2, 1.5, 0.08), trim, x, y, z);
    for (const s of [-1, 1]) add(new BoxGeometry(w / 2 - 0.06, 1.3, 0.1), on ? lit : pane, x + (s * w) / 4, y, z + 0.02);
  };
  const [up, down] = [FLOOR + 1.75, 1.75];
  window(-7.1, up, front + 0.04, 1.9, true);
  window(8.3, up, front + 0.04, 1.5, true);
  window(-7.1, down, front + 0.04, 1.9, false);
  window(8.3, down, front + 0.04, 1.5, true);
  for (const x of [-2.6, 1, 4.9]) window(x, up, front + 0.1, 1.4, x !== 1);
  for (const x of [-2.6, 4.9]) window(x, down, front + 0.04, 1.4, true);
  add(new BoxGeometry(1.1, 2.3, 0.1), trim, 2.9, FLOOR + 1.35, front + 0.1);
  add(new BoxGeometry(1.3, 2.4, 0.1), trim, 1, 1.2, front + 0.05);
  // Its right-hand side is seen too.
  for (const z of [-3.4, 0, 3.4])
    for (const y of [up, down]) {
      add(new BoxGeometry(0.08, 1.5, 1.5), trim, W / 2 + 0.04, y, z);
      add(new BoxGeometry(0.1, 1.3, 1.3), z === 0 ? pane : lit, W / 2 + 0.06, y, z);
    }
  melt(group);
  return { group, cream, lit, pane, metal };
}
