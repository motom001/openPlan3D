import { describe, expect, it } from 'vitest';
import { readHostCatalog } from '../src/lib/services/hostCatalog';
import { validateCustomModelDefinitions } from '../src/lib/utils/customModelDefinitions';
import { drawFurnitureDoors, furnitureDoors } from '../src/lib/utils/furnitureDoors';
import { furnitureSvg } from '../src/lib/utils/furnitureSvg';
import type { CustomModelDef, FurnitureItem, Project } from '../src/lib/models/types';

const definition: CustomModelDef = { id: 'model-1', name: 'Office cabinet', assetName: 'model-1.glb', sourceFilename: 's.glb',
  sha256: 'c'.repeat(64), byteLength: 1000, width: 80, depth: 42, height: 197 };

/** Records the lines and arcs a drawing makes, in the order it makes them. */
function recorder() {
  const calls: (string | number | boolean)[][] = [];
  const ctx = new Proxy({}, {
    get: (_, name: string) => (...args: (string | number | boolean)[]) => { if (['moveTo', 'lineTo', 'arc'].includes(name)) calls.push([name, ...args]); },
    set: () => true,
  }) as CanvasRenderingContext2D;
  return { ctx, calls };
}

describe('doors of a cupboard on the plan', () => {
  it('reads the doors of a host catalog entry and leaves out broken ones', () => {
    const base = 'https://home.example/plan/editor?embed=1';
    const origins = ['https://home.example'];
    const entry = { id: 'furniture_home:office_cabinet', name: 'Office cabinet', width: 80, depth: 42, height: 197,
      model: '/m/office-cabinet.glb', sha256: 'a'.repeat(64) };
    const read = (doors: unknown) => readHostCatalog([{ ...entry, doors }], base, origins).items[0].doors;
    expect(read({ swing: ['left', 'right'] })).toEqual({ swing: ['left', 'right'] });
    expect(read({ slide: 2 })).toEqual({ slide: 2 });
    expect(read({ swing: ['up'] })).toBeUndefined();
    expect(read({ swing: [] })).toBeUndefined();
    expect(read({ slide: 1 })).toBeUndefined();
    expect(read({ swing: ['left'], slide: 2 })).toBeUndefined();
    expect(read(undefined)).toBeUndefined();
  });

  it('keeps the doors with the model and refuses broken ones', () => {
    expect(() => validateCustomModelDefinitions([{ ...definition, doors: { swing: ['left', 'right'] } }])).not.toThrow();
    expect(() => validateCustomModelDefinitions([{ ...definition, doors: { slide: 9 } }])).toThrow(/Doors/);
  });

  it('finds the doors of a placed piece through its model', () => {
    const project = { customModels: [{ ...definition, doors: { swing: ['left'] } }] } as unknown as Project;
    const piece = { customModelId: 'model-1' } as FurnitureItem;
    expect(furnitureDoors(piece, project)).toEqual({ swing: ['left'] });
    expect(furnitureDoors({ catalogId: 'wardrobe' } as FurnitureItem, project)).toBeUndefined();
  });

  it('draws each leaf open at its hinge in front of the piece, with its swing', () => {
    const { ctx, calls } = recorder();
    // 80 wide, 40 deep: the front is the lower edge at y = 20, each leaf 40 wide.
    drawFurnitureDoors(ctx, 80, 40, { swing: ['left', 'right'] });
    expect(calls).toEqual([
      ['moveTo', -40, 20], ['lineTo', -40, 60], ['arc', -40, 20, 40, 0, Math.PI / 2, false],
      ['moveTo', 40, 20], ['lineTo', 40, 60], ['arc', 40, 20, 40, Math.PI, Math.PI / 2, true],
    ]);
  });

  it('draws sliding panels as tracks inside the front, and the doors in the SVG export too', () => {
    const { ctx, calls } = recorder();
    drawFurnitureDoors(ctx, 120, 40, { slide: 2 });
    const ys = calls.map(call => call[2] as number);
    expect(ys.every(y => y < 20)).toBe(true);
    expect(new Set(ys).size).toBe(2);
    expect(furnitureSvg('custom-model', 80, 40, '#888888', { swing: ['left', 'right'] }))
      .not.toEqual(furnitureSvg('custom-model', 80, 40, '#888888'));
  });
});
