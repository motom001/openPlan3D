import { describe, expect, it } from 'vitest';
import { readHostCatalog } from '../src/lib/services/hostCatalog';
import { validateCustomModelDefinitions } from '../src/lib/utils/customModelDefinitions';
import { hiddenParts } from '../src/lib/utils/furnitureModelLoader';
import { modelLooks } from '../src/lib/utils/modelVariants';
import { readProject } from '../src/lib/utils/projectValidation';
import { createDefaultProject } from '../src/lib/stores/project';
import type { CustomModelDef } from '../src/lib/models/types';

const definition: CustomModelDef = { id: 'model-1', name: 'Bar stool', assetName: 'model-1.glb', sourceFilename: 's.glb',
  sha256: 'c'.repeat(64), byteLength: 1000, width: 46, depth: 40, height: 105 };
const backrest = { node: 'backrest', name: 'Backrest', on: false };

describe('optional parts of a custom model (#237)', () => {
  it('accepts optional parts on a model definition and refuses broken ones', () => {
    expect(() => validateCustomModelDefinitions([{ ...definition, optionalParts: [backrest] }])).not.toThrow();
    expect(() => validateCustomModelDefinitions([{ ...definition, optionalParts: [{ ...backrest, on: 'yes' }] }])).toThrow(/on or off/);
    expect(() => validateCustomModelDefinitions([{ ...definition, optionalParts: [backrest, backrest] }])).toThrow(/unique node/);
  });

  it('keeps a piece\'s parts and refuses others', () => {
    const project = JSON.parse(JSON.stringify(createDefaultProject('Plan')));
    project.floors[0].furniture.push({ id: 'f', catalogId: 'chair', position: { x: 0, y: 0 }, rotation: 0,
      scale: { x: 1, y: 1, z: 1 }, parts: { backrest: true } });
    expect(readProject(project).floors[0].furniture.at(-1)?.parts).toEqual({ backrest: true });
    project.floors[0].furniture.at(-1).parts = { backrest: 'on' };
    expect(() => readProject(project)).toThrow(/parts/);
  });

  it('hides a part that is off by default unless the piece switched it on', () => {
    const parts = [backrest, { node: 'armrests', name: 'Armrests', on: true }];
    expect(hiddenParts({}, parts)).toEqual(['backrest']);
    expect(hiddenParts({ parts: { backrest: true, armrests: false } }, parts)).toEqual(['armrests']);
    expect(hiddenParts({ parts: { gone: false } }, undefined)).toEqual([]);
  });
});

describe('looks of a custom model (#203)', () => {
  const look = (key: string, sha: string): CustomModelDef => ({ ...definition, id: `model-${key}`, sha256: sha.repeat(64),
    variant: { group: 'furniture_home:wardrobe', key, name: key } });
  const closed = look('closed', 'a');
  const mirror = look('mirror', 'b');

  it('validates the look of a definition', () => {
    expect(() => validateCustomModelDefinitions([closed])).not.toThrow();
    expect(() => validateCustomModelDefinitions([{ ...closed, variant: { group: 'x', key: 'Mirror!', name: 'M' } }])).toThrow(/variant/);
  });

  it('offers the host\'s looks in its order and knows which are in the project', () => {
    const host = [{ key: 'closed', name: 'Closed', sha256: 'a'.repeat(64) }, { key: 'glass', name: 'Glass', sha256: 'd'.repeat(64) },
      { key: 'mirror', name: 'Mirror', sha256: 'b'.repeat(64) }];
    expect(modelLooks([closed, mirror], 'model-closed', host)).toEqual({ current: 'closed', looks: [
      { key: 'closed', name: 'Closed', modelId: 'model-closed' }, { key: 'glass', name: 'Glass', modelId: undefined },
      { key: 'mirror', name: 'Mirror', modelId: 'model-mirror' }] });
  });

  it('offers the looks kept in the project without the host, and none for a model with one look', () => {
    expect(modelLooks([closed, mirror], 'model-mirror').looks.map(l => l.key)).toEqual(['closed', 'mirror']);
    expect(modelLooks([closed], 'model-closed').looks).toEqual([]);
    expect(modelLooks([definition], 'model-1').looks).toEqual([]);
  });

  it('reads looks and parts from a host catalog entry', () => {
    const base = 'https://home.example/plan/editor?embed=1';
    const origins = ['https://home.example'];
    const model = '/packages/furniture_home/2.5.0/models/wardrobe-closed.glb';
    const entry = { id: 'furniture_home:wardrobe', name: 'Wardrobe', width: 100, depth: 58, height: 236, model, sha256: 'a'.repeat(64),
      parts: [backrest, { node: 'Bad Name', name: 'x', on: true }],
      variants: [{ key: 'closed', name: 'Closed', model, sha256: 'a'.repeat(64) },
        { key: 'mirror', name: 'Mirror', model: '/packages/furniture_home/2.5.0/models/wardrobe-mirror.glb', sha256: 'b'.repeat(64) },
        { key: 'glass', name: 'Glass', model: 'https://elsewhere.example/w.glb', sha256: 'd'.repeat(64) }] };
    const [item] = readHostCatalog([entry], base, origins).items;
    expect(item.optionalParts).toEqual([backrest]);
    expect(item.variants?.map(v => v.key)).toEqual(['closed', 'mirror']);
    // Looks that do not start with the entry's own model are not offered.
    const [shuffled] = readHostCatalog([{ ...entry, variants: [...entry.variants].reverse() }], base, origins).items;
    expect(shuffled.variants).toBeUndefined();
  });
});
