import type { Floor, Point, Project } from '$lib/models/types';
import { orderedFloors } from './floors';
import { readLinks } from './buildingLinks';
import { readTerrain } from './terrain';
import { readGardenAreas } from './gardenAreaModel';

/**
 * The whole plot (#203): a project may hold several buildings (house, carport, outbuilding), each
 * with its own floors, and the plot boundary. Shaped like the IFC tree Site → Building → Storey.
 * Floors stay one flat list; `Floor.buildingId` says which building a floor belongs to. Projects
 * without `buildings` are one building, as before.
 */
export interface Building {
  id: string;
  name: string;
  /** The IFC class, for hosts that keep the plot as IFC/IFCX. Only `IfcBuilding` for now. */
  ifcClass?: 'IfcBuilding';
  /** A locked building can be seen and switched to, but not changed. */
  locked?: boolean;
  /** A link building (bridge, covered walkway) joins these two buildings (#204). */
  links?: [string, string];
}

export interface Site {
  id: string;
  name?: string;
  /** The plot boundary on the plan, in cm. */
  boundary: Point[];
  /** Height of the plan's zero in metres above sea level; only passed through. */
  referenceHeight?: number;
  /** Fields of later stages (terrain, items, links) and of hosts are kept as they are. */
  [key: string]: unknown;
}

/** The building a floor belongs to, when the project lists buildings. */
export function floorBuildingId(floor: Pick<Floor, 'buildingId'>): string {
  return floor.buildingId ?? '';
}

/** The floors of the building `floorId` belongs to: stairs, slabs and storey order stay inside a building. */
export function sameBuildingFloors(floors: Floor[], floorId: string): Floor[] {
  const floor = floors.find(f => f.id === floorId);
  if (!floor) return floors;
  const key = floorBuildingId(floor);
  return floors.some(f => floorBuildingId(f) !== key) ? floors.filter(f => floorBuildingId(f) === key) : floors;
}

/** True when the project shows more than one building, or the plot as a level of its own. */
export function hasSeveralBuildings(project: Pick<Project, 'buildings' | 'site'> | null | undefined): boolean {
  return (project?.buildings?.length ?? 0) > 1 || (!!project?.site && !!project.buildings?.length);
}

/**
 * The plot itself is a floor of its own (#204): `buildingId` is the site's id. Garden walls, paved
 * areas, lamps, trees and pipes in the ground lie on it, also beyond the boundary (the street).
 */
export function siteFloor(project: Project | null | undefined): Floor | undefined {
  const id = project?.site?.id;
  return id ? project!.floors.find(f => f.buildingId === id) : undefined;
}

/** Whether the plot is being edited rather than a building. */
export function onSite(project: Project | null | undefined): boolean {
  const id = project?.site?.id;
  return !!id && project!.floors.find(f => f.id === project!.activeFloorId)?.buildingId === id;
}

/** What the active floor belongs to: a building's id, the site's id, or undefined in a plan of one building. */
export function activeKey(project: Project | null | undefined): string | undefined {
  return project?.floors.find(f => f.id === project.activeFloorId)?.buildingId;
}

/** The building being edited: the one the active floor belongs to; none while the plot is edited. */
export function activeBuilding(project: Project | null | undefined): Building | undefined {
  if (!project?.buildings?.length || onSite(project)) return undefined;
  const floor = project.floors.find(f => f.id === project.activeFloorId);
  return project.buildings.find(b => b.id === floor?.buildingId) ?? project.buildings[0];
}

/** The floors of the building being edited, or all floors in a project of one building. */
export function activeBuildingFloors(project: Project | null | undefined): Floor[] {
  if (!project) return [];
  return sameBuildingFloors(project.floors, project.activeFloorId);
}

/** Whether the active floor belongs to a locked building. */
export function activeBuildingLocked(project: Project | null | undefined): boolean {
  return activeBuilding(project)?.locked === true;
}

/**
 * The floor of another building to show beside the active floor in the plan: the one on the same
 * level, else the highest one below it (a carport's ground floor beside the house's first floor),
 * else its lowest.
 */
export function contextFloor(floors: Floor[], level: number): Floor | undefined {
  const ordered = orderedFloors(floors);
  return (ordered.filter(entry => entry.level <= level).at(-1) ?? ordered[0])?.floor;
}

/**
 * The other buildings with the floor of each that shows beside the active floor in the plan, and the
 * plot's own floor (with an empty name) while a building is edited.
 */
export function otherBuildingFloors(project: Project | null | undefined): { building: Pick<Building, 'id' | 'name'>; floor: Floor }[] {
  const key = activeKey(project);
  if (!project?.buildings?.length || key === undefined) return [];
  const level = onSite(project) ? 0 : project.floors.find(f => f.id === project.activeFloorId)?.level ?? 0;
  const ground = siteFloor(project);
  const site = ground && key !== project.site!.id ? [{ building: { id: project.site!.id, name: '' }, floor: ground }] : [];
  return [...site, ...project.buildings.filter(b => b.id !== key).flatMap(building => {
    const floor = contextFloor(project.floors.filter(f => f.buildingId === building.id), level);
    return floor ? [{ building, floor }] : [];
  })];
}

