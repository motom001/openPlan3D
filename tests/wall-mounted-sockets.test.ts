import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { FurnitureItem, Wall } from '$lib/models/types';
import { snapFurnitureToWalls } from '$lib/utils/furnitureGeometry';
import { wallMountSnap, isWallMounted, symbolReach } from '$lib/utils/wallMounted';
import { objectDistances, distanceFontSize } from '$lib/utils/objectDistances';
import { findBoxHandleAt, findFurnitureAt } from '$lib/utils/hitTesting';
import { handleLayout } from '$lib/utils/transformHandleLayout';
import { createElectricalSymbol } from '$lib/utils/electricalModels';
import { defaultFurnitureElevation } from '$lib/utils/furnitureElevation';

// A 20 cm thick wall along y = 0 (room side y > 10) and one along x = 600 (room side x < 590).
const walls: Wall[] = [
  { id: 'top', start: { x: 0, y: 0 }, end: { x: 600, y: 0 }, thickness: 20, height: 250, color: '#999' },
  { id: 'right', start: { x: 600, y: 0 }, end: { x: 600, y: 400 }, thickness: 20, height: 250, color: '#999' },
];
const socket = (id: string, x: number, y: number, extra: Partial<FurnitureItem> = {}): FurnitureItem =>
  ({ id, catalogId: 'sym_outlet', position: { x, y }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, width: 8, depth: 2, height: 8, ...extra });

describe('wall-mounted sockets', () => {
  it('counts sockets, switches and anything a few centimetres deep as wall-mounted', () => {
    expect(isWallMounted('sym_outlet', 15)).toBe(true);
    expect(isWallMounted('network_socket', 2)).toBe(true);
    expect(isWallMounted('climate_sensor_from_host', 2)).toBe(true);
    expect(isWallMounted('sofa', 90)).toBe(false);
    expect(wallMountSnap({ ...socket('x', 0, 0), catalogId: 'sofa', depth: 90 }, [], 1)).toBeUndefined();
  });

  it('pulls a socket flush onto the wall from 30 cm away, where other furniture stays put', () => {
    const item = socket('s', 300.4, 41);
    const plain = snapFurnitureToWalls(item.position, item, walls);
    expect(plain).toBeNull();
    const snapped = snapFurnitureToWalls(item.position, item, walls, v => Math.round(v / 25) * 25, wallMountSnap(item, [item], 3));
    expect(snapped?.wallId).toBe('top');
    // Back on the wall surface (y = 10), centre 1 cm in front; along the wall in whole cm, not the 25 cm grid.
    expect(snapped?.position).toEqual({ x: 300, y: 11 });
    expect(snapped?.rotation).toBe(0);
  });

  it('lines a socket up beside its neighbour on the same wall, as in a double frame', () => {
    const neighbour = socket('n', 300, 11);
    const item = socket('s', 311, 30);
    const snapped = snapFurnitureToWalls(item.position, item, walls, v => v, wallMountSnap(item, [neighbour, item], 3));
    expect(snapped?.position.x).toBeCloseTo(308);
    expect(snapped?.position.y).toBeCloseTo(11);
    // A neighbour on the other face of the wall is not a neighbour.
    const behind = socket('b', 300, -11, { rotation: 180 });
    const alone = snapFurnitureToWalls(item.position, item, walls, v => v, wallMountSnap(item, [behind, item], 3));
    expect(alone?.position.x).toBe(311);
  });

  it('measures a wall socket along the wall to the wall surface and its neighbours, not across the room', () => {
    const box = { position: { x: 300, y: 11 }, rotation: 0, width: 8, depth: 2 };
    const lines = objectDistances(box, walls, [{ position: { x: 250, y: 11 }, rotation: 0, width: 8, depth: 2 }], true);
    expect(lines).toHaveLength(2);
    const right = lines.find(l => l.to.x > 300)!;
    expect(right.target).toBe('wall');
    expect(right.length).toBeCloseTo(590 - 304); // to the right wall's surface, not its centre line
    const left = lines.find(l => l.to.x < 300)!;
    expect(left.target).toBe('object');
    expect(left.length).toBeCloseTo(296 - 254);
  });

  it('shows no distance where a piece touches, and measures a turned piece square to itself', () => {
    const turned = objectDistances({ position: { x: 580, y: 200 }, rotation: 90, width: 40, depth: 20 }, walls, [], false);
    // Its back (local -y) faces +x after the turn and touches the wall at x = 590: no line there.
    expect(turned.some(l => l.to.x > 589)).toBe(false);
    expect(turned.find(l => l.to.y < 200)?.length).toBeCloseTo(200 - 20 - 10);
  });

  it('keeps distance labels at a readable size however far the plan is zoomed', () => {
    expect(distanceFontSize(0.2)).toBe(10);
    expect(distanceFontSize(8)).toBe(12);
  });

  it('shows no resize handles along a side too small to hold them, so a drag moves the piece', () => {
    expect(handleLayout(27, 7)).toEqual({ corners: false, sides: false, ends: false });
    expect(handleLayout(40, 7)).toEqual({ corners: false, sides: true, ends: false });
    const box = { position: { x: 0, y: 0 }, rotation: 0, width: 8, depth: 2 };
    // At 335 % the socket is 27 × 7 px: a press on it is no handle.
    expect(findBoxHandleAt({ x: 0, y: 1 }, box, 3.35)).toBeNull();
    expect(findBoxHandleAt({ x: 4, y: 0 }, box, 3.35)).toBeNull();
    // A sofa keeps all its handles.
    expect(findBoxHandleAt({ x: 100, y: 45 }, { ...box, width: 200, depth: 90 }, 1)).toBe('resize-br');
  });

  it('picks a thin socket by its plan symbol in front of it, and when zoomed out', () => {
    const item = socket('s', 300, 11);
    expect(findFurnitureAt({ x: 300, y: 14 }, [item])).toBe(item); // the half disc into the room
    expect(symbolReach('sym_outlet', 8, 2)).toBeCloseTo(4.6);
    expect(findFurnitureAt({ x: 300, y: 7 }, [item])).toBeNull();
    expect(findFurnitureAt({ x: 300, y: 7 }, [item], 0.5)).toBe(item); // 6 px either side at 50 %
  });
});

