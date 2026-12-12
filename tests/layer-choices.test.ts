import { describe, expect, it } from 'vitest';
import { allLayers, layerChoices, layerCount, type PlanLayers } from '../src/lib/utils/layerChoices';
import { hiddenServiceLineLayers } from '../src/lib/utils/serviceLines';

const layers: PlanLayers = { walls: true, doors: true, windows: true, stairs: true, columns: true, roomLabels: true, furniture: false, entourage: true,
  annotations: true, measurements: true, guides: false, textAnnotations: true, floorBelow: true };

describe('layer choices of the top bar (#347)', () => {
  it('lists the plan layers, the automatic dimensions after the dimensions, then the lines the floor holds', () => {
    const choices = layerChoices({ layers, lines: { ...hiddenServiceLineLayers(), water: true }, automaticDimensions: true, lineKinds: ['electrical', 'water'], hasFloorBelow: true });
    const keys = choices.map(choice => choice.kind === 'automaticDimensions' ? 'auto' : `${choice.kind}:${choice.key}`);
    expect(keys.slice(8, 10)).toEqual(['layer:annotations', 'auto']);
    expect(keys.slice(-2)).toEqual(['line:electrical', 'line:water']);
    expect(layerCount(choices)).toEqual({ on: 13, all: 16 });
  });

  it('does not count the floor below on the lowest floor', () => {
    const choices = layerChoices({ layers, lines: hiddenServiceLineLayers(), automaticDimensions: false, lineKinds: [], hasFloorBelow: false });
    expect(layerCount(choices)).toEqual({ on: 10, all: 13 });
  });

  it('All and None switch every layer, and only the lines the floor holds', () => {
    const lines = { ...hiddenServiceLineLayers(), gas: true };
    const none = allLayers({ layers, lines, lineKinds: ['water'] }, false);
    expect(Object.values(none.layers).every(on => !on)).toBe(true);
    expect(none.lines.gas).toBe(true);
    expect(none.automaticDimensions).toBe(false);
    const all = allLayers({ layers, lines, lineKinds: ['water'] }, true);
    expect(all.lines.water).toBe(true);
    expect(Object.values(all.layers).every(Boolean)).toBe(true);
  });
});
