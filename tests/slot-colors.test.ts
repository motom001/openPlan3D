import { describe, expect, it } from 'vitest';
import { validateCustomModelDefinitions } from '../src/lib/utils/customModelDefinitions';
import { readProject } from '../src/lib/utils/projectValidation';
import { createDefaultProject } from '../src/lib/stores/project';

const definition = { id: 'model-1', name: 'Wardrobe', assetName: 'model-1.glb', sourceFilename: 'w.glb',
  sha256: 'c'.repeat(64), byteLength: 1000, width: 100, depth: 58, height: 236 };

describe('colour per part of a custom model', () => {
  it('accepts colour slots on a model definition and refuses broken ones', () => {
    expect(() => validateCustomModelDefinitions([{ ...definition,
      colorSlots: [{ slot: 'front', name: 'Fronts', options: [{ name: 'Oak', color: '#c8a57a' }] }] }])).not.toThrow();
    expect(() => validateCustomModelDefinitions([{ ...definition,
      colorSlots: [{ slot: 'front', name: 'Fronts', options: [{ name: 'Oak', color: 'oak' }] }] }])).toThrow(/slot colour/);
  });

  it('keeps chosen slot colours on a placed piece and refuses others', () => {
    const project = JSON.parse(JSON.stringify(createDefaultProject('Plan')));
    project.floors[0].furniture.push({ id: 'f', catalogId: 'wardrobe', position: { x: 0, y: 0 }, rotation: 0,
      scale: { x: 1, y: 1, z: 1 }, slotColors: { body: '#f2f1ed', front: '#c8a57a' } });
    expect(readProject(project).floors[0].furniture.at(-1)?.slotColors).toEqual({ body: '#f2f1ed', front: '#c8a57a' });
    project.floors[0].furniture.at(-1).slotColors = { front: 'url(x)' };
    expect(() => readProject(project)).toThrow(/slotColors/);
  });
});
