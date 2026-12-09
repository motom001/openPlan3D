import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { translate } from '../src/lib/i18n';
import { furnitureName } from '../src/lib/i18n/furnitureNames';
import { furnitureCatalog, getCatalogItem } from '../src/lib/utils/furnitureCatalog';
import { searchObjects } from '../src/lib/utils/objectSearch';
import { defaultFurnitureElevation } from '../src/lib/utils/furnitureElevation';
import { headingsOfFurniture, objectKinds } from '../src/lib/utils/objectTaxonomy';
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

describe('network (DomusVox network topic)', () => {
  it('sits under the network heading with a model and an icon', () => {
    const ids = heading('network');
    expect(ids).toEqual(expect.arrayContaining(['network_socket', 'wifi_access_point', 'router', 'network_switch']));
    for (const id of ids) {
      const def = getCatalogItem(id)!;
      expect(createServiceModel(id, new THREE.Group(), def.width, def.depth, def.height, def.color), id).toBe(true);
      expect(serviceIconDrawers[id], id).toBeTypeOf('function');
    }
  });
});

describe('finding them in German', () => {
  const found = (query: string) => searchObjects(query, furnitureCatalog, item => ({
    names: [furnitureName(item.id, 'de'), item.name],
    labels: headingsOfFurniture(item.id).flatMap(entry => [translate('de', entry.label), translate('en', entry.label)]),
  })).map(item => item.id);

  it('finds the network socket by "netz" and "LAN", radiators by "Heizung", fans by "Lüftung"', () => {
    expect(found('netz')).toContain('network_socket');
    expect(found('LAN')).toContain('network_socket');
    expect(found('Heizung')).toEqual(expect.arrayContaining(['radiator', 'gas_boiler', 'underfloor_manifold']));
    expect(found('Heizkörper')).toContain('radiator');
    expect(found('Lüftung')).toEqual(expect.arrayContaining(['wall_fan', 'ventilation_unit']));
    expect(found('Lüfter')).toContain('wall_fan');
  });
});
