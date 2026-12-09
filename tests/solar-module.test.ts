import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getCatalogItem } from '../src/lib/utils/furnitureCatalog';
import { createFurnitureModel } from '../src/lib/utils/furnitureModels3d';
import { tiltedPlanDepth, standFurnitureObject } from '../src/lib/utils/furnitureTilt';
import { headingsOfFurniture } from '../src/lib/utils/objectTaxonomy';
import { serviceIconDrawers } from '../src/lib/utils/serviceModels3d';
import { createSolarModule, readSolarData, solarDataOf, tiltsItself, withSolarData } from '../src/lib/utils/solarModule';

const bounds = (group: THREE.Group) => new THREE.Box3().setFromObject(group);

describe('solar module (DomusVox #584)', () => {
  it('is in the catalog, leaning 30 degrees on its stand, with a plan icon', () => {
    const def = getCatalogItem('solar_module')!;
    expect(def).toMatchObject({ category: 'Electrical', tilt: 30 });
    expect(headingsOfFurniture('solar_module').length).toBeGreaterThan(0);
    expect(serviceIconDrawers.solar_module).toBeTypeOf('function');
    expect(tiltsItself({ catalogId: 'solar_module' })).toBe(true);
    expect(tiltsItself({ catalogId: 'sofa' })).toBe(false);
  });

  it('builds its stand for the tilt: the back legs reach up to the panel', () => {
    const w = 113, d = 172, h = 30;
    for (const tilt of [0, 15, 35, 60]) {
      const group = new THREE.Group();
      createSolarModule(group, w, d, h, tilt, true);
      const box = bounds(group);
      const a = tilt * Math.PI / 180;
      expect(box.min.y, `${tilt}`).toBeCloseTo(0, 5);
      // The panel's back edge stands as high as its tilt says, above the front legs.
      expect(box.max.y, `${tilt}`).toBeCloseTo(h - 4 + d * Math.sin(a) + 4 * Math.cos(a) + 0.4 * Math.cos(a), 0);
      // Its lower front edge stays put, and it reaches back as far as the plan shows.
      expect(Math.abs(box.min.z - (d / 2 - tiltedPlanDepth(d, 0, tilt).depth)), `${tilt}`).toBeLessThan(5);
      expect(Math.abs(box.max.z - d / 2), `${tilt}`).toBeLessThan(5);
      const legs = group.children.filter(c => c instanceof THREE.Mesh && (c.geometry as THREE.BoxGeometry).parameters.width === 4
        && (c.geometry as THREE.BoxGeometry).parameters.height > 2);
      const tallest = Math.max(...legs.map(l => (l as THREE.Mesh<THREE.BoxGeometry>).geometry.parameters.height));
      expect(tallest, `${tilt}`).toBeCloseTo(Math.max(h - 4, h - 4 + d * 0.85 * Math.sin(a)), 5);
    }
  });

  it('draws only the panel when it is not on a stand', () => {
    const group = new THREE.Group();
    createSolarModule(group, 113, 172, 30, 30, false);
    expect(bounds(group).min.y).toBeCloseTo(0, 5);
    expect(group.children.filter(c => c instanceof THREE.Mesh)).toHaveLength(0);
  });

  it('comes from the catalog model with the tilt of the placed item, which then stays upright', () => {
    const def = getCatalogItem('solar_module')!;
    const flat = bounds(createFurnitureModel('solar_module', { ...def, tilt: 0 }));
    const leaning = bounds(createFurnitureModel('solar_module', { ...def, tilt: 40 }));
    expect(leaning.max.y).toBeGreaterThan(flat.max.y + 100);
    const object = new THREE.Group();
    standFurnitureObject(object, { catalogId: 'solar_module', position: { x: 0, y: 0 }, rotation: 0, tilt: 40 }, 0, 172);
    expect(object.rotation.x).toBe(0);
    standFurnitureObject(object, { catalogId: 'sofa', position: { x: 0, y: 0 }, rotation: 0, tilt: 40 }, 0, 172);
    expect(object.rotation.x).toBeCloseTo(40 * Math.PI / 180);
  });

  it('keeps peak power and mounting for the host and drops what is out of range', () => {
    expect(readSolarData({ peakPower: 430, mounting: 'stand', extra: 1 })).toEqual({ peakPower: 430, mounting: 'stand' });
    expect(readSolarData({ peakPower: -1, mounting: 'balloon' })).toEqual({});
    const project = { interchange: { version: 1 as const, blocks: {}, attributes: { m: { sku: 'x' } } } };
    const set = withSolarData(project, 'm', { peakPower: 430, mounting: 'roof' });
    expect(set.interchange.attributes).toEqual({ m: { sku: 'x', domusvoxSolar: { peakPower: 430, mounting: 'roof' } } });
    expect(project.interchange.attributes).toEqual({ m: { sku: 'x' } });
    expect(solarDataOf(set, 'm')).toEqual({ peakPower: 430, mounting: 'roof' });
    const less = withSolarData(set, 'm', { peakPower: undefined });
    expect(solarDataOf(less, 'm')).toEqual({ mounting: 'roof' });
    const none = withSolarData(withSolarData({} as { interchange?: undefined }, 'n', { mounting: 'stand' }), 'n', { mounting: undefined });
    expect(none.interchange).toEqual({ version: 1, blocks: {}, attributes: {} });
  });
});
