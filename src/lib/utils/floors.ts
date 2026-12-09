import { get } from 'svelte/store';
import { locale, translate, type Locale } from '$lib/i18n';
import { validWallHeight, type Floor, type Project } from '$lib/models/types';

export const DEFAULT_FLOOR_SPACING = 300;
/** Room height a floor has without its own, in cm (as `DEFAULT_ROOM_HEIGHT` in roomHeights.ts). */
const DEFAULT_ROOM_HEIGHT = 280;
/** Between one floor's ceiling and the next floor's surface, in cm: 280 + 20 is the 300 cm default. */
export const CEILING_DEPTH = DEFAULT_FLOOR_SPACING - DEFAULT_ROOM_HEIGHT;

/** The ceiling between a floor and the one below it: the upper floor's own slab thickness, else 20 cm. */
export const ceilingDepthUnder = (floor: Pick<Floor, 'slabThickness'>) =>
  typeof floor.slabThickness === 'number' && Number.isFinite(floor.slabThickness) && floor.slabThickness > 0 ? floor.slabThickness : CEILING_DEPTH;
const roomHeightOf = (floor: Floor) => validWallHeight(floor.wallHeight) && floor.wallHeight > 0 ? floor.wallHeight : DEFAULT_ROOM_HEIGHT;

export function validFloorElevation(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Older project files without a level retain their original array order. */
export function orderedFloors(floors: Floor[]): { floor: Floor; level: number }[] {
  return floors.map((floor, index) => ({ floor, level: Number.isFinite(floor.level) ? floor.level : index }))
    .sort((a, b) => a.level - b.level);
}

/**
 * Each floor's height above the plan's zero, in cm, lowest first. A floor with its own elevation keeps
 * it. Without one it stands on the floor below: that floor's elevation, plus its room height, plus the
 * ceiling between them (this floor's slab thickness, else 20 cm). So a lower room height on one floor brings the floors above, and the stairs that
 * reach them, down with it. With the default room height of 280 cm the floors are 300 cm apart, as
 * they always were. Below ground, a floor without its own elevation hangs under the floor above it;
 * skipped levels count 300 cm each. Floors of different buildings (#203) stand on their own building's
 * floors only, so the whole project's floors can be passed. A floor passed alone has nothing to stand
 * on: pass all floors when one floor's elevation is wanted.
 */
export function floorElevations(floors: Floor[]): { floor: Floor; level: number; elevation: number }[] {
  const elevation = new Map<Floor, number>();
  const buildings = new Map<string, Floor[]>();
  for (const floor of floors) buildings.set(floor.buildingId ?? '', [...buildings.get(floor.buildingId ?? '') ?? [], floor]);
  for (const own of buildings.values()) stackBuilding(orderedFloors(own), elevation);
  return orderedFloors(floors).map(({ floor, level }) => ({ floor, level, elevation: elevation.get(floor)! }));
}

function stackBuilding(ordered: { floor: Floor; level: number }[], elevation: Map<Floor, number>) {
  const own = (floor: Floor) => validFloorElevation(floor.elevation) ? floor.elevation : undefined;
  const ground = ordered.findIndex(entry => entry.level >= 0);
  // Upwards from the ground floor (the lowest at or above level 0).
  for (let i = ground < 0 ? ordered.length : ground; i < ordered.length; i++) {
    const { floor, level } = ordered[i], below = i > ground ? ordered[i - 1] : undefined;
    elevation.set(floor, own(floor) ?? (below
      ? elevation.get(below.floor)! + roomHeightOf(below.floor) + ceilingDepthUnder(floor) + (level - below.level - 1) * DEFAULT_FLOOR_SPACING
      : level * DEFAULT_FLOOR_SPACING));
  }
  // Downwards into the basements.
  for (let i = (ground < 0 ? ordered.length : ground) - 1; i >= 0; i--) {
    const { floor, level } = ordered[i], above = ordered[i + 1];
    elevation.set(floor, own(floor) ?? (above
      ? elevation.get(above.floor)! - roomHeightOf(floor) - ceilingDepthUnder(above.floor) - (above.level - level - 1) * DEFAULT_FLOOR_SPACING
      : level * DEFAULT_FLOOR_SPACING));
  }
}

/** The elevation a floor gets without its own: where it stands on its neighbours (see floorElevations). */
export function defaultFloorElevation(floors: Floor[], floorId: string): number {
  const entry = floorElevations(floors.map(floor => floor.id === floorId ? { ...floor, elevation: undefined } : floor))
    .find(e => e.floor.id === floorId);
  return entry?.elevation ?? 0;
}

export function nextFloorLevel(floors: Floor[]): number {
  return Math.max(-1, ...orderedFloors(floors).map(entry => entry.level)) + 1;
}

/** The level for a new floor under the lowest one: -1 below a ground floor, 0 for an empty plan. */
export function floorLevelBelow(floors: Floor[]): number {
  return Math.min(1, ...orderedFloors(floors).map(entry => entry.level)) - 1;
}

// Japanese, Korean and Chinese count the ground floor as the first: the storey above it is "2階", not "1階".
const GROUND_IS_FIRST: readonly Locale[] = ['ja', 'ko', 'zh'];

/** Ground Floor, Floor 1, Floor 2… above ground; Basement, Basement 2… below, as scanned storeys are named. */
export function floorNameIn(language: Locale, level: number): string {
  if (level === 0) return translate(language, 'floorNames.ground');
  if (level < 0) return level === -1 ? translate(language, 'floorNames.basement') : translate(language, 'floorNames.basementNumber', { number: -level });
  return translate(language, 'floorNames.floor', { number: level + (GROUND_IS_FIRST.includes(language) ? 1 : 0) });
}

/**
 * The name a new floor gets: the one above, in the interface language of that moment. From then on
 * it is the user's own text: changing language renames nothing, and names read from a file stay as they are.
 */
export function defaultFloorName(level: number): string {
  return floorNameIn(get(locale), level);
}

/** Longest floor name the editor accepts. */
export const MAX_FLOOR_NAME_LENGTH = 60;

export function getFloorBelow(project: Project | null): Floor | null {
  if (!project) return null;
  // Only the floors of the same building (#203); in plans of one building every floor has none.
  const building = project.floors.find(f => f.id === project.activeFloorId)?.buildingId;
  const entries = orderedFloors(project.floors.filter(f => f.buildingId === building));
  const active = entries.find(entry => entry.floor.id === project.activeFloorId);
  return active ? entries.filter(entry => entry.level < active.level).at(-1)?.floor ?? null : null;
}
