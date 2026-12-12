import { describe, expect, it } from 'vitest';
import { drainHeight, hasDrain } from '$lib/utils/drainHeight';
import { readProject } from '$lib/utils/projectValidation';
import { createDefaultProject } from '$lib/stores/project';

describe('drain height of a device', () => {
  it('is the usual one unless the device carries its own', () => {
    expect(drainHeight({ catalogId: 'sink_k' })).toBe(55);
    expect(drainHeight({ catalogId: 'washer', drainHeight: 72 })).toBe(72);
    expect(drainHeight({ catalogId: 'shower', drainHeight: 0 })).toBe(0);
    expect(drainHeight({ catalogId: 'sofa' })).toBeUndefined();
    expect(hasDrain({ catalogId: 'toilet' })).toBe(true);
    expect(hasDrain({ catalogId: 'bed' })).toBe(false);
  });

  it('is kept when a plan is read, and a height out of range is refused', () => {
    const project: any = createDefaultProject('Plot');
    const item = { id: 'f1', catalogId: 'washer', position: { x: 0, y: 0 }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, drainHeight: 60 };
    project.floors[0].furniture = [item];
    expect(readProject(JSON.parse(JSON.stringify(project))).floors[0].furniture[0].drainHeight).toBe(60);
    project.floors[0].furniture = [{ ...item, drainHeight: 500 }];
    expect(() => readProject(JSON.parse(JSON.stringify(project)))).toThrow(/drainHeight/);
  });
});

describe('drain height in the handoff format', () => {
  it('goes out in metres and comes back in cm; a height out of range is left out', async () => {
    const { readFileSync } = await import('node:fs');
    const { projectToPreparedRoomPlan } = await import('$lib/utils/interchange');
    const { createProjectFromRoomPlan } = await import('$lib/utils/roomplanImport');
    const data = JSON.parse(readFileSync(new URL('./fixtures/handoff-roomplan.json', import.meta.url), 'utf8'));
    data.objects[0].drainHeight = 0.72;
    const project = createProjectFromRoomPlan(data, 'Floor plan');
    expect(project.floors[0].furniture[0].drainHeight).toBe(72);
    const back = projectToPreparedRoomPlan(project) as { objects: { drainHeight?: number }[] };
    expect(back.objects[0].drainHeight).toBe(0.72);
    data.objects[0].drainHeight = 5;
    expect(createProjectFromRoomPlan(data, 'Floor plan').floors[0].furniture[0].drainHeight).toBeUndefined();
  });
});
