import { get } from 'svelte/store';
import type { Point, Project } from '$lib/models/types';
import { currentProject, beginUndoGroup, endUndoGroup, selectedTool } from '$lib/stores/project';
import { onSite } from './buildings';
import { boundaryHit, withCorner, withoutCorner } from './boundaryEditing';
import { gardenAreas, type GardenArea, type GardenAreaKind } from './gardenAreaModel';

export * from './gardenAreaModel';

/** Editing garden areas on the plot's level (#243); see gardenAreaModel.ts for what an area is. */

const newId = () => `area-${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2, 12)}`;
const round = (p: Point): Point => ({ x: Math.round(p.x), y: Math.round(p.y) });

function setAreas(areas: GardenArea[]) {
  const p = get(currentProject);
  if (!p?.site) return;
  const { areas: _old, ...rest } = p.site;
  p.site = areas.length ? { ...rest, areas } : rest as typeof p.site;
  p.updatedAt = new Date();
  currentProject.set({ ...p });
}

function edit(change: (areas: GardenArea[]) => GardenArea[]) {
  beginUndoGroup();
  setAreas(change(gardenAreas(get(currentProject))));
  endUndoGroup('Edited garden area');
}

/** A new area of `kind`, 4 × 3 m around `at` (or the middle of the plot). Returns its id. */
export function addGardenArea(kind: GardenAreaKind, name: string, at?: Point): string | undefined {
  const p = get(currentProject);
  if (!p?.site) return undefined;
  const boundary = p.site.boundary;
  const centre = at ?? (boundary.length >= 3
    ? { x: boundary.reduce((s, q) => s + q.x, 0) / boundary.length, y: boundary.reduce((s, q) => s + q.y, 0) / boundary.length }
    : { x: 0, y: 0 });
  const c = round(centre), id = newId();
  const points = [{ x: c.x - 200, y: c.y - 150 }, { x: c.x + 200, y: c.y - 150 }, { x: c.x + 200, y: c.y + 150 }, { x: c.x - 200, y: c.y + 150 }];
  edit(areas => [...areas, { id, name, kind, points }]);
  return id;
}

/** Change name, kind or valve of area `id`. An area that stops being a watering zone loses its valve. */
export function updateGardenArea(id: string, change: Partial<Pick<GardenArea, 'name' | 'kind' | 'valveId'>>) {
  edit(areas => areas.map(a => {
    if (a.id !== id) return a;
    const next = { ...a, ...change };
    if (next.kind !== 'watering' || !next.valveId) delete next.valveId;
    return next;
  }));
}

export function removeGardenArea(id: string) {
  edit(areas => areas.filter(a => a.id !== id));
}

let drag: { id: string; index: number } | null = null;

function editable(project: Project | null | undefined): project is Project & { site: NonNullable<Project['site']> } {
  return !!project?.site && onSite(project) && get(selectedTool) === 'select';
}

/** Whether the areas' handles are shown now. */
export function gardenAreasEditable(): boolean {
  return editable(get(currentProject));
}

/** A press on the plan; true when it took hold of an area's corner or side handle. */
export function areaPointerDown(at: Point, zoom: number, clicks: number): boolean {
  const p = get(currentProject);
  if (!editable(p)) return false;
  for (const area of [...gardenAreas(p)].reverse()) {
    const hit = boundaryHit(area.points, at, zoom);
    if (!hit) continue;
    beginUndoGroup();
    if ('corner' in hit && clicks >= 2) {
      setAreas(gardenAreas(p).map(a => (a.id === area.id ? { ...a, points: withoutCorner(a.points, hit.corner) } : a)));
      endUndoGroup('Edited garden area');
      drag = null;
    } else if ('side' in hit) {
      setAreas(gardenAreas(p).map(a => (a.id === area.id ? { ...a, points: withCorner(a.points, hit.side, round(at)) } : a)));
      drag = { id: area.id, index: hit.side + 1 };
    } else drag = { id: area.id, index: hit.corner };
    return true;
  }
  return false;
}

/** A pointer move; true while a corner is being dragged. */
export function areaPointerMove(at: Point): boolean {
  if (!drag) return false;
  const { id, index } = drag;
  setAreas(gardenAreas(get(currentProject)).map(a => (a.id === id ? { ...a, points: a.points.map((q, i) => (i === index ? round(at) : q)) } : a)));
  return true;
}

/** The release; true when it ended a drag. */
export function areaPointerUp(): boolean {
  if (!drag) return false;
  drag = null;
  endUndoGroup('Edited garden area');
  return true;
}
