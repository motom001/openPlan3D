import { expect, it } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { drawFurnitureIcon } from '$lib/utils/furnitureIcons';
import { getCatalogItem } from '$lib/utils/furnitureCatalog';
import { getModelFile, isModelMirrored } from '$lib/utils/furnitureModelFiles';

/** World positions of every vertex in a bundled GLB, read straight from its buffers. */
function glbVertices(file: string): THREE.Vector3[] {
  const bytes = readFileSync(`static/models/${file}.glb`);
  const jsonLength = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8'));
  const binStart = 20 + jsonLength + 8;
  const out: THREE.Vector3[] = [];
  const visit = (index: number, parent: THREE.Matrix4) => {
    const node = gltf.nodes[index];
    const local = node.matrix ? new THREE.Matrix4().fromArray(node.matrix) : new THREE.Matrix4().compose(
      new THREE.Vector3(...(node.translation ?? [0, 0, 0])), new THREE.Quaternion(...(node.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(node.scale ?? [1, 1, 1])));
    const world = parent.clone().multiply(local);
    if (node.mesh !== undefined) for (const primitive of gltf.meshes[node.mesh].primitives) {
      const accessor = gltf.accessors[primitive.attributes.POSITION];
      const view = gltf.bufferViews[accessor.bufferView];
      const stride = view.byteStride ?? 12;
      const start = binStart + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
      for (let i = 0; i < accessor.count; i++) {
        const at = start + i * stride;
        out.push(new THREE.Vector3(bytes.readFloatLE(at), bytes.readFloatLE(at + 4), bytes.readFloatLE(at + 8)).applyMatrix4(world));
      }
    }
    for (const child of node.children ?? []) visit(child, world);
  };
  for (const root of gltf.scenes[gltf.scene ?? 0].nodes) visit(root, new THREE.Matrix4());
  return out;
}

/** Points of the filled outline the plan draws for a piece, in its own frame (front is +y). */
function planOutline(catalogId: string, w: number, d: number): { x: number; y: number }[] {
  const points: { x: number; y: number }[] = [];
  const record = (x: number, y: number) => { points.push({ x, y }); };
  const ctx = new Proxy({}, {
    get: (_target, key) => key === 'moveTo' || key === 'lineTo' ? record : key === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {},
    set: () => true,
  }) as unknown as CanvasRenderingContext2D;
  drawFurnitureIcon(ctx, catalogId, w, d, '#000000', '#000000');
  return points;
}

/** Which side (-1 left, +1 right, seen from the front) holds the part that reaches furthest forward. */
const frontSide = (points: { x: number; front: number }[]) => {
  const xs = points.map(p => p.x), fronts = points.map(p => p.front);
  const mid = (Math.min(...xs) + Math.max(...xs)) / 2, far = Math.max(...fronts), near = Math.min(...fronts);
  const forward = points.filter(p => p.front > near + (far - near) * 0.8);
  return Math.sign(forward.reduce((sum, p) => sum + p.x - mid, 0));
};

it.each(['corner_sofa', 'sofa_chaise', 'desk_corner'])('%s shows its forward leg on the same side in plan and in 3D', catalogId => {
  const def = getCatalogItem(catalogId)!;
  const plan = frontSide(planOutline(catalogId, def.width, def.depth).map(p => ({ x: p.x, front: p.y })));
  const model = frontSide(glbVertices(getModelFile(catalogId)!).map(v => ({ x: v.x, front: v.z })));
  expect(plan).not.toBe(0);
  expect(model).not.toBe(0);
  expect(isModelMirrored(catalogId) ? -model : model).toBe(plan);
});
