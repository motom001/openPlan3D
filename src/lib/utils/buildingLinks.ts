import type { Floor, Point, Project } from '$lib/models/types';
import type { Building } from './buildings';
import { floorFootprint } from './buildingTemplates';

/**
 * Link buildings (#204): a bridge, a covered walkway or a carport between two buildings is a small
 * building of its own whose `links` name the two buildings it joins. Moving either side changes
 * coordinates only; the link stays.
 */

/** The two buildings a building joins, when it is a link building. */
export function buildingLinks(building: Pick<Building, 'links'> | undefined): [string, string] | undefined {
  const links = building?.links;
  return links && links.length === 2 ? links : undefined;
}

/** The project's buildings with `buildingId` joining `links`, or no longer joining anything. */
export function withLinks(buildings: Building[], buildingId: string, links: [string, string] | undefined): Building[] {
  return buildings.map(b => {
    if (b.id !== buildingId) return b;
    const { links: _old, ...rest } = b;
    return links ? { ...rest, links } : rest;
  });
}

/** After `removedId` is gone, links to it are dropped; the link building itself stays. */
export function withoutLinksTo(buildings: Building[], removedId: string): Building[] {
  return buildings.map(b => (b.links?.includes(removedId) ? withLinks([b], b.id, undefined)[0] : b));
}

/** Whether `links` can join `buildingId` to two other, different buildings of the project. */
export function canLink(buildings: Pick<Building, 'id'>[], buildingId: string, links: [string, string]): boolean {
  const ids = new Set(buildings.map(b => b.id));
  return links[0] !== links[1] && !links.includes(buildingId) && links.every(id => ids.has(id));
}

function middle(floors: Floor[]): Point | undefined {
  const boxes = floors.map(floorFootprint).filter(b => b !== null);
  if (!boxes.length) return undefined;
  const minX = Math.min(...boxes.map(b => b.minX)), maxX = Math.max(...boxes.map(b => b.maxX));
  const minY = Math.min(...boxes.map(b => b.minY)), maxY = Math.max(...boxes.map(b => b.maxY));
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

/** For the plan: from the middle of each link building to the middle of both buildings it joins. */
export function linkLines(project: Pick<Project, 'buildings' | 'floors'> | null | undefined): [Point, Point][] {
  const at = (id: string) => middle(project!.floors.filter(f => f.buildingId === id));
  return (project?.buildings ?? []).flatMap(b => {
    const links = buildingLinks(b), from = links && at(b.id);
    if (!links || !from) return [];
    return links.flatMap(id => { const to = at(id); return to ? [[from, to] as [Point, Point]] : []; });
  });
}

/** Checks `links` of each building read from a file or a host; an unknown building is a mistake. */
export function readLinks(buildings: any[], fail: (path: string, reason: string) => never) {
  buildings.forEach((b, i) => {
    if (b.links === undefined) return;
    const path = `buildings[${i}].links`;
    if (!Array.isArray(b.links) || b.links.length !== 2 || b.links.some((id: unknown) => typeof id !== 'string')) fail(path, 'must be two building ids');
    if (!canLink(buildings, b.id, b.links)) fail(path, 'must name two other buildings of the plot');
  });
}
