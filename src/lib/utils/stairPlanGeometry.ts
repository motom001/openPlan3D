import type { Stair } from '$lib/models/types';

type Rect = { x: number; y: number; width: number; height: number };

/** Whether flipping changes the stair: an L turns the other way, a U returns on the other side, a spiral
 *  winds the other way. A straight stair is its own mirror image. */
export function stairHasHandedness(stair: Pick<Stair, 'stairType'>): boolean {
  return (stair.stairType || 'straight') !== 'straight';
}
/** Whether the stair is drawn mirrored left to right (its local x negated). On a straight stair the flag
 *  is kept in the file but changes nothing. */
export function stairIsFlipped(stair: Pick<Stair, 'stairType' | 'flipped'>): boolean {
  return stair.flipped === true && stairHasHandedness(stair);
}
const mirror = (x: number) => x === 0 ? 0 : -x;
const mirrorRect = <T extends Rect>(r: T): T => ({ ...r, x: mirror(r.x + r.width) });

/** Local filled regions drawn by the stair renderer. Spiral uses its circle. */
export function stairPlanRegions(stair: Stair): Rect[] {
  const regions = unflippedRegions(stair);
  return stairIsFlipped(stair) ? regions.map(mirrorRect) : regions;
}
function unflippedRegions(stair: Stair): Rect[] {
  const w = stair.width, d = stair.depth;
  switch (stair.stairType) {
    case 'l-shaped': return [
      { x: -w / 2, y: 0, width: w, height: d / 2 },
      { x: -w / 2, y: -w / 2, width: w, height: w / 2 },
      { x: w / 2, y: -w / 2, width: d / 2, height: w },
    ];
    case 'u-shaped': {
      const run = w * .425;
      return [{ x: -w / 2, y: -d / 2, width: run, height: d },
        { x: w / 2 - run, y: -d / 2, width: run, height: d },
        { x: -w / 2, y: -d / 2 - w * .1, width: w, height: w * .1 }];
    }
    case 'spiral': {
      const side = Math.min(w, d);
      return [{ x: -side / 2, y: -side / 2, width: side, height: side }];
    }
    case 'winder': return [
      { x: -w / 2, y: 0, width: w, height: d / 2 },
      { x: -w / 2, y: -w, width: w, height: w },
      { x: w / 2, y: -w, width: d / 2, height: w },
    ];
    default: return [{ x: -w / 2, y: -d / 2, width: w, height: d }];
  }
}
export function stairLocalBounds(stair: Stair) {
  const regions = stairPlanRegions(stair);
  return { minX: Math.min(...regions.map(r => r.x)), minY: Math.min(...regions.map(r => r.y)),
    maxX: Math.max(...regions.map(r => r.x + r.width)), maxY: Math.max(...regions.map(r => r.y + r.height)) };
}
export function stairPlanBounds(stair: Stair) {
  const angle = stair.rotation * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
  const points = stairPlanRegions(stair).flatMap(r => [[r.x, r.y], [r.x+r.width, r.y], [r.x+r.width, r.y+r.height], [r.x, r.y+r.height]])
    .map(([x,y]) => ({ x: stair.position.x + x*c-y*s, y: stair.position.y+x*s+y*c }));
  if (stair.stairType === 'spiral') {
    const r = Math.min(stair.width, stair.depth) / 2;
    return { minX: stair.position.x-r, maxX: stair.position.x+r, minY: stair.position.y-r, maxY: stair.position.y+r };
  }
  return { minX: Math.min(...points.map(p=>p.x)), maxX: Math.max(...points.map(p=>p.x)),
    minY: Math.min(...points.map(p=>p.y)), maxY: Math.max(...points.map(p=>p.y)) };
}
export function stairContainsLocalPoint(stair: Stair, x: number, y: number) {
  if (stair.stairType === 'spiral') return Math.hypot(x, y) <= Math.min(stair.width, stair.depth) / 2;
  return stairPlanRegions(stair).some(r => x >= r.x && x <= r.x+r.width && y >= r.y && y <= r.y+r.height);
}

