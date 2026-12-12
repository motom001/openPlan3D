import type { Floor } from '$lib/models/types';
import { wallPlanBounds } from './wallPlanGeometry';
import { readGutters } from './gutters';

/**
 * Roofs (#230): a floor may carry a roof on top of its walls, set by a few values instead of drawn.
 * It belongs to a floor, so each building has its own, and a plan without buildings can have one
 * too. Hosts that keep the plot as IFC map it to an IfcRoof in that storey.
 */
export const ROOF_SHAPES = ['gable', 'halfHip', 'hip', 'shed', 'flat', 'pyramid', 'mansard'] as const;
export type RoofShape = (typeof ROOF_SHAPES)[number];

export interface Roof {
  shape: RoofShape;
  /** Pitch in degrees; for a mansard, the steep lower part. Ignored for flat roofs. */
  pitch: number;
  /** Mansard only: the pitch of the upper part, in degrees. */
  upperPitch?: number;
  /** How far the roof reaches past the walls, in cm. */
  overhang?: number;
  /**
   * Gable, lean-to and flat roofs (#348): the overhang on single sides of the plan rectangle, in
   * cm, in place of `overhang` there (eaves and verges set apart). Other shapes use `overhang`.
   */
  overhangs?: Partial<Record<'top' | 'bottom' | 'left' | 'right', number>>;
  /** The direction of the ridge on the plan; by default along the longer side. */
  ridge?: 'x' | 'y';
  /** Colour of the roof covering, as #rrggbb. */
  color?: string;
  /**
   * Flat and lean-to roofs: the side of the plan rectangle the water runs to (#342), shown as an
   * arrow on the plan. A lean-to is low on that side; by default on the top or left.
   */
  fall?: 'top' | 'bottom' | 'left' | 'right';
  /** The sides of the plan rectangle with a gutter along the eave (#242): top, bottom, left, right. */
  gutters?: ('top' | 'bottom' | 'left' | 'right')[];
  /**
   * Where the roof rests on the outer walls, in cm above the floor that carries it: the top of the
   * knee wall of an attic. By default the top of the highest wall, which in an attic is an inner wall
   * and would leave the eaves floating above the knee walls.
   */
  eaveHeight?: number;
  /** Fields of hosts are kept as they are. */
  [key: string]: unknown;
}

export const ROOF_DEFAULTS = { pitch: 35, upperPitch: 25, overhang: 40, color: '#9a3412', flatThickness: 25 } as const;
/** The plan steepness of a roof that would be a wall: pitches are kept below this. */
export const MAX_PITCH = 80;

/** A new roof of `shape` with the usual values. */
export function newRoof(shape: RoofShape): Roof {
  return shape === 'mansard'
    ? { shape, pitch: 70, upperPitch: ROOF_DEFAULTS.upperPitch, overhang: ROOF_DEFAULTS.overhang }
    : { shape, pitch: shape === 'flat' ? 0 : shape === 'shed' ? 15 : ROOF_DEFAULTS.pitch, overhang: ROOF_DEFAULTS.overhang };
}

export type RoofSide = 'top' | 'bottom' | 'left' | 'right';
export const ROOF_SIDES: readonly RoofSide[] = ['top', 'bottom', 'left', 'right'];
/** Shapes whose overhang can differ by side (#348); hipped shapes keep one overhang all round. */
export const SIDED_OVERHANG_SHAPES: readonly RoofShape[] = ['gable', 'shed', 'flat'];

/** The overhang on each side of the plan rectangle, in cm. */
export function roofOverhangs(roof: Pick<Roof, 'shape' | 'overhang' | 'overhangs'>): Record<RoofSide, number> {
  const all = Math.max(0, roof.overhang ?? ROOF_DEFAULTS.overhang);
  const own = SIDED_OVERHANG_SHAPES.includes(roof.shape) ? roof.overhangs ?? {} : {};
  return { top: Math.max(0, own.top ?? all), bottom: Math.max(0, own.bottom ?? all), left: Math.max(0, own.left ?? all), right: Math.max(0, own.right ?? all) };
}

/** The rectangle the roof covers on the plan: the walls' rectangle and the overhang round it. */
export function roofOuterBox(roof: Pick<Roof, 'shape' | 'overhang' | 'overhangs'>, box: { minX: number; minY: number; maxX: number; maxY: number }) {
  const o = roofOverhangs(roof);
  return { minX: box.minX - o.left, minY: box.minY - o.top, maxX: box.maxX + o.right, maxY: box.maxY + o.bottom };
}

/** Pitch in degrees as a slope in percent (rise per run), and back. */
export const pitchToPercent = (degrees: number) => Math.tan((degrees * Math.PI) / 180) * 100;
export const percentToPitch = (percent: number) => (Math.atan(percent / 100) * 180) / Math.PI;
/** The pitch from two heights measured on the slope `run` cm apart across it (#348). */
export const pitchFromHeights = (low: number, high: number, run: number) => (run > 0 ? (Math.atan(Math.abs(high - low) / run) * 180) / Math.PI : 0);

/** Walls lower than this (cm), such as parapets and railings, do not carry the roof. */
export const ROOF_WALL_MIN_HEIGHT = 150;

/**
 * The rectangle the roof covers: the outside of the floor's walls and posts, in plan cm. A carport
 * has posts and no walls, so its roof rests on the posts.
 */
