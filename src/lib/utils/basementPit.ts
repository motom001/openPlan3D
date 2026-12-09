import * as THREE from 'three';
import type { Floor, Point, Project } from '$lib/models/types';
import { activeBuildingFloors } from './buildings';
import { floorElevations } from './floors';
import { floorFootprint } from './buildingTemplates';

/** How far the pit reaches beyond a basement's walls, in cm: room enough to look down along them. */
export const PIT_MARGIN = 60;
/** Brown for the cut earth along the pit's sides. */
export const PIT_EARTH_COLOR = 0x8a6a4a;

/**
 * An open pit dug around the basements shown in 3D: where the plot's ground is cut away so that what
 * stands below ground can be seen from above. In plan coordinates, cm; `bottom` is the elevation of
 * the lowest basement shown, relative to the plan's zero (negative).
 */
export interface BasementPit {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  bottom: number;
}

/**
 * The pit around the floors below ground among `shown`, or null when none of them lies below
 * ground. `all` are the floors their elevations are reckoned from (the active building's).
 */
export function basementPit(all: Floor[], shown: Floor[]): BasementPit | null {
  const ids = new Set(shown.map(floor => floor.id));
  let pit: BasementPit | null = null;
  for (const { floor, elevation } of floorElevations(all)) {
    if (!ids.has(floor.id) || elevation >= 0) continue;
    const box = floorFootprint(floor);
    if (!box) continue;
    pit = pit
      ? { minX: Math.min(pit.minX, box.minX), minY: Math.min(pit.minY, box.minY), maxX: Math.max(pit.maxX, box.maxX), maxY: Math.max(pit.maxY, box.maxY), bottom: Math.min(pit.bottom, elevation) }
      : { ...box, bottom: elevation };
  }
  if (!pit) return null;
  return { minX: pit.minX - PIT_MARGIN, minY: pit.minY - PIT_MARGIN, maxX: pit.maxX + PIT_MARGIN, maxY: pit.maxY + PIT_MARGIN, bottom: pit.bottom };
}

/** A point of the ground: plan x and y, and its height. */
type GroundPoint = { x: number; y: number; h: number };

/** Keeps the part of a convex polygon where `inside` holds for the axis value, cutting edges at `limit`. */
function clipAxis(polygon: GroundPoint[], axis: 'x' | 'y', limit: number, keepBelow: boolean): GroundPoint[] {
  const inside = (p: GroundPoint) => keepBelow ? p[axis] <= limit : p[axis] >= limit;
  const out: GroundPoint[] = [];
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    if (inside(a)) out.push(a);
    if (inside(a) !== inside(b)) {
      const t = (limit - a[axis]) / (b[axis] - a[axis]);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, h: a.h + (b.h - a.h) * t });
    }
  });
  return out;
}

/**
 * The ground's triangles with the pit's rectangle cut out. The rest of each triangle is split into
 * the parts left of, right of, in front of and behind the pit; each is convex and fanned into
 * triangles. Heights are interpolated along the cut edges, so the ground keeps its slope.
 */
export function cutPit(triangles: GroundPoint[][], pit: Pick<BasementPit, 'minX' | 'minY' | 'maxX' | 'maxY'>): GroundPoint[][] {
  const result: GroundPoint[][] = [];
  for (const triangle of triangles) {
    const xs = triangle.map(p => p.x), ys = triangle.map(p => p.y);
    if (Math.max(...xs) <= pit.minX || Math.min(...xs) >= pit.maxX || Math.max(...ys) <= pit.minY || Math.min(...ys) >= pit.maxY) {
      result.push(triangle);
      continue;
    }
    const middle = (part: GroundPoint[]) => clipAxis(clipAxis(part, 'x', pit.minX, false), 'x', pit.maxX, true);
    const parts = [
      clipAxis(triangle, 'x', pit.minX, true),
      clipAxis(triangle, 'x', pit.maxX, false),
      clipAxis(middle(triangle), 'y', pit.minY, true),
      clipAxis(middle(triangle), 'y', pit.maxY, false),
    ];
    for (const part of parts) for (let i = 1; i + 1 < part.length; i++) result.push([part[0], part[i], part[i + 1]]);
  }
  return result.filter(([a, b, c]) => Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) > 1e-6);
}

/** Triangles as a flat geometry in the scene: plan y runs to the scene's +z, the height is the scene's y. */
export function groundGeometry(triangles: GroundPoint[][]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(triangles.flatMap(t => t.flatMap(p => [p.x, p.h, p.y])), 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * The pit's four sides of bare earth, from the lowest basement's floor up to `top`, the ground's
 * height at the house. `base` is the height the scene is drawn from (the active floor's elevation
 * when it is shown alone). Nothing in it can be picked.
 */
export function pitSides(pit: BasementPit, top: number, base: number): THREE.Mesh {
  const low = pit.bottom - base, high = top - base;
  const corners = [{ x: pit.minX, y: pit.minY }, { x: pit.maxX, y: pit.minY }, { x: pit.maxX, y: pit.maxY }, { x: pit.minX, y: pit.maxY }];
  const positions: number[] = [];
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length];
    positions.push(a.x, low, a.y, b.x, low, b.y, b.x, high, b.y, a.x, low, a.y, b.x, high, b.y, a.x, high, a.y);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: PIT_EARTH_COLOR, roughness: 1, side: THREE.DoubleSide }));
  mesh.receiveShadow = true;
  mesh.userData.terrain = true;
  return mesh;
}

/**
 * The pit for the 3D view: dug only while the active floor lies below ground, around it and the
 * basements beneath it that are shown too (all of them when the floors are stacked or the floors
 * below are shown). Over the ground floor or higher the ground stays whole.
 */
export function activePit(project: Project, activeFloor: Floor | undefined, stacked: boolean, belowShown: boolean): BasementPit | null {
  if (!activeFloor) return null;
  const all = activeBuildingFloors(project);
  const entries = floorElevations(all), active = entries.find(entry => entry.floor.id === activeFloor.id);
  if (!active || active.elevation >= 0) return null;
  const shown = stacked || belowShown ? entries.filter(entry => entry.level <= active.level).map(entry => entry.floor) : [activeFloor];
  return basementPit(all, shown);
}

/** The pit's rectangle as an opening for a flat ground ({@link groundWithOpenings}), or none. */
export function pitOpenings(pit: BasementPit | null): Point[][] {
  return pit ? [[{ x: pit.minX, y: pit.minY }, { x: pit.maxX, y: pit.minY }, { x: pit.maxX, y: pit.maxY }, { x: pit.minX, y: pit.maxY }]] : [];
}
