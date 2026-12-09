import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getCatalogItem } from '../src/lib/utils/furnitureCatalog';
import { defaultFurnitureElevation } from '../src/lib/utils/furnitureElevation';
import { objectKinds } from '../src/lib/utils/objectTaxonomy';
import { createServiceModel, serviceIconDrawers } from '../src/lib/utils/serviceModels3d';

const heading = (id: string) => objectKinds.find(h => h.id === id)!.furniture;

describe('heating and ventilation (DomusVox topics)', () => {
  it('sits under the headings the host topics open at', () => {
    expect(heading('heating')).toEqual(expect.arrayContaining(['radiator', 'towel_radiator', 'underfloor_manifold', 'gas_boiler']));
    expect(heading('ventilation')).toEqual(expect.arrayContaining(['wall_fan', 'ventilation_unit']));
  });

  it('has a 3D model with its back on the wall and a plan icon for every item', () => {
    for (const id of [...heading('heating'), ...heading('ventilation')]) {
      const def = getCatalogItem(id)!;
      const group = new THREE.Group();
      expect(createServiceModel(id, group, def.width, def.depth, def.height, def.color), id).toBe(true);
      const box = new THREE.Box3().setFromObject(group);
      expect(box.isEmpty(), id).toBe(false);
      expect(box.max.z, id).toBeLessThanOrEqual(def.depth / 2 + 2);
      expect(serviceIconDrawers[id], id).toBeTypeOf('function');
    }
    expect(createServiceModel('sofa', new THREE.Group(), 1, 1, 1, '#fff')).toBe(false);
  });

  it('hangs wall items at their usual height', () => {
    const at = (id: string) => defaultFurnitureElevation({ catalogId: id, height: getCatalogItem(id)!.height } as never);
    expect(at('radiator')).toBe(15);
    expect(at('gas_boiler')).toBe(120);
    expect(at('wall_fan')).toBe(200);
    expect(at('ventilation_unit')).toBe(0);
  });
});
