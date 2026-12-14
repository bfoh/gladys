/**
 * Renders the gate: a few hundred samples per picture, each with its own sky direction, lamp position,
 * lens position and scattered rays. Runs in a page opened by render.mjs.
 */
import * as THREE from 'three';
import { BULB_Y, KIND, LEAF, POST, buildGate } from './model.mjs';
import { DEPTH_FRAGMENT, FINISH, FRAGMENT, MEAN, VERTEX } from './light.glsl.mjs';

const RAD = Math.PI / 180;
/** The viewpoint, shared with the page (src/lib/gate/view.ts is written from it). */
export const CAMERA = { azimuth: 17, elevation: 7.5, distance: 9.2, target: [0.06, 1.2, -0.3], height: 3.86, aspect: 1.4 };
const SHADOW = 1408;

/* ---------- A tileable sheet of noise: r grain, g cloud, b blotch, a trowel marks ---------- */
function noiseSheet(size = 1024) {
  const data = new Uint8Array(size * size * 4);
  const layer = (period, seed) => {
    const g = new Float32Array(period * period);
    let s = seed;
    for (let i = 0; i < g.length; i += 1) {
      s = (s * 16807) % 2147483647;
      g[i] = s / 2147483647;
    }
    return (x, y) => {
      const fx = (x / size) * period;
      const fy = (y / size) * period;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      const q = (t) => t * t * t * (t * (t * 6 - 15) + 10);
      const tx = q(fx - ix);
      const ty = q(fy - iy);
      const at = (a, b) => g[((iy + b) % period) * period + ((ix + a) % period)];
      return (at(0, 0) * (1 - tx) + at(1, 0) * tx) * (1 - ty) + (at(0, 1) * (1 - tx) + at(1, 1) * tx) * ty;
    };
  };
  const oct = (from, n, seed, gain = 0.5) => {
    const ls = Array.from({ length: n }, (_, i) => layer(from << i, seed + i * 991));
    let total = 0;
    for (let i = 0, a = 1; i < n; i += 1, a *= gain) total += a;
    return (x, y) => ls.reduce((v, l, i) => v + l(x, y) * Math.pow(gain, i), 0) / total;
  };
  const grain = oct(128, 3, 11, 0.7);
  const cloud = oct(8, 6, 101);
  const blotch = oct(4, 4, 501);
  const warp = oct(6, 3, 901);
  const marks = oct(16, 4, 1301, 0.6);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 4;
      const w = warp(x, y) * 180;
      data[i] = 255 * Math.min(1, Math.max(0, (grain(x, y) - 0.5) * 1.5 + 0.5));
      data[i + 1] = 255 * Math.min(1, Math.max(0, (cloud(x, y) - 0.5) * 1.9 + 0.5));
      data[i + 2] = 255 * Math.min(1, Math.max(0, (blotch(x, y) - 0.5) * 2 + 0.5));
      data[i + 3] = 255 * (1 - Math.abs(2 * marks((x + w) % size, (y * 2) % size) - 1));
    }
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/* ---------- Where this sample's light comes from ---------- */

const PHI = [0.7548776662, 0.569840291, 0.8191725134, 0.6710436067, 0.5497004779, 0.8566748838, 0.7338918566, 0.6287067210];
const seq = (n, k) => (0.5 + n * PHI[k]) % 1;
const sun = new THREE.Vector3(-0.55, 0.62, 0.56).normalize();
const porch = new THREE.Vector3(-0.42, 0.40, 0.82).normalize();
const house = new THREE.Vector3(0.2, 0.36, -0.9).normalize();

