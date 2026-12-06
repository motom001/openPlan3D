import { describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { createDefaultProject, currentProject, loadProject, selectedTool, undo } from '$lib/stores/project';
import { editSite } from '$lib/stores/buildings';
import { heightAt, terrainPoints, triangulate } from '$lib/utils/terrain';
import { setTerrainHeight, terrainDoubleClick, terrainPointerDown, terrainPointerMove, terrainPointerUp } from '$lib/utils/terrainEditing';
import { terrainMesh } from '$lib/utils/terrain3d';
import { readProject } from '$lib/utils/projectValidation';

const square = [{ id: 'a', x: 0, y: 0, z: 0 }, { id: 'b', x: 1000, y: 0, z: 100 }, { id: 'c', x: 1000, y: 1000, z: 100 }, { id: 'd', x: 0, y: 1000, z: 0 }];

describe('the ground of the plot (#204)', () => {
  it('runs in triangles between the height points', () => {
    expect(triangulate(square)).toHaveLength(2);
    expect(triangulate(square.slice(0, 2))).toEqual([]);
    expect(heightAt(square, { x: 500, y: 300 })).toBeCloseTo(50);
    expect(heightAt(square, { x: 5000, y: 0 })).toBe(100);
  });

  it('adds a point by double-click at the ground\'s height, drags it, types its height, each one undo step', () => {
    loadProject(createDefaultProject('Mine'));
    selectedTool.set('select');
    editSite('Plot', 'House');
    get(currentProject)!.site!.terrain = { points: square };
    expect(terrainPointerDown({ x: 500, y: 500 }, 1, 1)).toBe(false);
    expect(terrainDoubleClick({ x: 500, y: 500 })).toBe(true);
    const added = terrainPoints(get(currentProject)).at(-1)!;
    expect(added).toMatchObject({ x: 500, y: 500, z: 50 });

    expect(terrainPointerDown({ x: 502, y: 499 }, 1, 1)).toBe(true);
    terrainPointerMove({ x: 600.4, y: 520 });
    expect(terrainPointerUp()).toBe(true);
    expect(terrainPoints(get(currentProject)).at(-1)).toEqual({ ...added, x: 600, y: 520 });

    setTerrainHeight(added.id, 80.2);
    expect(terrainPoints(get(currentProject)).at(-1)!.z).toBe(80);
    undo();
    expect(terrainPoints(get(currentProject)).at(-1)!.z).toBe(50);
    undo();
    expect(terrainPoints(get(currentProject)).at(-1)).toEqual(added);
  });

  it('is a mesh in 3D and is read back from a file', () => {
    loadProject(createDefaultProject('Mine'));
    editSite('Plot', 'House');
    get(currentProject)!.site!.terrain = { points: square, source: 'DGM1' };
    const p = get(currentProject)!;
    expect(terrainMesh(p, p.floors[0], true)!.geometry.index!.count).toBe(6);
    const saved = JSON.parse(JSON.stringify(p));
    expect(readProject(saved).site!.terrain).toEqual({ points: square, source: 'DGM1' });
    saved.site.terrain.points[1].id = 'a';
    expect(() => readProject(saved)).toThrow(/duplicates another point/);
  });
});