export function roofFootprint(floor: Pick<Floor, 'walls'> & { columns?: Floor['columns']; roof?: Pick<Roof, 'eaveHeight'> }): { minX: number; minY: number; maxX: number; maxY: number } | null {
  const posts = (floor.columns ?? []).map(c => ({ minX: c.position.x - c.diameter / 2, minY: c.position.y - c.diameter / 2, maxX: c.position.x + c.diameter / 2, maxY: c.position.y + c.diameter / 2 }));
  // Parapets, railings and the low walls of a terrace stay under the open sky (#345): only walls
  // that reach up to the roof shape it, unless the floor has no such wall at all.
  // Knee walls under the eaves carry the roof too.
  const least = Math.min(ROOF_WALL_MIN_HEIGHT, floor.roof?.eaveHeight ?? ROOF_WALL_MIN_HEIGHT);
  const tall = floor.walls.filter(w => Math.max(w.height, w.endHeight ?? 0) >= least);
  const boxes = [...(tall.length ? tall : floor.walls).map(wallPlanBounds), ...posts];
  if (!boxes.length) return null;
  return {
    minX: Math.min(...boxes.map(b => b.minX)), minY: Math.min(...boxes.map(b => b.minY)),
    maxX: Math.max(...boxes.map(b => b.maxX)), maxY: Math.max(...boxes.map(b => b.maxY)),
  };
}

/**
 * Where the roof starts, in cm above the floor surface: its eave height when set (an attic's knee
 * walls), else the top of the floor's highest wall or post.
 */
export function roofBaseHeight(floor: Pick<Floor, 'walls' | 'wallHeight'> & { columns?: Floor['columns']; roof?: Pick<Roof, 'eaveHeight'> }): number {
  const eave = floor.roof?.eaveHeight;
  if (typeof eave === 'number' && Number.isFinite(eave) && eave >= 0) return eave;
  return Math.max(0, ...floor.walls.map(w => Math.max(w.height, w.endHeight ?? 0)), ...(floor.columns ?? []).map(c => c.height)) || (floor.wallHeight ?? 280);
}

/** The ridge direction in use: as set, or along the longer side of the footprint. */
export function ridgeAxis(roof: Pick<Roof, 'ridge'> & { shape?: RoofShape; fall?: Roof['fall'] }, box: { minX: number; minY: number; maxX: number; maxY: number }): 'x' | 'y' {
  // A lean-to falls across its ridge: falling to the top or bottom puts the ridge along x.
  if (roof.shape === 'shed' && roof.fall) return roof.fall === 'top' || roof.fall === 'bottom' ? 'x' : 'y';
  return roof.ridge ?? (box.maxX - box.minX >= box.maxY - box.minY ? 'x' : 'y');
}

/** Checks `roof` and the part roofs (#342) of each floor read from a file or a host. Unknown fields stay. */
export function readRoofs(floors: unknown, fail: (path: string, reason: string) => never) {
  if (!Array.isArray(floors)) return;
  floors.forEach((floor: any, i: number) => {
    if (floor?.roof !== undefined) readRoof(floor.roof, `floors[${i}].roof`, fail);
    const parts = floor?.partRoofs, path = `floors[${i}].partRoofs`;
    if (parts === undefined) return;
    if (!parts || typeof parts !== 'object' || Array.isArray(parts)) fail(path, 'must map room ids to roofs');
    for (const [room, roof] of Object.entries(parts)) if (roof !== null) readRoof(roof, `${path}.${room}`, fail);
  });
}

function readRoof(roof: any, path: string, fail: (path: string, reason: string) => never) {
  if (!roof || typeof roof !== 'object' || Array.isArray(roof)) fail(path, 'must be an object');
  if (!ROOF_SHAPES.includes(roof.shape)) fail(`${path}.shape`, 'has an unsupported value');
  const angle = (value: unknown, key: string) => {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > MAX_PITCH) fail(`${path}.${key}`, `must be a number from 0 to ${MAX_PITCH}`);
  };
  angle(roof.pitch, 'pitch');
  if (roof.upperPitch !== undefined) angle(roof.upperPitch, 'upperPitch');
  if (roof.overhang !== undefined && (typeof roof.overhang !== 'number' || !Number.isFinite(roof.overhang) || roof.overhang < 0 || roof.overhang > 300)) fail(`${path}.overhang`, 'must be a number from 0 to 300');
  if (roof.overhangs !== undefined) {
    if (!roof.overhangs || typeof roof.overhangs !== 'object' || Array.isArray(roof.overhangs)) fail(`${path}.overhangs`, 'must map sides to overhangs');
    for (const [side, value] of Object.entries(roof.overhangs)) {
      if (!ROOF_SIDES.includes(side as RoofSide)) fail(`${path}.overhangs.${side}`, 'is not top, bottom, left or right');
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 300) fail(`${path}.overhangs.${side}`, 'must be a number from 0 to 300');
    }
  }
  if (roof.ridge !== undefined && roof.ridge !== 'x' && roof.ridge !== 'y') fail(`${path}.ridge`, 'must be x or y');
  if (roof.color !== undefined && (typeof roof.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(roof.color))) fail(`${path}.color`, 'must be a colour like #9a3412');
  if (roof.eaveHeight !== undefined && (typeof roof.eaveHeight !== 'number' || !Number.isFinite(roof.eaveHeight) || roof.eaveHeight < 0 || roof.eaveHeight > 1000)) fail(`${path}.eaveHeight`, 'must be a number from 0 to 1000');
  readGutters(roof.gutters, `${path}.gutters`, fail);
  if (roof.fall !== undefined && !['top', 'bottom', 'left', 'right'].includes(roof.fall)) fail(`${path}.fall`, 'must be top, bottom, left or right');
}
