/**
 * Plan directions by the compass (#348). `north` is degrees clockwise from the plan's up direction
 * to north (Project.north.angle); without it there is no compass and the plan's own words are used.
 */
export type CompassAxis = 'ns' | 'ew' | 'nesw' | 'nwse';
export type CompassSide = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';

/** The bearing (degrees clockwise from north) of a plan direction given by its angle clockwise from up. */
const bearing = (fromUp: number, north: number) => (((fromUp - north) % 360) + 360) % 360;

/** The compass line a ridge along plan x or y runs on, to the nearest eighth. */
export function ridgeCompass(axis: 'x' | 'y', north: number | undefined): CompassAxis | undefined {
  if (north === undefined || !Number.isFinite(north)) return undefined;
  const b = bearing(axis === 'x' ? 90 : 0, north) % 180;
  const lines: CompassAxis[] = ['ns', 'nesw', 'ew', 'nwse'];
  return lines[Math.round(b / 45) % 4];
}

/** The compass side a side of the plan rectangle faces, to the nearest eighth. */
export function sideCompass(side: 'top' | 'right' | 'bottom' | 'left', north: number | undefined): CompassSide | undefined {
  if (north === undefined || !Number.isFinite(north)) return undefined;
  const fromUp = { top: 0, right: 90, bottom: 180, left: 270 }[side];
  const sides: CompassSide[] = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
  return sides[Math.round(bearing(fromUp, north) / 45) % 8];
}
