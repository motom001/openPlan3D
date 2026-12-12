import { describe, expect, it } from 'vitest';
import { createProjectFromRoomPlan } from '$lib/utils/roomplanImport';

const wall = (id: string, story: number) => ({
  identifier: id, story, dimensions: [4, 2.5, 0.2], category: { wall: {} },
  transform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 2, 1.25, 0, 1],
});

describe('storey elevations from a handoff file', () => {
  const capture = {
    walls: [wall('cellar', -1), wall('ground', 0)],
    doors: [], windows: [], objects: [], sections: [],
    stories: [
      { index: -1, name: 'Basement', elevation: -2 },
      { index: 0, name: 'Ground floor', elevation: 0.7 },
    ],
  };
  const project = createProjectFromRoomPlan(capture, 'Raised', { straighten: false, orthogonal: false, mergeDistance: 0 });
  const byLevel = (level: number) => project.floors.find(f => f.level === level);

  it('puts each storey where the host says, in cm above the ground', () => {
    expect(byLevel(-1)?.elevation).toBe(-200);
    expect(byLevel(0)?.elevation).toBe(70);
  });

  it('leaves a storey without one where the editor stacks it', () => {
    const plain = createProjectFromRoomPlan({ ...capture, stories: [{ index: 0, name: 'Ground floor' }] }, 'Plain', { straighten: false, orthogonal: false, mergeDistance: 0 });
    expect(plain.floors.find(f => f.level === 0)).not.toHaveProperty('elevation');
  });
});
