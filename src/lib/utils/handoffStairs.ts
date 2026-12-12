import type { Stair, StairType } from '$lib/models/types';

const TYPES: readonly StairType[] = ['straight', 'l-shaped', 'u-shaped', 'spiral'];
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const positive = (value: unknown, fallback: number) => finite(value) && value > 0 ? value : fallback;

/**
 * Building stairs a handoff file carries in its optional top-level `stairs` list, for one storey.
 * Each entry: `identifier`, `story`, `center` `[x, y, z]` in metres like other objects, `rotation`
 * in degrees on the plan, `width` and `depth` in metres, and optionally `riserCount`, `stairType`,
 * `direction` ('up' from this storey, the default, or 'down'), `height` in metres and `flipped`.
 * A broken entry is left out; a file without the list gives none, as before.
 */
export function handoffStairs(jsonData: any, story: number): Stair[] {
  const list: unknown[] = Array.isArray(jsonData?.stairs) ? jsonData.stairs : [];
  const out: Stair[] = [];
  for (const raw of list) {
    if (raw === null || typeof raw !== 'object') continue;
    const s = raw as Record<string, any>;
    if ((finite(s.story) ? s.story : 0) !== story || typeof s.identifier !== 'string' || !s.identifier) continue;
    const center = Array.isArray(s.center) ? s.center : [];
    if (!finite(center[0]) || !finite(center[2])) continue;
    out.push({
      id: s.identifier,
      position: { x: center[0] * 100, y: center[2] * 100 },
      rotation: finite(s.rotation) ? s.rotation : 0,
      width: positive(s.width, 1) * 100,
      depth: positive(s.depth, 3) * 100,
      riserCount: finite(s.riserCount) && s.riserCount >= 2 ? Math.round(s.riserCount) : 14,
      direction: s.direction === 'down' ? 'down' : 'up',
      stairType: TYPES.includes(s.stairType) ? s.stairType : 'straight',
      ...(finite(s.height) && s.height > 0 ? { height: s.height * 100 } : {}),
      ...(s.flipped === true ? { flipped: true } : {}),
    });
  }
  return out;
}
