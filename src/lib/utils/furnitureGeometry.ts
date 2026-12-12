import type { Point, Wall, FurnitureItem } from '$lib/models/types';
import { getFurnitureSize, type FurnitureDef } from '$lib/utils/furnitureCatalog';
import { WALL_SNAP_DIST } from '$lib/utils/canvasInteraction';
import { joinNeighbour, type WallSnapOptions } from './wallMounted';
import { angleBetween, STRAIGHTEN_DEGREES, wallRunRange } from './furnitureWallRuns';

/** Keep the back edge flush with a straight wall, using the placed item's real footprint.
 *  `wallMount` pulls a socket or switch onto the wall from further away (wallMounted.ts). */
export function snapFurnitureToWalls(
  pos: Point,
  furniture: FurnitureItem | FurnitureDef,
  walls: Wall[],
  snapCoordinate: (value: number) => number = value => value,
  wallMount?: WallSnapOptions,
): { position: Point; rotation: number; wallId: string; side: 'normal' | 'anti'; wallAngle: number } | null {
    // A placed item carries per-item size overrides; a bare catalog def (placement
    // preview, before the item exists) is already its own effective size.
    const size = 'catalogId' in furniture ? getFurnitureSize(furniture) : furniture;

    // A placed piece keeps a turn its owner gave it (#328): only a piece within a few degrees of the
    // wall is put straight; one turned further stays as it is and still slides flush. A piece being
    // placed from the catalogue, or mounted on the wall (socket, switch), always faces out.
    const turned = 'catalogId' in furniture && !wallMount && Number.isFinite(furniture.rotation) ? furniture.rotation : null;

    let bestDist = wallMount?.distance ?? WALL_SNAP_DIST;
    let bestResult: { position: Point; rotation: number; wallId: string; side: 'normal' | 'anti'; wallAngle: number } | null = null;

    for (const wall of walls) {
      const wx = wall.end.x - wall.start.x;
      const wy = wall.end.y - wall.start.y;
      const wLen = Math.hypot(wx, wy);
      if (wLen < 1 || wall.curvePoint) continue;

      // Unit vectors along wall and perpendicular (normal)
      const ux = wx / wLen, uy = wy / wLen;
      const nx = -uy, ny = ux; // normal pointing "left" of wall direction

      // Project furniture center onto wall line
      const dx = pos.x - wall.start.x;
      const dy = pos.y - wall.start.y;
      const along = dx * ux + dy * uy; // projection along wall
      const perp = dx * nx + dy * ny;  // signed distance from wall center-line
      const sign: 1 | -1 = perp >= 0 ? 1 : -1;

      // Align rotation: furniture "front" faces away from wall; at 0° its depth runs along Y.
      const wallAngle = Math.atan2(wy, wx) * 180 / Math.PI;
      const facing = ((((perp >= 0 ? wallAngle : wallAngle + 180) % 360) + 360) % 360);
      const keep = turned !== null && Math.abs(angleBetween(turned, facing)) > STRAIGHTEN_DEGREES;
      const rotation = keep ? turned! : facing;
      // How far the piece reaches along the wall and towards it, as it is turned.
      const rel = angleBetween(rotation, facing) * Math.PI / 180;
      const cos = Math.abs(Math.round(Math.cos(rel) * 1e9) / 1e9), sin = Math.abs(Math.round(Math.sin(rel) * 1e9) / 1e9);
      const halfAlong = size.width / 2 * cos + size.depth / 2 * sin;
      const halfDepth = size.width / 2 * sin + size.depth / 2 * cos;

      // The face it slides along runs on across joints in the same line (#327).
      const run = wallRunRange(wall, walls, sign);
      if (run.to - run.from < 2 * halfAlong) continue;
      // Check if projection falls within the wall face (with some margin)
      if (along < run.from - halfAlong || along > run.to + halfAlong) continue;

      const wallHalfThickness = wall.thickness / 2;
      // Distance from furniture center to wall surface on the side the furniture is on
      const absDist = Math.abs(perp) - wallHalfThickness;

      // We want the furniture edge to touch the wall, so target distance = halfDepth
      const snapDist = Math.abs(absDist - halfDepth);

      if (snapDist < bestDist) {
        bestDist = snapDist;
        const side: 'normal' | 'anti' = perp >= 0 ? 'normal' : 'anti';
        // Position: push center so edge is flush with wall surface
        const targetPerp = sign * (wallHalfThickness + halfDepth);
        const lo = run.from + halfAlong, hi = run.to - halfAlong;
        const clampedAlong = Math.max(lo, Math.min(hi, along));

        // Grid-snap the position, then keep only the part of that movement that runs along
        // the wall, so the distance to the wall stays exact and the item sits flush.
        // A wall-mounted piece (socket, switch) slides in centimetres and lines up beside its neighbours.
        const gx = snapCoordinate(wall.start.x + ux * clampedAlong + nx * targetPerp);
        const gy = snapCoordinate(wall.start.y + uy * clampedAlong + ny * targetPerp);
        const gridAlong = wallMount
          ? joinNeighbour(wallMount.along(clampedAlong), halfAlong, wall.start, { x: ux, y: uy }, sign, wallHalfThickness, wallMount.neighbours, wallMount.join)
          : (gx - wall.start.x) * ux + (gy - wall.start.y) * uy;
        const finalAlong = Math.max(lo, Math.min(hi, gridAlong));
        const newX = wall.start.x + ux * finalAlong + nx * targetPerp;
        const newY = wall.start.y + uy * finalAlong + ny * targetPerp;

        bestResult = {
          position: { x: newX, y: newY },
          rotation: ((rotation % 360) + 360) % 360,
          wallId: wall.id,
          side,
          wallAngle: wallAngle
        };
      }
    }
    return bestResult;
}
