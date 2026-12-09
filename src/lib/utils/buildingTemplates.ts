import type { Door, Floor, Point, Wall } from '$lib/models/types';
import { offsetFloor } from './roomplanMerge';

/**
 * Small buildings for the plot (#204): a carport, a garage, a garden shed. Each is one ground floor,
 * placed beside what is already there, and then dragged into place on the plot's level.
 */
export type BuildingTemplate = 'empty' | 'carport' | 'garage' | 'shed';
export const BUILDING_TEMPLATES: readonly BuildingTemplate[] = ['empty', 'carport', 'garage', 'shed'];

type Id = () => string;

type BoxSize = { width: number; depth: number; height: number; thickness: number; color: string };

function box(id: Id, { width, depth, height, thickness, color }: BoxSize): Wall[] {
  const corners: Point[] = [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: depth }, { x: 0, y: depth }];
  return corners.map((start, i): Wall => ({ id: id(), start: { ...start }, end: { ...corners[(i + 1) % 4] }, thickness, height, color }));
}

function door(id: Id, wall: Wall, width: number, height: number, type: Door['type']): Door {
  return { id: id(), wallId: wall.id, position: 0.5, width, height, type, swingDirection: 'left', flipSide: false };
}

/** The content of a template's ground floor, with its top-left corner at 0,0 (cm). */
export function templateContent(template: BuildingTemplate, id: Id): Pick<Floor, 'walls' | 'doors' | 'columns'> & Partial<Pick<Floor, 'roof'>> & { wallHeight?: number } {
  if (template === 'carport') {
    // Posts at the corners of a 3 × 5.5 m bay under a flat roof; the roof dialog changes it.
    const posts: Point[] = [{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 550 }, { x: 0, y: 550 }, { x: 0, y: 275 }, { x: 300, y: 275 }];
    return { walls: [], doors: [], columns: posts.map(position => ({ id: id(), position, rotation: 0, shape: 'square', diameter: 12, height: 230, color: '#8b6b4a' })), roof: { shape: 'flat', pitch: 0, overhang: 30, color: '#6b7280' }, wallHeight: 230 };
  }
  if (template === 'garage') {
    const walls = box(id, { width: 300, depth: 600, height: 250, thickness: 24, color: '#e5e7eb' });
    return { walls, doors: [door(id, walls[2], 250, 213, 'garage')], columns: [], wallHeight: 250 };
  }
  if (template === 'shed') {
    const walls = box(id, { width: 250, depth: 200, height: 220, thickness: 10, color: '#a16207' });
    return { walls, doors: [door(id, walls[2], 90, 190, 'single')], columns: [], wallHeight: 220 };
  }
  return { walls: [], doors: [], columns: [] };
}

/** Where a new building goes: 2 m right of everything on the plan, top edges aligned. */
export function placeBeside(floors: Floor[], gap = 200): Point {
  const points = floors.flatMap(f => [...f.walls.flatMap(w => [w.start, w.end]), ...(f.columns ?? []).map(c => c.position)]);
  if (!points.length) return { x: 0, y: 0 };
  return { x: Math.max(...points.map(p => p.x)) + gap, y: Math.min(...points.map(p => p.y)) };
}

/** A floor moved by (dx, dy), its pipes and cables too. Ids stay. */
export function movedFloor(floor: Floor, dx: number, dy: number): Floor {
  const moved = offsetFloor(floor, dx, dy);
  for (const line of moved.serviceLines ?? []) for (const p of line.points) { p.x += dx; p.y += dy; }
  return moved;
}

/** The plan area a building takes on one floor, for picking it up on the plot's level. */
export function floorFootprint(floor: Floor): { minX: number; minY: number; maxX: number; maxY: number } | null {
  const points = [...floor.walls.flatMap(w => [w.start, w.end]), ...(floor.columns ?? []).map(c => c.position)];
  if (!points.length) return null;
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}
