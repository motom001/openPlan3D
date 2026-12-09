import { beforeEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { readFileSync } from 'node:fs';
import type { Floor, Wall } from '$lib/models/types';
import { addWall, createDefaultProject, currentProject, undo, updateFloorWallHeight, updateItemDetails, updateWall } from '$lib/stores/project';
import { commonWallHeight, followedWallHeight, followsRoomHeight } from '$lib/utils/roomHeights';
import { createProjectFromRoomPlan } from '$lib/utils/roomplanImport';
import { readProject } from '$lib/utils/projectValidation';
import { detectRooms } from '$lib/utils/roomDetection';

const floor = (): Floor => {
  const p = get(currentProject)!;
  return p.floors.find(f => f.id === p.activeFloorId)!;
};
const wall = (id: string): Wall => floor().walls.find(w => w.id === id)!;
const heights = () => floor().walls.map(w => [w.height, w.startHeight, w.endHeight]);

/** A floor as an older plan leaves it: walls of 250 and 280 cm, no room height set. */
function mixedFloor(): string[] {
  currentProject.set(createDefaultProject('Room heights'));
  const ids = [addWall({ x: 0, y: 0 }, { x: 400, y: 0 }), addWall({ x: 400, y: 0 }, { x: 400, y: 300 }), addWall({ x: 200, y: 0 }, { x: 200, y: 300 })];
  const p = get(currentProject)!;
  const f = p.floors.find(f => f.id === p.activeFloorId)!;
  f.walls = f.walls.map((w, i) => i === 0 ? { ...w, height: 250, startHeight: 250, endHeight: 250 } : w);
  currentProject.set({ ...p });
  return ids;
}

describe('room height per floor', () => {
  beforeEach(() => { mixedFloor(); });

  it('lets every wall without a height of its own follow the floor’s room height', () => {
    expect(heights()).toEqual([[250, 250, 250], [280, 280, 280], [280, 280, 280]]);
    updateFloorWallHeight(floor().id, 255);
    expect(floor().wallHeight).toBe(255);
    expect(heights()).toEqual([[255, 255, 255], [255, 255, 255], [255, 255, 255]]);
    undo();
    expect(heights()).toEqual([[250, 250, 250], [280, 280, 280], [280, 280, 280]]);
  });

  it('keeps a wall whose height was set by hand, and lets it follow again', () => {
    const [, tall] = floor().walls.map(w => w.id);
    updateWall(tall, { height: 320 });
    expect(wall(tall).ownHeight).toBe(true);
    updateFloorWallHeight(floor().id, 250);
    expect(wall(tall).height).toBe(320);
    expect(followsRoomHeight(wall(tall))).toBe(false);
    updateWall(tall, { ownHeight: undefined, height: followedWallHeight(floor(), tall) });
    expect(wall(tall).height).toBe(250);
    expect(followsRoomHeight(wall(tall))).toBe(true);
  });

  it('leaves sloped walls alone until every wall is asked to follow', () => {
    const [sloped] = floor().walls.map(w => w.id);
    updateWall(sloped, { startHeight: 200, endHeight: 300 });
    const own = { ...wall(sloped) };
    delete own.ownHeight;
    expect(followsRoomHeight(own)).toBe(false);
    updateFloorWallHeight(floor().id, 260);
    expect(wall(sloped).startHeight).toBe(200);
    updateFloorWallHeight(floor().id, 260, true);
    expect([wall(sloped).startHeight, wall(sloped).endHeight, wall(sloped).ownHeight]).toEqual([260, 260, undefined]);
  });

  it('lets a room’s own height lift the walls around it, the higher room winning', () => {
    currentProject.set(createDefaultProject('Two rooms'));
    const c = [[0, 0], [400, 0], [400, 300], [0, 300]];
    const outer = c.map((p, i) => addWall({ x: p[0], y: p[1] }, { x: c[(i + 1) % 4][0], y: c[(i + 1) % 4][1] }));
    const mid = addWall({ x: 200, y: 0 }, { x: 200, y: 300 });
    const p = get(currentProject)!;
    p.floors[0].rooms = detectRooms(p.floors[0].walls).map((room, i) => ({ ...room, id: `r${i}` }));
    currentProject.set({ ...p });
    const left = floor().rooms.find(r => r.walls.includes(outer[3]))!.id;
    const right = floor().rooms.find(r => r.walls.includes(outer[1]))!.id;
    updateFloorWallHeight(floor().id, 250);
    updateItemDetails({ floorId: floor().id, kind: 'rooms', id: left }, { ceilingHeight: 300 });
    expect([wall(outer[3]).height, wall(mid).height, wall(outer[1]).height]).toEqual([300, 300, 250]);
    updateItemDetails({ floorId: floor().id, kind: 'rooms', id: right }, { ceilingHeight: 240 });
    updateItemDetails({ floorId: floor().id, kind: 'rooms', id: left }, { ceilingHeight: null });
    // The middle wall still reaches the left room's ceiling, which follows the floor again.
    expect([wall(outer[3]).height, wall(mid).height, wall(outer[1]).height]).toEqual([250, 250, 240]);
  });

  it('moves only the walls around a room when its own height or another detail changes', () => {
    const ids = floor().walls.map(w => w.id);
    const p = get(currentProject)!;
    p.floors[0].rooms = [{ id: 'r1', name: 'Hall', walls: [ids[1]], floorTexture: 'wood', area: 6 }];
    currentProject.set({ ...p });
    updateItemDetails({ floorId: floor().id, kind: 'rooms', id: 'r1' }, { roomType: 'hallway' });
    expect(heights().map(h => h[0])).toEqual([250, 280, 280]);
    updateItemDetails({ floorId: floor().id, kind: 'rooms', id: 'r1' }, { ceilingHeight: 260 });
    expect(heights().map(h => h[0])).toEqual([250, 260, 280]);
  });

  it('keeps the mark through saving and opening again', () => {
    const [first] = floor().walls.map(w => w.id);
    updateWall(first, { height: 310 });
    const again = readProject(JSON.parse(JSON.stringify(get(currentProject))));
    expect(again.floors[0].walls[0].ownHeight).toBe(true);
    const odd = JSON.parse(JSON.stringify(get(currentProject)));
    odd.floors[0].walls[0].ownHeight = 'yes';
    expect(readProject(odd).floors[0].walls[0].ownHeight).toBeUndefined();
  });
});

describe('room height of an imported plan', () => {
  it('starts each floor at its walls’ most common height, so drawn walls match', () => {
    const plan = JSON.parse(readFileSync('tests/fixtures/handoff-roomplan.json', 'utf8'));
    const project = createProjectFromRoomPlan(plan, 'Scan');
    expect(project.floors[0].wallHeight).toBe(273.5);
  });

  it('picks the most common height, and none without walls', () => {
    const w = (height: number): Wall => ({ id: String(height) + Math.random(), start: { x: 0, y: 0 }, end: { x: 1, y: 0 }, thickness: 10, height, startHeight: height, endHeight: height, color: '' });
    expect(commonWallHeight([w(250), w(280), w(250)])).toBe(250);
    expect(commonWallHeight([])).toBeUndefined();
  });
});
