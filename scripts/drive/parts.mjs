#!/usr/bin/env node
// Hands the two models made in three.js to Blender: the guest's car (car.ts) and the lodge's gate (scripts/gate).
//   node scripts/drive/parts.mjs      (needs esbuild: set ESBUILD to its folder if it is not installed here)
// Writes media-src/drive/parts.json and parts.bin: for each mesh its corner positions and normals, in metres, y up.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const { build } = createRequire(import.meta.url)(process.env.ESBUILD ?? 'esbuild');
mkdirSync(root('media-src/drive'), { recursive: true });
const out = root('media-src/drive/parts.build.mjs');
await build({
  stdin: {
    contents: `export { createCar } from './scripts/drive/car.ts'; export { buildGate, KIND } from './scripts/gate/model.mjs'; export * as THREE from 'three';`,
    resolveDir: root(''),
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'error',
});
const { createCar, buildGate, KIND, THREE } = await import(pathToFileURL(out));

const list = [];
const blobs = [];
let offset = 0;
/** One mesh, as loose triangles in the space of `frame`, split by material. */
function put(owner, mesh, frame, nameOf) {
  mesh.updateWorldMatrix(true, false);
  frame.updateWorldMatrix(true, false);
  const to = new THREE.Matrix4().copy(frame.matrixWorld).invert().multiply(mesh.matrixWorld);
  const turn = new THREE.Matrix3().getNormalMatrix(to);
  const g = mesh.geometry;
  const [pos, nor] = [g.attributes.position, g.attributes.normal];
  const count = g.index ? g.index.count : pos.count;
  const groups = Array.isArray(mesh.material) && g.groups.length ? g.groups : [{ start: 0, count, materialIndex: 0 }];
  for (const part of groups) {
    const data = new Float32Array(part.count * 6);
    const v = new THREE.Vector3();
    for (let i = 0; i < part.count; i += 1) {
      const k = g.index ? g.index.getX(part.start + i) : part.start + i;
      v.fromBufferAttribute(pos, k).applyMatrix4(to).toArray(data, i * 6);
      v.fromBufferAttribute(nor, k).applyMatrix3(turn).normalize().toArray(data, i * 6 + 3);
    }
    const material = Array.isArray(mesh.material) ? mesh.material[part.materialIndex] : mesh.material;
    list.push({ owner, material: nameOf(mesh, material), offset, corners: part.count });
    blobs.push(Buffer.from(data.buffer));
    offset += data.length;
  }
}

const car = createCar();
const hex = (m) => `${m.color.getHexString()}`;
const known = { '5b1226': 'paint', '191416': 'trim', '0d0b0e': 'glass', '151314': 'rubber', d9d2c6: 'alloy', '4a0a12': 'lens', d8d2c0: 'plate', fff4dc: 'lamps', '8f1420': 'tails', '0c0a0b': 'hollow' };
const inWheel = (o) => car.wheels.findIndex((w) => { for (let k = o; k; k = k.parent) if (k === w) return true; return false; });
car.group.traverse((o) => {
  if (!o.isMesh) return;
  const w = inWheel(o);
  put(w < 0 ? 'car' : `wheel${w}`, o, w < 0 ? car.group : car.wheels[w], (_, m) => known[hex(m)] ?? hex(m));
});
const hubs = car.wheels.map((w) => { const m = new THREE.Matrix4(); w.updateWorldMatrix(true, false); return m.copy(w.matrixWorld).toArray(); });

const names = Object.fromEntries(Object.entries(KIND).map(([k, v]) => [v, k]));
const gate = buildGate(() => new THREE.MeshBasicMaterial());
gate.hinge.rotation.y = -0.3;
gate.root.traverse((o) => {
  if (o.isMesh && o.userData.kind !== KIND.floor) put('gate', o, gate.root.parent ?? new THREE.Group(), (m) => names[m.userData.kind]);
});
writeFileSync(root('media-src/drive/parts.bin'), Buffer.concat(blobs));
writeFileSync(root('media-src/drive/parts.json'), JSON.stringify({ hubs, list }));
console.log(list.length, 'parts,', Math.round(offset / 18), 'triangles:', [...new Set(list.map((l) => `${l.owner}/${l.material}`))].join(' '));
