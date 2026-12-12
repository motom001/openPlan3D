import type { Point, Project } from '$lib/models/types';

/**
 * Garden areas on the plot (#243): lawn, beds, terraces, paths, driveways (#336) and watering zones, as outlines on the plot's
 * own level, without walls. A watering zone can name the valve that waters it (a placed item).
 * Corners are dragged like the plot boundary's: drag a corner, drag a side's middle to add one,
 * double-click a corner to remove it. Each change is one undo step.
 */
export const GARDEN_AREA_KINDS = ['lawn', 'bed', 'path', 'watering', 'terrace', 'driveway'] as const;
/** The kinds in the order the plot's tools offer them (#336). */
export const SITE_AREA_KINDS: readonly GardenAreaKind[] = ['lawn', 'bed', 'terrace', 'path', 'driveway', 'watering'];
export type GardenAreaKind = (typeof GARDEN_AREA_KINDS)[number];

export interface GardenArea {
  id: string;
  name: string;
  kind: GardenAreaKind;
  /** Corners on the plan, in cm. */
  points: Point[];
  /** Watering zones: the id of the placed valve or watering controller that waters it. */
  valveId?: string;
}

export const AREA_STYLE: Record<GardenAreaKind, { fill: string; stroke: string; dash: number[] }> = {
  lawn: { fill: 'rgba(74, 222, 128, 0.22)', stroke: '#15803d', dash: [] },
  bed: { fill: 'rgba(161, 98, 7, 0.20)', stroke: '#854d0e', dash: [] },
  path: { fill: 'rgba(168, 162, 158, 0.30)', stroke: '#57534e', dash: [] },
  watering: { fill: 'rgba(59, 130, 246, 0.12)', stroke: '#1d4ed8', dash: [8, 5] },
  terrace: { fill: 'rgba(214, 160, 110, 0.30)', stroke: '#9a3412', dash: [] },
  driveway: { fill: 'rgba(100, 116, 139, 0.30)', stroke: '#334155', dash: [] },
};

/** The garden areas of the plot; none if it has none or they cannot be read. */
export function gardenAreas(project: Pick<Project, 'site'> | null | undefined): GardenArea[] {
  const areas = project?.site?.areas;
  return Array.isArray(areas) ? (areas as GardenArea[]) : [];
}

/** Area in m² of an outline in cm. */
export function areaSquareMetres(points: Point[]): number {
  let sum = 0;
  points.forEach((p, i) => { const q = points[(i + 1) % points.length]; sum += p.x * q.y - q.x * p.y; });
  return Math.abs(sum) / 2 / 10_000;
}

/** Whether `at` lies inside the outline. */
export function insideArea(points: Point[], at: Point): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i], b = points[j];
    if ((a.y > at.y) !== (b.y > at.y) && at.x < ((b.x - a.x) * (at.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Checks `site.areas` read from a file or a host. */
export function readGardenAreas(areas: unknown, fail: (path: string, reason: string) => never): void {
  if (areas === undefined) return;
  if (!Array.isArray(areas)) fail('site.areas', 'must be an array');
  const seen = new Set<string>();
  (areas as unknown[]).forEach((area, i) => {
    const path = `site.areas[${i}]`, a = area as Record<string, unknown>;
    if (!a || typeof a !== 'object' || Array.isArray(a)) fail(path, 'must be an object');
    if (typeof a.id !== 'string' || !a.id || seen.has(a.id)) fail(`${path}.id`, 'must be unique nonempty text');
    seen.add(a.id as string);
    if (typeof a.name !== 'string') fail(`${path}.name`, 'must be text');
    if (!GARDEN_AREA_KINDS.includes(a.kind as GardenAreaKind)) fail(`${path}.kind`, `must be one of ${GARDEN_AREA_KINDS.join(', ')}`);
    if (!Array.isArray(a.points) || a.points.length < 3 || a.points.some(p => !p || typeof p !== 'object' || !Number.isFinite((p as Point).x) || !Number.isFinite((p as Point).y))) fail(`${path}.points`, 'must be at least three points with x and y');
    if (a.valveId !== undefined && (typeof a.valveId !== 'string' || !a.valveId)) fail(`${path}.valveId`, 'must be nonempty text');
  });
}

