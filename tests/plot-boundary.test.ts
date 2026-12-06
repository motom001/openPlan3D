import { describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { createDefaultProject, currentProject, loadProject, selectedTool, undo } from '$lib/stores/project';
import { editSite, setActiveBuilding } from '$lib/stores/buildings';
import { boundaryAround, boundaryHit, boundaryPointerDown, boundaryPointerMove, boundaryPointerUp, startBoundary, withCorner, withoutCorner } from '$lib/utils/boundaryEditing';

const square = [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 1000 }, { x: 0, y: 1000 }];

describe('plot boundary (#204)', () => {
  it('finds corners and side handles within the handle radius at any zoom', () => {
    expect(boundaryHit(square, { x: 5, y: 5 }, 1)).toEqual({ corner: 0 });
    expect(boundaryHit(square, { x: 500, y: 4 }, 1)).toEqual({ side: 0 });
    expect(boundaryHit(square, { x: 500, y: 30 }, 1)).toBeNull();
    // Zoomed out, the same pixels reach further on the plan.
    expect(boundaryHit(square, { x: 500, y: 30 }, 0.25)).toEqual({ side: 0 });
  });

  it('adds and removes corners, keeping three', () => {
    expect(withCorner(square, 1, { x: 1200, y: 500 })[2]).toEqual({ x: 1200, y: 500 });
    const triangle = withoutCorner(square, 3);
    expect(triangle).toHaveLength(3);
    expect(withoutCorner(triangle, 0)).toBe(triangle);
  });

  it('starts as a rectangle around the plan and is dragged corner by corner, one undo step each', () => {
    loadProject(createDefaultProject('Mine'));
    selectedTool.set('select');
    editSite('Plot', 'Main building');
    startBoundary();
    const start = get(currentProject)!.site!.boundary;
    expect(start).toHaveLength(4);
    expect(start).toEqual(boundaryAround(get(currentProject)!));
    expect(boundaryPointerDown(start[0], 1, 1)).toBe(true);
    expect(boundaryPointerMove({ x: start[0].x - 100.4, y: start[0].y })).toBe(true);
    expect(boundaryPointerUp()).toBe(true);
    expect(get(currentProject)!.site!.boundary[0]).toEqual({ x: start[0].x - 100, y: start[0].y });
    // A side handle adds a corner where it is dragged to.
    const mid = { x: (start[1].x + start[2].x) / 2, y: (start[1].y + start[2].y) / 2 };
    boundaryPointerDown(mid, 1, 1); boundaryPointerMove({ x: mid.x + 200, y: mid.y }); boundaryPointerUp();
    expect(get(currentProject)!.site!.boundary).toHaveLength(5);
    undo();
    expect(get(currentProject)!.site!.boundary).toHaveLength(4);
    undo();
    expect(get(currentProject)!.site!.boundary).toEqual(start);
  });

  it('leaves the boundary alone while a building is edited', () => {
    loadProject(createDefaultProject('Mine'));
    selectedTool.set('select');
    editSite('Plot', 'Main building');
    startBoundary();
    const corner = get(currentProject)!.site!.boundary[0];
    setActiveBuilding(get(currentProject)!.buildings![0].id);
    expect(boundaryPointerDown(corner, 1, 1)).toBe(false);
  });
});
