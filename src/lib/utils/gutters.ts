import * as THREE from 'three';
import { MAX_PITCH, ridgeAxis, roofOuterBox, roofOverhangs, type Roof } from './roof';
import type { FurnitureItem } from '$lib/models/types';

/**
 * Gutters and downpipes (#242). A gutter is a part of the roof, switched on per side of the plan
 * rectangle (`Roof.gutters`), and only hangs where the roof ends low: along the eaves. A downpipe is
 * a catalog item on the plot; `drainsTo` names what it empties into (a rain barrel, a drain …).
 * Hosts that keep IFC map a gutter to IfcPipeSegment GUTTER in a RAINWATER system.
 */
export const GUTTER_SIDES = ['top', 'bottom', 'left', 'right'] as const;
export type GutterSide = (typeof GUTTER_SIDES)[number];
type Box = { minX: number; minY: number; maxX: number; maxY: number };

/** Catalog items a downpipe can empty into. */
export const DRAIN_TARGETS = ['rain_barrel', 'sym_drain', 'pond', 'fountain'] as const;
export const GUTTER_RADIUS = 7;

/** The sides of the plan rectangle where the roof ends at its lowest edge, so a gutter can hang there. */
export function eaveSides(roof: Pick<Roof, 'shape' | 'ridge' | 'fall'>, box: Box): GutterSide[] {
  const along: GutterSide[] = ridgeAxis(roof, box) === 'x' ? ['top', 'bottom'] : ['left', 'right'];
  switch (roof.shape) {
    case 'gable': case 'halfHip': return along;
    // A lean-to rises from its low side (−v): the top of the plan for a ridge along x, the left for y.
    case 'shed': return [roof.fall ?? along[0]];
    // A flat roof with a fall drains to that side (#342).
    case 'flat': return roof.fall ? [roof.fall] : [...GUTTER_SIDES];
    default: return [...GUTTER_SIDES];
  }
}

/** The gutters a roof really has: those switched on at an eave. */
export function roofGutters(roof: Roof, box: Box): GutterSide[] {
  const eaves = eaveSides(roof, box);
  return (roof.gutters as GutterSide[] | undefined ?? []).filter(side => eaves.includes(side));
}

/**
 * Each gutter as a line on the plan with its height above the top of the walls, in cm: along the
 * outer edge of the overhang, where the roof surface ends.
 */
export function gutterLines(roof: Roof, box: Box): { side: GutterSide; from: { x: number; y: number }; to: { x: number; y: number }; z: number }[] {
  const o = roofOverhangs(roof);
  const pitch = roof.shape === 'flat' ? 0 : Math.min(Math.max(roof.pitch, 0), MAX_PITCH);
  // The eave of each side ends lower the further it reaches past the wall (#348).
  const zOf = (side: GutterSide) => (roof.shape === 'flat' ? 0 : -o[side] * Math.tan((pitch * Math.PI) / 180));
  const { minX: x0, maxX: x1, minY: y0, maxY: y1 } = roofOuterBox(roof, box);
  const ends: Record<GutterSide, [number, number, number, number]> = {
    top: [x0, y0, x1, y0], bottom: [x0, y1, x1, y1], left: [x0, y0, x0, y1], right: [x1, y0, x1, y1],
  };
  return roofGutters(roof, box).map(side => {
    const [ax, ay, bx, by] = ends[side];
    return { side, from: { x: ax, y: ay }, to: { x: bx, y: by }, z: zOf(side) };
  });
}

/** The gutters as half-round channels in 3D, `base` cm up (the top of the walls). */
export function gutterMeshes(roof: Roof, box: Box, base: number): THREE.Mesh[] {
  const material = new THREE.MeshStandardMaterial({ color: '#8a8f96', metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide });
  return gutterLines(roof, box).map(({ side, from, to, z }) => {
    const mesh = new THREE.Mesh(gutterGeometry(side, from, to, base + z), material);
    mesh.castShadow = true;
    mesh.userData.gutter = side;
    return mesh;
  });
}

/** A half-round channel below the edge from `from` to `to` at `height`, hanging just outside it. */
function gutterGeometry(side: GutterSide, from: { x: number; y: number }, to: { x: number; y: number }, height: number): THREE.BufferGeometry {
  const r = GUTTER_RADIUS, steps = 8;
  const [ox, oy] = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] }[side];
  // The cross-section: a half circle below the edge, its centre one radius outside the roof.
  const ring = Array.from({ length: steps + 1 }, (_, i) => {
    const a = (Math.PI * i) / steps;
    return { d: r + Math.cos(a) * r, h: -Math.sin(a) * r };
  });
  const positions: number[] = [];
  const at = (end: { x: number; y: number }, p: { d: number; h: number }) => [end.x + ox * p.d, height + p.h, end.y + oy * p.d];
  for (let i = 0; i < steps; i++) {
    const a0 = at(from, ring[i]), a1 = at(from, ring[i + 1]), b0 = at(to, ring[i]), b1 = at(to, ring[i + 1]);
    positions.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Checks `gutters` of a roof read from a file. */
export function readGutters(gutters: unknown, path: string, fail: (path: string, reason: string) => never): void {
  if (gutters === undefined) return;
  if (!Array.isArray(gutters) || gutters.some(side => !GUTTER_SIDES.includes(side)) || new Set(gutters).size !== gutters.length) fail(path, `must list sides from ${GUTTER_SIDES.join(', ')}, each once`);
}

/** Checks `drainsTo` of a furniture item read from a file: the id of an item on the same floor. */
export function readDrainsTo(item: Pick<FurnitureItem, 'drainsTo'>, ids: Set<string>, path: string, fail: (path: string, reason: string) => never): void {
  if (item.drainsTo === undefined) return;
  if (typeof item.drainsTo !== 'string' || !ids.has(item.drainsTo)) fail(path, 'must be the id of an item on the same floor');
}
