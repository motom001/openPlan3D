import * as THREE from 'three';

type Point = { x: number; y: number };

/**
 * A roller shutter in front of a window (#232): a curtain on the outside face of the wall,
 * hanging from the top of the opening down by `cover` (0 to 1) of its height. `a` and `b` are
 * the ends of the opening on the wall line, `n` its normal and `inside` the side of the room
 * (1 along `n`, -1 against it); sizes in cm.
 */
export function shutterCurtain(a: Point, b: Point, n: Point, inside: number, wallThickness: number, bottom: number, height: number, cover: number): THREE.Mesh {
  const width = Math.hypot(b.x - a.x, b.y - a.y);
  const drop = height * cover;
  const curtain = new THREE.Mesh(
    new THREE.BoxGeometry(width, drop, 2),
    new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.8, metalness: 0 }),
  );
  const out = -inside * (wallThickness / 2 + 2);
  curtain.position.set((a.x + b.x) / 2 + n.x * out, bottom + height - drop / 2, (a.y + b.y) / 2 + n.y * out);
  curtain.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x);
  curtain.userData.xray = true;
  curtain.castShadow = true;
  return curtain;
}
