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