/** Spiral treads on the plan start at this local angle and sweep this far, in the direction an up stair climbs. */
export const SPIRAL_START_ANGLE = -Math.PI / 2;
export const SPIRAL_SWEEP = Math.PI * 1.75;
/** The plan angle of a spiral's riser `index` (0 is the bottom, `riserCount` the top). A flipped spiral
 *  starts at the same place and winds the other way. */
export function spiralRiserAngle(stair: Pick<Stair, 'stairType' | 'flipped' | 'riserCount'>, index: number): number {
  const angle = SPIRAL_START_ANGLE + (index / stair.riserCount) * SPIRAL_SWEEP;
  return stairIsFlipped(stair) ? Math.PI - angle : angle;
}

type LocalPoint = { x: number; y: number };
/** A straight run in the stair's local plan coordinates: its bottom riser is centred on `start`, and it climbs
 *  `risers` steps along the unit vector `dir`, over `length`, starting after `firstRiser` steps of the stair. */
export interface StairRun { start: LocalPoint; dir: LocalPoint; width: number; length: number; risers: number; firstRiser: number }
/** A landing's plan rectangle, level with the top of riser `atRiser`. */
export interface StairLanding extends Rect { atRiser: number }
/** A winder tread: a plan polygon, level with the top of riser `atRiser`. Its first edge is its riser. */
export interface StairWinder { points: LocalPoint[]; atRiser: number }

export const DEFAULT_WINDERS = 3;
/** The winder steps of a winder stair, kept to 2..6 and leaving at least one riser for each straight run. */
export function winderCount(stair: Pick<Stair, 'winders' | 'riserCount'>): number {
  const wanted = Math.round(stair.winders ?? DEFAULT_WINDERS);
  return Math.max(1, Math.min(6, Math.max(2, wanted), stair.riserCount - 2));
}

/** The flights the plan draws, in the order an up stair climbs them: the plan's UP arrow points along each
 *  run's `dir`. Every run and landing lies inside `stairPlanRegions`. Spiral stairs have no straight runs. */
export function stairFlights(stair: Stair): StairFlights {
  const flights = unflippedFlights(stair);
  if (!stairIsFlipped(stair)) return flights;
  return {
    runs: flights.runs.map(run => ({ ...run, start: { x: mirror(run.start.x), y: run.start.y }, dir: { x: mirror(run.dir.x), y: run.dir.y } })),
    landings: flights.landings.map(mirrorRect),
    winders: flights.winders.map(winder => ({ ...winder, points: winder.points.map(p => ({ x: mirror(p.x), y: p.y })) })),
  };
}
export interface StairFlights { runs: StairRun[]; landings: StairLanding[]; winders: StairWinder[] }
function unflippedFlights(stair: Stair): StairFlights {
  const { runs, landings } = straightFlights(stair);
  return { runs, landings, winders: stair.stairType === 'winder' ? winderTreads(stair) : [] };
}
/** A winder stair's straight runs: the first climbs to the corner square, the second leaves it to the right. */
function winderRuns(stair: Stair): { runs: StairRun[]; landings: StairLanding[] } {
  const w = stair.width, d = stair.depth, k = winderCount(stair);
  const first = Math.floor((stair.riserCount - k) / 2), second = stair.riserCount - k - first;
  return {
    runs: [
      { start: { x: 0, y: d / 2 }, dir: { x: 0, y: -1 }, width: w, length: d / 2, risers: first, firstRiser: 0 },
      { start: { x: w / 2, y: -w / 2 }, dir: { x: 1, y: 0 }, width: w, length: d / 2, risers: second, firstRiser: first + k },
    ],
    landings: [],
  };
}
/** The winder treads that fill the corner square [-w/2, w/2] x [-w, 0] of a winder stair turning right.
 *  Their lines run from the outer edges (split evenly, so the walking line is too) to a short stretch
 *  around the inner corner, so every winder keeps a little tread there instead of ending in a point. */