/** All floors of the other buildings (and the plot's floor while a building is edited), for 3D. */
export function otherBuildingsAllFloors(project: Project | null | undefined): Floor[] {
  const key = activeKey(project);
  if (!project?.buildings?.length || key === undefined) return [];
  return project.floors.filter(f => f.buildingId !== undefined && f.buildingId !== key);
}

/** The floor to open when switching to `buildingId`: the same level as now, else the ground floor, else the lowest. */
export function floorForBuilding(project: Project, buildingId: string): Floor | undefined {
  const floors = orderedFloors(project.floors.filter(f => f.buildingId === buildingId));
  const level = project.floors.find(f => f.id === project.activeFloorId)?.level ?? 0;
  return (floors.find(e => e.level === level) ?? floors.find(e => e.level === 0) ?? floors[0])?.floor;
}

/**
 * Checks `buildings`, `activeBuildingId` and `site` of a project read from a file or a host, and
 * puts every floor without a known building into the first one. Unknown fields stay as they are.
 */
export function readBuildings(project: Record<string, any>, fail: (path: string, reason: string) => never) {
  const text = (value: unknown, path: string) => { if (typeof value !== 'string' || !value.trim()) fail(path, 'must be nonempty text'); };
  const finite = (value: unknown, path: string) => { if (typeof value !== 'number' || !Number.isFinite(value)) fail(path, 'must be a finite number'); };
  if (project.buildings !== undefined) {
    if (!Array.isArray(project.buildings)) fail('buildings', 'must be an array');
    const seen = new Set<string>();
    project.buildings.forEach((b: any, i: number) => {
      const path = `buildings[${i}]`;
      if (!b || typeof b !== 'object' || Array.isArray(b)) fail(path, 'must be an object');
      text(b.id, `${path}.id`);
      if (seen.has(b.id)) fail(`${path}.id`, 'duplicates another building');
      seen.add(b.id);
      if (typeof b.name !== 'string') fail(`${path}.name`, 'must be text');
      if (b.locked !== undefined && typeof b.locked !== 'boolean') fail(`${path}.locked`, 'must be a boolean');
      if (b.ifcClass !== undefined && b.ifcClass !== 'IfcBuilding') fail(`${path}.ifcClass`, 'has an unsupported value');
    });
    readLinks(project.buildings, fail);
    if (project.buildings.length === 0) delete project.buildings;
  }
  const floors: any[] = Array.isArray(project.floors) ? project.floors : [];
  readSite(project, text, finite, fail);
  const siteId: string | undefined = project.buildings ? project.site?.id : undefined;
  if (siteId && project.buildings.some((b: Building) => b.id === siteId)) fail('site.id', 'duplicates a building');
  // The plot's own floor (#204): one at most; it belongs to the site, not to a building.
  if (siteId && floors.filter(f => f.buildingId === siteId).length > 1) fail('floors', 'hold more than one floor of the plot');
  if (project.buildings) {
    const known = new Set<string>([...project.buildings.map((b: Building) => b.id), ...(siteId ? [siteId] : [])]);
    for (const floor of floors) if (!known.has(floor.buildingId)) floor.buildingId = project.buildings[0].id;
    // A building without floors gets none here; the editor shows it once it has one.
    const active = floors.find(f => f.id === project.activeFloorId);
    if (project.activeBuildingId !== undefined && !known.has(project.activeBuildingId)) delete project.activeBuildingId;
    if (active) project.activeBuildingId = active.buildingId;
  } else {
    for (const floor of floors) delete floor.buildingId;
    delete project.activeBuildingId;
  }
}

function readSite(project: Record<string, any>, text: (v: unknown, p: string) => void, finite: (v: unknown, p: string) => void,
  fail: (path: string, reason: string) => never) {
  if (project.site === undefined) return;
  const site = project.site;
  if (!site || typeof site !== 'object' || Array.isArray(site)) fail('site', 'must be an object');
  text(site.id, 'site.id');
  if (site.name !== undefined && typeof site.name !== 'string') fail('site.name', 'must be text');
  if (!Array.isArray(site.boundary)) fail('site.boundary', 'must be an array');
  readGardenAreas(site.areas, fail);
  site.boundary.forEach((p: any, i: number) => {
    if (!p || typeof p !== 'object') fail(`site.boundary[${i}]`, 'must be an object');
    finite(p.x, `site.boundary[${i}].x`); finite(p.y, `site.boundary[${i}].y`);
  });
  if (site.referenceHeight !== undefined) finite(site.referenceHeight, 'site.referenceHeight');
  readTerrain(site, fail);
}