function skyAt(d, night) {
  const up = Math.max(0, d.y);
  if (!night) {
    const k = Math.pow(up, 0.55);
    return [0.98 + (0.56 - 0.98) * k, 0.98 + (0.68 - 0.98) * k, 1 + (0.9 - 1) * k];
  }
  const k = Math.sqrt(up);
  const l = Math.hypot(d.x, d.z) || 1;
  const warm = Math.exp(-up * 7) * Math.pow(0.5 + 0.5 * ((d.x * -0.93 + d.z * 0.36) / l), 3);
  return [0.1 - 0.06 * k + 0.42 * warm, 0.085 - 0.02 * k + 0.15 * warm, 0.17 + 0.03 * k + 0.06 * warm];
}
const around = (dir, spread, a, b) => {
  const t = new THREE.Vector3(0, 1, 0).cross(dir).normalize();
  const u = new THREE.Vector3().crossVectors(dir, t);
  const r = spread * Math.sqrt(a);
  return dir.clone().addScaledVector(t, r * Math.cos(b * 2 * Math.PI)).addScaledVector(u, r * Math.sin(b * 2 * Math.PI)).normalize();
};

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, preserveDrawingBuffer: true, premultipliedAlpha: false });
  renderer.autoClear = false;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const noise = noiseSheet();
  const depthRT = () => {
    const rt = new THREE.WebGLRenderTarget(SHADOW, SHADOW, { depthTexture: new THREE.DepthTexture(SHADOW, SHADOW, THREE.FloatType) });
    rt.texture.minFilter = rt.texture.magFilter = THREE.NearestFilter;
    return rt;
  };
  const shadows = Array.from({ length: 5 }, depthRT);
  const shared = {
    uNight: { value: 0 }, uRand: { value: new THREE.Vector4() }, uRand2: { value: new THREE.Vector4() }, uSample: { value: 0 }, tNoise: { value: noise },
    uVP: { value: Array.from({ length: 5 }, () => new THREE.Matrix4()) }, uDir: { value: [sun.clone(), sun.clone(), house.clone()] },
    uCol: { value: Array.from({ length: 5 }, () => new THREE.Vector3()) }, uLampAt: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uLamp: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    uLeafInv: { value: new THREE.Matrix4() }, uLeaf: { value: new THREE.Matrix4() }, uGround: { value: new THREE.Vector3(0.03, 0.012, 0.017) }, uFull: { value: 1 }, uPx: { value: 1 },
  };
  shadows.forEach((rt, i) => (shared[`tS${i}`] = { value: rt.depthTexture }));
  const materialFor = (kind) => {
    const m = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: shared, defines: { KIND: kind }, side: kind === KIND.glass || kind === KIND.mesh || kind === KIND.iron || kind === KIND.gold ? THREE.DoubleSide : THREE.FrontSide });
    if (kind === KIND.glass) Object.assign(m, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
    return m;
  };
  /** The compiled copy of a material for this sample: by day or night, and which lights have their turn. */
  const copies = new Map();
  const turn = (paint, night, n) => {
    const step = n % 4;
    const key = `${paint.uuid}${night}${step}`;
    if (!copies.has(key)) {
      const kind = paint.defines.KIND;
      const matt = [KIND.post, KIND.wall, KIND.paver, KIND.slab, KIND.kerb].includes(kind);
      const m = paint.clone();
      m.uniforms = shared;
      m.defines = { KIND: kind, NIGHT: night ? 1 : 0, KEY: night ? step % 2 : 0, LAMP: step >> 1, TLAMP: `tS${2 + (step >> 1)}`, BOUNCE: step % 2 === 0 ? 1 : 0, MIRROR: matt ? (step === 3 ? 4 : 0) : 1 };
      copies.set(key, m);
    }
    return copies.get(key);
  };
  const gate = buildGate(materialFor);
  gate.floor.renderOrder = 0.5;
  const scene = new THREE.Scene();
  scene.add(gate.root);
  // The far side of each glass is drawn before the near side.
  for (const g of gate.glass) {
    g.material.side = THREE.BackSide;
    g.renderOrder = 1;
    const near = g.clone();
    near.material = materialFor(KIND.glass);
    near.material.side = THREE.FrontSide;
    near.renderOrder = 2;
    g.parent.add(near);
  }
  const depthMats = new Map();
  const depthFor = (kind) => {
    if (!depthMats.has(kind)) depthMats.set(kind, new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: DEPTH_FRAGMENT, uniforms: { uKind: { value: kind } }, side: THREE.DoubleSide, colorWrite: false }));
    return depthMats.get(kind);
  };
  const casters = [];
  scene.traverse((o) => {
    if (o.isMesh && ![KIND.glass, KIND.bulb, KIND.floor].includes(o.userData.kind)) casters.push(o);
  });
  const others = [];
  scene.traverse((o) => o.isMesh && !casters.includes(o) && others.push(Object.assign(o, { userData: { ...o.userData, paint: o.material } })));
  const caster = new THREE.Scene();

  const eye = new THREE.PerspectiveCamera();
  const base = new THREE.Vector3();
  const look = new THREE.Vector3(...CAMERA.target);
  {
    const [a, e, d] = [CAMERA.azimuth * RAD, CAMERA.elevation * RAD, CAMERA.distance];
    base.set(look.x - Math.sin(a) * Math.cos(e) * d, look.y + Math.sin(e) * d, look.z + Math.cos(a) * Math.cos(e) * d);
  }
  const halfH = CAMERA.height / 2 / CAMERA.distance;
  const halfW = halfH * CAMERA.aspect;

  /** Aims the lens at a window of the full picture, given as fractions from its top left. */
  function aim(crop, w, h, jx, jy, lensX, lensY, focus) {
    eye.position.copy(base);
    eye.up.set(0, 1, 0);
    eye.lookAt(look);
    eye.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(eye.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(eye.matrixWorld, 1);
    eye.position.addScaledVector(right, lensX).addScaledVector(up, lensY);
    eye.updateMatrixWorld();
    const near = 2;
    const x0 = -halfW + crop[0] * 2 * halfW + ((jx - 0.5) / w) * crop[2] * 2 * halfW;
    const y1 = halfH - crop[1] * 2 * halfH + ((jy - 0.5) / h) * crop[3] * 2 * halfH;
    const [sx, sy] = [lensX / focus, lensY / focus];
    eye.projectionMatrix.makePerspective((x0 - sx) * near, (x0 + crop[2] * 2 * halfW - sx) * near, (y1 - sy) * near, (y1 - crop[3] * 2 * halfH - sy) * near, near, 30);
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
  }

  /** A world point as fractions of the full picture. */
  function place(p) {
    aim([0, 0, 1, 1], 1, 1, 0.5, 0.5, 0, 0, 9);
    eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
    const v = p.clone().project(eye);
    return [v.x * 0.5 + 0.5, 0.5 - v.y * 0.5];
  }

  const cams = Array.from({ length: 5 }, (_, i) => (i === 2 || i === 3 ? new THREE.PerspectiveCamera(146, 1, 0.05, 7) : new THREE.OrthographicCamera(-3.35, 3.35, 3.35, -3.35, 0.1, 14)));
  const middle = new THREE.Vector3(0.05, 1, -0.5);
  function shadow(i, dir, at) {
    const c = cams[i];
    if (at) {
      c.position.copy(at);
      c.up.set(0, 0, -1);
      c.lookAt(at.x, at.y - 1, at.z);
    } else {
      c.position.copy(middle).addScaledVector(dir, 7);
      c.up.set(0, 1, 0);
      if (Math.abs(dir.y) > 0.97) c.up.set(1, 0, 0);
      c.lookAt(middle);
    }
    c.updateMatrixWorld();
    c.matrixWorldInverse.copy(c.matrixWorld).invert();
    c.updateProjectionMatrix();
    shared.uVP.value[i].multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    renderer.setRenderTarget(shadows[i]);
    renderer.clear();
    renderer.render(caster, c);
  }

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
  quad.frustumCulled = false;
  const flat = new THREE.Scene().add(quad);
  const flatCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const VERT2 = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const mean = new THREE.ShaderMaterial({ vertexShader: VERT2, fragmentShader: MEAN, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { tNew: { value: null }, tOld: { value: null }, uN: { value: 1 } } });
  const finish = new THREE.ShaderMaterial({ vertexShader: VERT2, fragmentShader: FINISH, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { tNew: { value: null }, uExposure: { value: 1 }, uNight: shared.uNight, uCrop: { value: new THREE.Vector4() }, uLampPx: { value: [new THREE.Vector2(), new THREE.Vector2()] }, uAspect: { value: CAMERA.aspect } } });

  let targets = [];
  let size = '';

  /** One picture. `crop` is [x, y, w, h] in fractions of the whole view. */
  async function render({ angle = 0, night = false, crop = [0, 0, 1, 1], width = 800, samples = 64, lens = 0.004, focus = null, exposure = null }) {
    const w = Math.round(width);
    const h = Math.round((width * crop[3]) / (crop[2] * CAMERA.aspect));
    if (size !== `${w}x${h}`) {
      targets.forEach((t) => t.dispose());
      const opt = { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
      targets = [new THREE.WebGLRenderTarget(w, h, { ...opt, depthBuffer: true }), new THREE.WebGLRenderTarget(w, h, opt), new THREE.WebGLRenderTarget(w, h, opt)];
      size = `${w}x${h}`;
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
    }
    gate.hinge.rotation.y = -angle * RAD;
    gate.root.updateMatrixWorld(true);
    shared.uLeaf.value.copy(gate.hinge.matrixWorld);
    shared.uLeafInv.value.copy(gate.hinge.matrixWorld).invert();
    shared.uNight.value = night ? 1 : 0;
    shared.uPx.value = (CAMERA.height * CAMERA.aspect * crop[2] * 100) / w;
    const [c0, c1, c4] = [shared.uCol.value[0], shared.uCol.value[1], shared.uCol.value[4]];
    const bulbs = [-1, 1].map((s) => new THREE.Vector3((s * POST.x) / 100, BULB_Y / 100, -POST.w / 200));
    const far = focus ? focus : base.distanceTo(new THREE.Vector3(0, 1.2, 0));
    let [a, b] = [targets[1], targets[2]];
    for (let n = 0; n < samples; n += 1) {
      const d0 = night ? around(porch, 0.3, seq(n, 0), seq(n, 1)) : around(sun, 0.055, seq(n, 0), seq(n, 1));
      const y = seq(n, 2);
      const ph = seq(n, 3) * 2 * Math.PI;
      const r = Math.sqrt(1 - y * y);
      const d1 = new THREE.Vector3(r * Math.cos(ph), y, r * Math.sin(ph));
      const d4 = around(house, 0.14, seq(n, 4), seq(n, 5));
      shared.uDir.value[0].copy(d0);
      shared.uDir.value[1].copy(d1);
      shared.uDir.value[2].copy(d4);
      if (night) {
        c0.set(1.15, 0.66, 0.34).multiplyScalar(1.9);
        c4.set(1.5, 0.78, 0.32).multiplyScalar(2.6);
        shared.uFull.value = 1.2;
      } else {
        c0.set(4.1, 3.75, 3.2);
        c4.set(0, 0, 0);
        shared.uFull.value = 5.2;
      }
      c1.fromArray(skyAt(d1, night)).multiplyScalar(2 * Math.PI * (night ? 1.25 : 0.82));
      bulbs.forEach((p, k) => {
        // The light leaves the bulb and the glowing glass around it, not a point.
        const q = new THREE.Vector3(seq(n, 5 + k) - 0.5, seq(n, 6 - k) - 0.5, seq(n, 7 - k * 3) - 0.5).multiplyScalar(0.15);
        // Every other time it comes from the lit air about the lamp, which is what washes down the post.
        const air = (n >> 2) % 2;
        if (air) q.set(q.x * 9, q.y * 1.5 + 0.06, q.z * 9);
        shared.uLampAt.value[k].copy(p).add(q);
        shared.uLamp.value[k].set(1.0, 0.50, 0.16).multiplyScalar(night ? (air ? 3.4 : 1.1) : 0);
      });
      for (const m of casters) {
        m.userData.paint ??= m.material;
        m.material = depthFor(m.userData.kind);
      }
      caster.add(gate.root);
      gate.glass.forEach((g) => g.parent.children.forEach((c) => (c.visible = c.userData.kind === KIND.socket)));
      gate.floor.visible = false;
      shadow(1, d1);
      if (night) {
        // Two keys and two lamps take turns, each worth double: the mean is the same, the work is not.
        const k = n % 2;
        const l = (n >> 1) % 2;
        if (k) shadow(4, d4);
        else shadow(0, d0);
        c0.multiplyScalar(k ? 0 : 2);
        c4.multiplyScalar(k ? 2 : 0);
        shadow(2 + l, null, shared.uLampAt.value[l]);
        shared.uLamp.value[l].multiplyScalar(2);
        shared.uLamp.value[1 - l].set(0, 0, 0);
      } else shadow(0, d0);
      scene.add(gate.root);
      gate.glass.forEach((g) => g.parent.children.forEach((c) => (c.visible = true)));
      gate.floor.visible = true;
      for (const m of casters) m.material = m.userData.paint;
      // The sphere the mirrored rays look for stays put.
      const lr = lens * Math.sqrt(seq(n, 6));
      const la = seq(n, 7) * 2 * Math.PI;
      aim(crop, w, h, seq(n, 1), seq(n, 4), lr * Math.cos(la), lr * Math.sin(la), far);
      shared.uRand.value.set(seq(n, 0), seq(n, 1), seq(n, 2), seq(n, 3));
      renderer.setRenderTarget(targets[0]);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      // Depth first, so nothing hidden is ever shaded.
      for (const m of casters) m.material = depthFor(m.userData.kind);
      gate.glass.forEach((g) => g.parent.children.forEach((c) => (c.visible = c.userData.kind === KIND.socket)));
      gate.floor.visible = false;
      renderer.render(scene, eye);
      for (const m of casters) m.material = turn(m.userData.paint, night, n);
      for (const m of others) m.material = turn(m.userData.paint, night, n);
      gate.glass.forEach((g) => g.parent.children.forEach((c) => (c.visible = true)));
      gate.floor.visible = true;
      shared.uSample.value = n;
      renderer.render(scene, eye);
      mean.uniforms.tNew.value = targets[0].texture;
      mean.uniforms.tOld.value = a.texture;
      mean.uniforms.uN.value = n + 1;
      quad.material = mean;
      renderer.setRenderTarget(b);
      renderer.render(flat, flatCam);
      [a, b] = [b, a];
      if (n % 4 === 3) {
        renderer.getContext().finish();
        await new Promise((ok) => setTimeout(ok));
      }
    }
    finish.uniforms.tNew.value = a.texture;
    finish.uniforms.uExposure.value = exposure ?? (night ? 2.25 : 1.06);
    finish.uniforms.uCrop.value.set(...crop);
    bulbs.forEach((p, k) => finish.uniforms.uLampPx.value[k].set(...place(p)));
    quad.material = finish;
    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(flat, flatCam);
    return canvas.toDataURL('image/png');
  }

  /** A point on the leaf (u from its free edge, y up from its foot, z proud of its face), as fractions of the view. */
  function placeLeaf(u, y, z, angle) {
    gate.hinge.rotation.y = -angle * RAD;
    gate.root.updateMatrixWorld(true);
    return place(new THREE.Vector3(u - LEAF.w, y, z).applyMatrix4(gate.hinge.matrixWorld));
  }

  return { render, place, placeLeaf, gate };
}
window.gateStage = createStage(document.querySelector('canvas'));
window.THREE = THREE;
