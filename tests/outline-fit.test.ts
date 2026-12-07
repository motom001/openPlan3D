import { beforeEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import type { Wall } from '$lib/models/types';
import { outlineFit } from '$lib/utils/outlineFit';
import { alignActiveFloorToOutline, createDefaultProject, currentProject, loadProject, undo } from '$lib/stores/project';

// DomusVox draws the house outline on every floor; a floor pushed out of it goes back in one step.

const wall = (id: string, x1: number, y1: number, x2: number, y2: number): Wall =>
  ({ id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 20, height: 250, color: '#eee' });
/** A 1000 × 800 cm box of 20 cm walls, centre lines from (x, y). */
const box = (x: number, y: number): Wall[] => [
  wall('n', x, y, x + 1000, y), wall('e', x + 1000, y, x + 1000, y + 800),
  wall('s', x + 1000, y + 800, x, y + 800), wall('w', x, y + 800, x, y),
];
/** The outer faces of box(0, 0). */
const outline = [{ x: -10, y: -10 }, { x: 1010, y: -10 }, { x: 1010, y: 810 }, { x: -10, y: 810 }];

describe('outlineFit', () => {
  it('moves a floor whose outer faces match the outline back into it', () => {
    expect(outlineFit({ walls: box(347, -120) }, outline)).toEqual({ x: -347, y: 120 });
    expect(outlineFit({ walls: box(0, 0) }, outline)).toEqual({ x: 0, y: 0 });
  });

  it('has nothing to fit without walls or without an outline', () => {
    expect(outlineFit({ walls: [] }, outline)).toBeNull();
    expect(outlineFit({ walls: box(0, 0) }, outline.slice(0, 2))).toBeNull();
  });
});

describe('aligning the active floor to the outline', () => {
  beforeEach(() => {
    const project = createDefaultProject('Test');
    project.floors[0].walls = box(500, 300);
    project.floors[0].furniture = [{ id: 'sofa', catalogId: 'sofa', position: { x: 700, y: 500 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } }];
    loadProject(project);
  });

  it('moves walls and furniture together, as one Undo step', () => {
    expect(alignActiveFloorToOutline(outline)).toBe(true);
    const floor = get(currentProject)!.floors[0];
    expect(floor.walls[0].start).toEqual({ x: 0, y: 0 });
    expect(floor.furniture[0].position).toEqual({ x: 200, y: 200 });
    expect(alignActiveFloorToOutline(outline)).toBe(false);
    undo();
    expect(get(currentProject)!.floors[0].walls[0].start).toEqual({ x: 500, y: 300 });
  });
});
