import * as THREE from 'three';

const material = (color: string, roughness: number, metalness: number) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

/** A box of size [w, h, d] whose bottom centre sits at [x, y, z]. */
function addBox(group: THREE.Group, mat: THREE.Material, [w, h, d]: number[], [x, y, z]: number[]) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y + h / 2, z);
  group.add(mesh);
}

/**
 * The fuse box (catalog `sym_panel`) in 3D: a surface-mounted distribution board, a white
 * housing on the wall with a door, a viewing strip and a latch on its front (+z). Built from
 * the floor up; its elevation lifts it onto the wall.
 */
export function createFuseBox(group: THREE.Group, w: number, d: number, h: number): void {
  const front = Math.min(1.5, d * 0.1);
  addBox(group, material('#f3f4f6', 0.6, 0.05), [w, h, d - front], [0, 0, -front / 2]);
  addBox(group, material('#e5e7eb', 0.5, 0.05), [w * 0.94, h * 0.94, front], [0, h * 0.03, d / 2 - front / 2]);
  addBox(group, material('#1f2937', 0.15, 0.3), [w * 0.8, h * 0.12, 0.3], [0, h * 0.62, d / 2 + 0.15]);
  addBox(group, material('#6b7280', 0.4, 0.4), [Math.max(1, w * 0.04), h * 0.1, 0.8], [w * 0.38, h * 0.42, d / 2 + 0.4]);
}
