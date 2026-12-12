/**
 * Risers (#340): lines that run straight up through floors of one building. A riser is kept on its
 * lowest floor and reaches up to `toFloorId`; every floor in between shows it at the same point.
 * Pure helpers for the plan, the 3D view and project files.
 */
import type { Floor, Point, Project, ServiceRiser } from '$lib/models/types';
import { sameBuildingFloors } from './buildings';
import { orderedFloors } from './floors';
import { SERVICE_LINE_MEDIA, isServiceLineKind, serviceLineColor, serviceLineDiameter, type ServiceLineLayers } from './serviceLines';

/** Where a floor lies on a riser: where it starts, a floor it passes, or where it ends. */
export type RiserRole = 'start' | 'through' | 'end' | 'only';
export interface RiserOnFloor { riser: ServiceRiser; floorId: string; role: RiserRole; outlet?: number }

/** The floors of the riser's building from its lowest to its highest, lowest first. */
export function riserFloors(floors: Floor[], startFloorId: string, riser: Pick<ServiceRiser, 'toFloorId'>): Floor[] {
  const own = orderedFloors(sameBuildingFloors(floors, startFloorId)).map(entry => entry.floor);
  const from = own.findIndex(f => f.id === startFloorId), to = own.findIndex(f => f.id === riser.toFloorId);
  if (from < 0) return [];
  return own.slice(from, Math.max(from, to) + 1);
}

/** The risers seen on a floor: its own and those that pass through it from floors below. */
export function risersOnFloor(project: Pick<Project, 'floors'> | null | undefined, floorId: string): RiserOnFloor[] {
  const out: RiserOnFloor[] = [];
  for (const start of project?.floors ?? []) for (const riser of start.risers ?? []) {
    const floors = riserFloors(project!.floors, start.id, riser), index = floors.findIndex(f => f.id === floorId);
    if (index < 0) continue;
    const role: RiserRole = floors.length === 1 ? 'only' : index === 0 ? 'start' : index === floors.length - 1 ? 'end' : 'through';
    out.push({ riser, floorId: start.id, role, outlet: riser.outlets?.[floorId] });
  }
  return out;
}

/** The floor a riser is kept on. */
export function riserHome(project: Pick<Project, 'floors'> | null | undefined, id: string): Floor | undefined {
  return project?.floors.find(f => f.risers?.some(r => r.id === id));
}

/** The riser whose point is under the pointer on this floor, or null. */
export function hitTestRiser(wp: Point, seen: readonly RiserOnFloor[], layers: ServiceLineLayers, zoom: number): string | null {
  const hit = seen.find(({ riser }) => layers[riser.kind] && Math.hypot(wp.x - riser.position.x, wp.y - riser.position.y) <= Math.max(serviceLineDiameter(riser) / 2, 14 / zoom));
  return hit?.riser.id ?? null;
}

/** A point near a riser on this floor snaps onto it, so a line can start or end there. */
export function snapToRiser(p: Point, seen: readonly RiserOnFloor[], layers: ServiceLineLayers, zoom: number): Point {
  const near = seen.find(({ riser }) => layers[riser.kind] && Math.hypot(p.x - riser.position.x, p.y - riser.position.y) <= 14 / zoom);
  return near ? { x: near.riser.position.x, y: near.riser.position.y } : p;
}

interface PlanView { ctx: CanvasRenderingContext2D; zoom: number; toScreen: (x: number, y: number) => Point }

/**
 * A riser on the plan: a filled circle in its colour with a ring, and an arrow that says where it
 * goes: up from the floor it starts on, down on the floor it ends on, both ways where it passes.
 */
export function drawRisers(view: PlanView, seen: readonly RiserOnFloor[], layers: ServiceLineLayers, selectedId: string | null): void {
  const { ctx, zoom, toScreen } = view;
  for (const { riser, role } of seen) {
    if (!layers[riser.kind]) continue;
    const at = toScreen(riser.position.x, riser.position.y), color = serviceLineColor(riser);
    const r = Math.max(5, (serviceLineDiameter(riser) / 2) * zoom);
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = riser.id === selectedId ? '#2563eb' : '#ffffff';
    ctx.lineWidth = riser.id === selectedId ? 3 : 2;
    ctx.beginPath();
    ctx.arc(at.x, at.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(at.x, at.y, r + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = `bold ${Math.max(10, r + 2)}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const arrow = role === 'start' ? '↑' : role === 'end' ? '↓' : role === 'through' ? '↕' : '';
    if (arrow) ctx.fillText(arrow, at.x + r + 6, at.y);
    ctx.restore();
  }
}

/** Checks the risers of a floor read from a file; the floors they reach are checked once all floors are known. */
export function readRisers(items: unknown, path: string, fail: (path: string, reason: string) => never): void {
  if (!Array.isArray(items)) fail(path, 'must be a list');
  const ids = new Set<string>();
  (items as unknown[]).forEach((item, i) => {
    const at = `${path}[${i}]`, r = item as Record<string, unknown>;
    if (!r || typeof r !== 'object' || Array.isArray(r)) fail(at, 'must be an object');
    if (typeof r.id !== 'string' || !r.id || ids.has(r.id)) fail(`${at}.id`, 'must be a unique text');
    ids.add(r.id as string);
    if (!isServiceLineKind(r.kind)) fail(`${at}.kind`, 'must be a service line kind');
    if (r.medium !== undefined && !SERVICE_LINE_MEDIA.includes(r.medium as never)) fail(`${at}.medium`, `must be one of ${SERVICE_LINE_MEDIA.join(', ')}`);
    const p = r.position as Record<string, unknown> | undefined;
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) fail(`${at}.position`, 'must be a point');
    if (typeof r.toFloorId !== 'string' || !r.toFloorId) fail(`${at}.toFloorId`, 'must be a floor id');
    if (r.diameter !== undefined && !(Number.isFinite(r.diameter) && (r.diameter as number) > 0)) fail(`${at}.diameter`, 'must be a positive number');
    if (r.note !== undefined && typeof r.note !== 'string') fail(`${at}.note`, 'must be text');
    if (r.outlets !== undefined) {
      if (!r.outlets || typeof r.outlets !== 'object' || Array.isArray(r.outlets)) fail(`${at}.outlets`, 'must be an object');
      for (const [floorId, height] of Object.entries(r.outlets as object)) if (!Number.isFinite(height)) fail(`${at}.outlets.${floorId}`, 'must be a height in cm');
    }
  });
}

/**
 * A riser whose top floor is gone (deleted, or in another building) ends on its own floor instead,
 * so a file is never refused for it and the riser stays where it was drawn.
 */
export function repairRiserFloors(floors: Floor[]): void {
  for (const floor of floors) for (const riser of floor.risers ?? []) {
    if (!sameBuildingFloors(floors, floor.id).some(other => other.id === riser.toFloorId)) riser.toFloorId = floor.id;
  }
}
