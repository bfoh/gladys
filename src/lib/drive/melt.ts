import { BufferGeometry, Float32BufferAttribute, Mesh, type Group, type Material } from 'three';

type Part = { position: number[]; normal: number[]; uv: number[]; index: number[]; like: Mesh };

/** Joins a group's own meshes into one per material, so a model costs a few draws and not a hundred. */
export function melt(group: Group): void {
  const meshes = group.children.filter((o): o is Mesh => o instanceof Mesh);
  const parts = new Map<Material, Part>();
  for (const mesh of meshes) {
    mesh.updateMatrix();
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrix);
    const { position, normal, uv } = geometry.attributes;
    const source = geometry.index;
    const total = source ? source.count : position.count;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const groups = Array.isArray(mesh.material) ? geometry.groups : [{ start: 0, count: total, materialIndex: 0 }];
    for (const { start, count, materialIndex } of groups) {
      const material = list[materialIndex ?? 0];
      const part = parts.get(material) ?? { position: [], normal: [], uv: [], index: [], like: mesh };
      parts.set(material, part);
      const moved = new Map<number, number>();
      for (let i = start; i < start + count; i += 1) {
        const v = source ? source.getX(i) : i;
        let to = moved.get(v);
        if (to === undefined) {
          to = part.position.length / 3;
          moved.set(v, to);
          part.position.push(position.getX(v), position.getY(v), position.getZ(v));
          part.normal.push(normal.getX(v), normal.getY(v), normal.getZ(v));
          part.uv.push(uv ? uv.getX(v) : 0, uv ? uv.getY(v) : 0);
        }
        part.index.push(to);
      }
    }
    geometry.dispose();
  }
  meshes.forEach((mesh) => {
    mesh.geometry.dispose();
    group.remove(mesh);
  });
  parts.forEach((part, material) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(part.position, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(part.normal, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(part.uv, 2));
    geometry.setIndex(part.index);
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = part.like.castShadow;
    mesh.receiveShadow = part.like.receiveShadow;
    mesh.renderOrder = part.like.renderOrder;
    group.add(mesh);
  });
}