describe('sockets in 3D', () => {
  const bounds = (id: string, w: number, d: number, h: number) => {
    const group = new THREE.Group();
    createElectricalSymbol(group, id, w, d, h);
    return new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3());
  };

  it('builds a socket and a switch the size they are set to, flat on the wall', () => {
    for (const id of ['sym_outlet', 'sym_switch']) {
      const size = bounds(id, 8, 2, 8);
      expect(size.x).toBeCloseTo(8);
      expect(size.y).toBeCloseTo(8);
      expect(size.z).toBeLessThan(3);
    }
  });

  it('gives a wider socket one insert per gang', () => {
    const count = (w: number) => {
      const group = new THREE.Group();
      createElectricalSymbol(group, 'sym_outlet', w, 2, 8);
      return group.children.filter(c => c instanceof THREE.Mesh && (c.geometry as THREE.CylinderGeometry).parameters?.radiusTop > 1).length;
    };
    expect(count(8)).toBe(1);
    expect(count(15)).toBe(2);
    expect(count(22.5)).toBe(3);
  });

  it('centres power and network sockets at the same height', () => {
    const centre = (catalogId: string) => defaultFurnitureElevation({ catalogId, height: 8, scale: { x: 1, y: 1, z: 1 } }) + 4;
    expect(centre('sym_outlet')).toBe(30);
    expect(centre('network_socket')).toBe(30);
  });
});

describe('socket frames, stacks and the wall view', async () => {
  const { frameGangs, frameLength, frameSize, gangsOf } = await import('$lib/utils/frameGangs');
  const { furnitureStackAt, nextInStack, pressedInStack } = await import('$lib/utils/stackedPick');
  const { piecesOnWall, placeOnWall, wallOfPiece } = await import('$lib/utils/wallPieces');

  it('counts the gangs of a frame from its size, across or upright, and sizes a frame for a count', () => {
    expect([1, 2, 3, 4, 5].map(frameLength)).toEqual([8, 15.1, 22.2, 29.3, 36.4]);
    expect(frameGangs(29.3, 8)).toEqual({ count: 4, upright: false });
    expect(frameGangs(8, 22.2)).toEqual({ count: 3, upright: true });
    const item = socket('s', 0, 0);
    expect(frameSize(item, 2, false)).toMatchObject({ width: 15.1, height: 8 });
    expect(frameSize(item, 3, true)).toMatchObject({ width: 8, height: 22.2 });
    expect(gangsOf({ ...item, catalogId: 'sofa', width: 200 })).toEqual({ count: 1, upright: false });
  });

  it('keeps the selected piece of a stack under the pointer and picks the next on a click', () => {
    const low = socket('low', 300, 11, { elevation: 16 }), high = socket('high', 300, 11, { elevation: 196 });
    const stack = furnitureStackAt({ x: 300, y: 12 }, [low, high]);
    expect(stack.map(f => f.id)).toEqual(['high', 'low']);
    expect(pressedInStack(stack, 'low')?.id).toBe('low');
    expect(pressedInStack(stack, null)?.id).toBe('high');
    expect(nextInStack(['high', 'low'], 'high')).toBe('low');
    expect(nextInStack(['high', 'low'], 'low')).toBe('high');
    expect(nextInStack(['high'], 'high')).toBeUndefined();
  });

  it('shows the sockets of a wall face-on at their height and moves them along it and up', () => {
    const low = socket('low', 296, 11, { elevation: 16 }), behind = socket('behind', 200, -11, { rotation: 180 });
    const pieces = piecesOnWall(walls[0], [low, behind, socket('room', 300, 100)]);
    expect(pieces).toEqual([
      { id: 'low', x: 292, y: 16, w: 8, h: 8, side: 1 },
      { id: 'behind', x: 196, y: 26, w: 8, h: 8, side: -1 },
    ]);
    expect(wallOfPiece(walls, low)?.id).toBe('top');
    // Dragged on the wall view to 2.2 m along and 1.04 m up: flush on the same face.
    expect(placeOnWall(walls[0], low, 1, 216, 104, 250)).toEqual({ position: { x: 220, y: 11 }, elevation: 104 });
    // Back to its default height, nothing is stored; never above the wall.
    expect(placeOnWall(walls[0], low, 1, 216, 26, 250).elevation).toBeUndefined();
    expect(placeOnWall(walls[0], low, 1, 216, 400, 250).elevation).toBe(242);
  });
});
