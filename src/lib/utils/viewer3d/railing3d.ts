// Railings, glass, metal panels and fences on the free edges of balconies and terraces (#337).
// A wall with an `edge` is drawn here instead of as a solid wall; a parapet stays a wall and an
// open edge draws nothing.
import * as THREE from 'three';
import type { Wall } from '$lib/models/types';
import { getWallStartHeight, getWallEndHeight } from '$lib/models/types';

const RAIL = 5; // top rail, cm
const POST = 5; // post width, cm

/** The pieces of one railing along a wall of length `len`, in the wall's own frame: x along the
 *  wall from its start, y up, size in cm. Exported for tests. */
export function railingPieces(edge: Wall['edge'], len: number, height: number): { x: number; y: number; w: number; h: number; d: number; part: 'post' | 'rail' | 'fill' | 'glass' }[] {
  if (!edge || edge === 'open' || edge === 'parapet' || len < 1) return [];
  const pieces: ReturnType<typeof railingPieces> = [];
  const posts = Math.max(1, Math.ceil(len / 120));
  for (let i = 0; i <= posts; i++) {
    const x = Math.min(len - POST / 2, Math.max(POST / 2, (len * i) / posts));
    pieces.push({ x, y: (height - RAIL) / 2, w: POST, h: height - RAIL, d: POST, part: 'post' });
  }
  pieces.push({ x: len / 2, y: height - RAIL / 2, w: len, h: RAIL, d: RAIL + 2, part: 'rail' });
  const fillH = height - RAIL - 10;
  if (edge === 'glass') pieces.push({ x: len / 2, y: 5 + fillH / 2, w: len - POST, h: fillH, d: 1.2, part: 'glass' });
  else if (edge === 'metal') pieces.push({ x: len / 2, y: 5 + fillH / 2, w: len - POST, h: fillH, d: 0.6, part: 'fill' });
  else {
    // Bars 12 cm apart (a child's head must not fit through), or pickets 10 cm wide with gaps.
    const step = edge === 'fence' ? 16 : 12;
    const w = edge === 'fence' ? 10 : 2;
    pieces.push({ x: len / 2, y: 8, w: len, h: 3, d: 3, part: 'rail' });
    for (let x = step; x < len - step / 2; x += step) {
      pieces.push({ x, y: 6 + (height - RAIL - 6) / 2, w, h: height - RAIL - 6, d: edge === 'fence' ? 2 : w, part: 'fill' });
    }
  }
  return pieces;
}

function materials(wall: Wall) {
  const wood = wall.edge === 'fence';
  const color = new THREE.Color(wall.color && wall.color !== '#4b5563' ? wall.color : wood ? '#8b6b4a' : '#4b5563');
  return {
    solid: new THREE.MeshStandardMaterial({ color, roughness: wood ? 0.8 : 0.45, metalness: wood ? 0 : 0.5 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xbfdbfe, roughness: 0.1, transparent: true, opacity: 0.35, depthWrite: false }),
  };
}

/** Adds the railing of `wall` to `group`. True when the wall is an edge drawn here (so no wall body). */
export function buildRailing(wall: Wall, group: THREE.Group, wallMeshMap: Map<THREE.Object3D, string>): boolean {
  if (!wall.edge || wall.edge === 'parapet') return false;
  const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y;
  const len = Math.hypot(dx, dy);
  const height = Math.max(30, Math.min(getWallStartHeight(wall), getWallEndHeight(wall)));
  const pieces = railingPieces(wall.edge, len, height);
  if (pieces.length === 0) return true;
  const mats = materials(wall);
  const railing = new THREE.Group();
  railing.position.set(wall.start.x, 0, wall.start.y);
  railing.rotation.y = -Math.atan2(dy, dx);
  for (const p of pieces) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, p.d), p.part === 'glass' ? mats.glass : mats.solid);
    mesh.position.set(p.x, p.y, 0);
    mesh.castShadow = p.part !== 'glass';
    mesh.userData.wallId = wall.id;
    mesh.userData.xray = true;
    wallMeshMap.set(mesh, wall.id);
    railing.add(mesh);
  }
  group.add(railing);
  return true;
}