export function winderTreads(stair: Stair): StairWinder[] {
  const w = stair.width, k = winderCount(stair);
  const first = Math.floor((stair.riserCount - k) / 2);
  const inner = Math.min(15, w * .15);
  // Outer path: up the left edge, then along the top edge. Inner path: along y = 0 to the corner, then up x = w/2.
  const outer = (s: number) => s <= w ? { x: -w / 2, y: -s } : { x: -w / 2 + (s - w), y: -w };
  const innerAt = (u: number) => u <= inner ? { x: w / 2 - inner + u, y: 0 } : { x: w / 2, y: -(u - inner) };
  const treads: StairWinder[] = [];
  for (let j = 0; j < k; j++) {
    const s0 = j * 2 * w / k, s1 = (j + 1) * 2 * w / k;
    const u0 = j * 2 * inner / k, u1 = (j + 1) * 2 * inner / k;
    const points = [innerAt(u0), outer(s0)];
    if (s0 < w && s1 > w) points.push({ x: -w / 2, y: -w });
    points.push(outer(s1), innerAt(u1));
    if (u0 < inner && u1 > inner) points.push({ x: w / 2, y: 0 });
    treads.push({ points, atRiser: first + j + 1 });
  }
  return treads;
}
function straightFlights(stair: Stair): { runs: StairRun[]; landings: StairLanding[] } {
  const w = stair.width, d = stair.depth, n = stair.riserCount;
  const half = Math.floor(n / 2);
  const up = { x: 0, y: -1 };
  switch (stair.stairType) {
    case 'winder': return winderRuns(stair);
    case 'l-shaped': return {
      runs: [
        { start: { x: 0, y: d / 2 }, dir: up, width: w, length: d / 2, risers: half, firstRiser: 0 },
        { start: { x: w / 2, y: 0 }, dir: { x: 1, y: 0 }, width: w, length: d / 2, risers: n - half, firstRiser: half },
      ],
      landings: [{ x: -w / 2, y: -w / 2, width: w, height: w / 2, atRiser: half }],
    };
    case 'u-shaped': {
      const run = w * .425;
      return {
        runs: [
          { start: { x: -w / 2 + run / 2, y: d / 2 }, dir: up, width: run, length: d, risers: half, firstRiser: 0 },
          { start: { x: w / 2 - run / 2, y: -d / 2 }, dir: { x: 0, y: 1 }, width: run, length: d, risers: n - half, firstRiser: half },
        ],
        landings: [{ x: -w / 2, y: -d / 2 - w * .1, width: w, height: w * .1, atRiser: half }],
      };
    }
    case 'spiral': return { runs: [], landings: [] };
    default: return { runs: [{ start: { x: 0, y: d / 2 }, dir: up, width: w, length: d, risers: n, firstRiser: 0 }], landings: [] };
  }
}

/** Whether the plan handles can resize the stair. A straight stair fills the box its width and depth
 *  span around its position; an L, a U or a spiral does not, so those keep their fields for size. */
export function stairResizable(stair: Pick<Stair, 'stairType'>): boolean {
  return (stair.stairType || 'straight') === 'straight';
}

/** The box, centred on the stair's position and turned with it, that carries its plan handles: its
 *  footprint where the stair can be resized, otherwise one that reaches every side of the footprint. */
export function stairHandleBox(stair: Stair): { position: Stair['position']; rotation: number; width: number; depth: number } {
  if (stairResizable(stair)) return { position: stair.position, rotation: stair.rotation, width: stair.width, depth: stair.depth };
  const b = stairLocalBounds(stair);
  return { position: stair.position, rotation: stair.rotation,
    width: 2 * Math.max(-b.minX, b.maxX), depth: 2 * Math.max(-b.minY, b.maxY) };
}
