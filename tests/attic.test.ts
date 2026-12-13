import { describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { currentProject, undo } from '$lib/stores/project';
import { addAtticUnderRoof, ATTIC_KNEE_WALL } from '$lib/stores/attic';
import { newRoof } from '$lib/utils/roof';
import { slopeLines } from '$lib/utils/slopedCeilings';
import { roomProject } from './fixtures/project';

describe('add an attic under the roof (#348)', () => {
  it('adds a storey with knee walls, moves the roof onto it, and undoes in one step', () => {
    const project = roomProject();
    const ground = project.floors[0];
    ground.roof = { ...newRoof('gable'), pitch: 45 };
    currentProject.set(project);
    expect(addAtticUnderRoof(ground.id, 'Attic')).toBe(true);
    const p = get(currentProject)!;
    expect(p.floors).toHaveLength(2);
    const attic = p.floors.find(f => f.id === p.activeFloorId)!;
    expect(attic.name).toBe('Attic');
    expect(attic.walls.length).toBeGreaterThan(0);
    expect(attic.walls.every(w => w.height === ATTIC_KNEE_WALL)).toBe(true);
    expect(attic.roof).toEqual({ ...newRoof('gable'), pitch: 45, eaveHeight: ATTIC_KNEE_WALL });
    expect(p.floors.find(f => f.id === ground.id)!.roof).toBeUndefined();
    // The attic's rooms get sloped ceilings.
    expect(slopeLines(attic).clear.map(c => c.height)).toEqual([200]);
    undo();
    const back = get(currentProject)!;
    expect(back.floors).toHaveLength(1);
    expect(back.floors[0].roof).toEqual({ ...newRoof('gable'), pitch: 45 });
  });

  it('does nothing under a flat roof', () => {
    const project = roomProject();
    project.floors[0].roof = newRoof('flat');
    currentProject.set(project);
    expect(addAtticUnderRoof(project.floors[0].id, 'Attic')).toBe(false);
    expect(get(currentProject)!.floors).toHaveLength(1);
  });
});
