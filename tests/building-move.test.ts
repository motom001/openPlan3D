import { describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { createDefaultProject, currentProject, loadProject, selectedTool, undo } from '$lib/stores/project';
import { addBuilding, editSite } from '$lib/stores/buildings';
import { buildingAt, buildingPointerDown, buildingPointerMove, buildingPointerUp } from '$lib/utils/buildingDrag';
import { floorFootprint, templateContent } from '$lib/utils/buildingTemplates';

describe('buildings from templates and moved on the plot (#204)', () => {
  it('builds a carport from posts, a garage and a shed with a door', () => {
    let n = 0; const id = () => `t${++n}`;
    expect(templateContent('carport', id)).toMatchObject({ walls: [], doors: [] });
    expect(templateContent('carport', id).columns).toHaveLength(6);
    expect(templateContent('carport', id).roof).toMatchObject({ shape: 'flat' });
    const garage = templateContent('garage', id);
    expect(garage.walls).toHaveLength(4);
    expect(garage.doors).toMatchObject([{ type: 'garage', wallId: garage.walls[2].id }]);
    expect(templateContent('shed', id).doors[0].type).toBe('single');
  });

  it('places a new garage beside the house and moves it whole, ids kept, one undo step', () => {
    loadProject(createDefaultProject('Mine'));
    selectedTool.set('select');
    const house = get(currentProject)!.floors[0];
    house.walls = [{ id: 'w', start: { x: 0, y: 0 }, end: { x: 1000, y: 0 }, thickness: 20, height: 280, color: '#fff' }];
    const garage = addBuilding('Garage', 'House', 'garage')!;
    const floor = () => get(currentProject)!.floors.find(f => f.buildingId === garage.id)!;
    const box = floorFootprint(floor())!;
    expect(box.minX).toBe(1200);
    const ids = floor().walls.map(w => w.id);
    editSite('Plot', 'House');
    const inside = { x: box.minX + 50, y: box.minY + 50 };
    expect(buildingAt(get(currentProject)!, inside)).toBe(garage.id);
    expect(buildingPointerDown(inside)).toBe(true);
    buildingPointerMove({ x: inside.x + 100.4, y: inside.y - 30 });
    expect(buildingPointerUp()).toBe(true);
    expect(floorFootprint(floor())).toEqual({ ...box, minX: box.minX + 100, maxX: box.maxX + 100, minY: box.minY - 30, maxY: box.maxY - 30 });
    expect(floor().walls.map(w => w.id)).toEqual(ids);
    undo();
    expect(floorFootprint(floor())).toEqual(box);
  });

  it('does not move locked buildings or the house while it is edited', () => {
    loadProject(createDefaultProject('Mine'));
    const shed = addBuilding('Shed', 'House', 'shed')!;
    const p = get(currentProject)!;
    const box = floorFootprint(p.floors.find(f => f.buildingId === shed.id)!)!;
    // Not on the plot's level: nothing to pick up.
    expect(buildingPointerDown({ x: box.minX + 10, y: box.minY + 10 })).toBe(false);
    p.buildings = p.buildings!.map(b => (b.id === shed.id ? { ...b, locked: true } : b));
    editSite('Plot', 'House');
    expect(buildingAt(get(currentProject)!, { x: box.minX + 10, y: box.minY + 10 })).toBeUndefined();
  });
});
