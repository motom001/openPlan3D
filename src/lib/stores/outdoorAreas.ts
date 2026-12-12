import { get, writable } from 'svelte/store';
import type { Floor, Point, Wall, WallEdge } from '$lib/models/types';
import { t } from '$lib/i18n';
import { activeFloor, beginUndoGroup, currentProject, endUndoGroup, selectedTool, setActiveFloor, updateWall } from './project';
import { sameBuildingFloors } from '$lib/utils/buildings';
import { floorPartRoofs, PART_ROOF_DEFAULT } from '$lib/utils/partRoofs';
import { addJoinedWall } from './wallJunctions';
import { resolveRoomGeometry } from '$lib/utils/roomDetection';
import { roomWalls } from '$lib/utils/roomDrag';

/**
 * Balconies, roof terraces and terraces (#337): an outline drawn like a room, whose free edges are
 * railings, parapets, fences or open instead of walls. The edges along the house stay the house's
 * walls. The area is a room of the kind "outdoor", named after what it is.
 */

export type OutdoorKind = 'balcony' | 'roofTerrace' | 'terrace';

/** Set while the room tool draws an outdoor area instead of a room. */
export const outdoorDrawing = writable<OutdoorKind | null>(null);
// Another tool ends drawing an outdoor area.
selectedTool.subscribe(tool => { if (tool !== 'room') outdoorDrawing.set(null); });

/** A railing's usual height in cm (DIN 18065 asks 90 cm, many building codes 100 cm for balconies). */
export const RAILING_HEIGHT = 100;
const RAILING_THICKNESS = 5;

/** The edge a new outdoor area gets: a railing up high, open at ground level. */
export const defaultEdge = (kind: OutdoorKind): WallEdge => (kind === 'terrace' ? 'open' : 'bars');

/** A wall made an edge of the kind given: low and thin, unless it is a parapet. */
export function edgeWall(edge: WallEdge): Partial<Wall> {
  const height = RAILING_HEIGHT;
  return {
    edge, height, startHeight: height, endHeight: height, ownHeight: true,
    thickness: edge === 'parapet' ? 20 : RAILING_THICKNESS, color: edge === 'parapet' ? '#cccccc' : '#4b5563',
  };
}

/**
 * Adds the walls of a room dragged out on the plan, beside rooms already there (#226). While an
 * outdoor area is drawn, the new walls become its edges and the area is named. One undo step.
 */
export function addRoomPieces(pieces: { start: Point; end: Point }[]): void {
  const kind = get(outdoorDrawing);
  beginUndoGroup();
  const ids = pieces.map(piece => addJoinedWall(piece.start, piece.end));
  if (kind) {
    for (const id of ids) updateWall(id, edgeWall(defaultEdge(kind)));
    nameArea(new Set(ids), kind);
  }
  endUndoGroup('Added wall');
}

/** Keeps the area bounded by `ids` as a named outdoor room. */
function nameArea(ids: Set<string>, kind: OutdoorKind): void {
  const project = get(currentProject), floor = get(activeFloor);
  if (!project || !floor) return;
  const face = resolveRoomGeometry(floor).find(({ room }) => room.walls.some(id => ids.has(id)));
  if (!face) return;
  const name = get(t)(`outdoor.kind.${kind}`);
  const room = { ...face.room, name, roomType: 'outdoor' as const };
  project.floors = project.floors.map(f => f.id !== floor.id ? f : { ...f, rooms: [...f.rooms.filter(r => r.id !== room.id), room] });
  project.updatedAt = new Date();
  currentProject.set({ ...project });
}

/**
 * Uses a part sticking out below as a roof terrace (#337, #342): an outdoor area on the floor above
 * over each part of the room, its free edges railings, joined to the house walls already there.
 * The floor above becomes the active floor. One undo step.
 */
export function roofTerraceOver(floorId: string, roomId: string): void {
  const project = get(currentProject);
  const floor = project?.floors.find(f => f.id === floorId);
  if (!project || !floor) return;
  const upper = sameBuildingFloors(project.floors, floorId).filter(f => f.level > floor.level && f.walls.length > 0)
    .reduce<Floor | null>((a, b) => (!a || b.level < a.level ? b : a), null);
  if (!upper) return;
  // The part out to the house wall, not pulled back by an overhang.
  const flat = { ...floor, partRoofs: { [roomId]: { ...PART_ROOF_DEFAULT, overhang: 0 } } };
  const boxes = floorPartRoofs(project.floors, flat).filter(part => part.roomId === roomId).map(part => part.box);
  if (!boxes.length) return;
  setActiveFloor(upper.id);
  outdoorDrawing.set('roofTerrace');
  beginUndoGroup();
  try {
    for (const box of boxes) {
      const center = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
      addRoomPieces(roomWalls(center, box.maxX - box.minX, box.maxY - box.minY, get(activeFloor)?.walls ?? []));
    }
  } finally {
    endUndoGroup('Added roof terrace');
    outdoorDrawing.set(null);
  }
}
