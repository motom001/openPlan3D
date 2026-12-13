import { beforeEach, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { currentProject, loadProject, undo } from '$lib/stores/project';
import { setFloorBuildUp } from '$lib/stores/floorBuildUp';
import { readProject } from '$lib/utils/projectValidation';
import { BUILD_UP_TEMPLATES, buildUpTemplate, derivedFromBuildUp, hasUnderfloorHeating, layerBar, ordered, sumOf } from '$lib/utils/buildUp';
import { roomProject } from './fixtures/project';

// Floor and ceiling build-up of a floor (#354).
beforeEach(() => loadProject(roomProject()));
const project = () => get(currentProject)!;

it('every template is a floor part on a ceiling part, with sane thicknesses', () => {
  for (const template of BUILD_UP_TEMPLATES) {
    const layers = buildUpTemplate(template);
    expect(ordered(layers), template).toEqual(layers);
    expect(layers.some(l => l.part === 'floor') && layers.some(l => l.part === 'ceiling'), template).toBe(true);
    expect(layers.every(l => l.thickness > 0), template).toBe(true);
    expect(sumOf(layers), template).toBeGreaterThan(20);
    expect(sumOf(layers), template).toBeLessThan(55);
  }
  expect(hasUnderfloorHeating({ buildUp: buildUpTemplate('solidHeating') })).toBe(true);
  expect(hasUnderfloorHeating({ buildUp: buildUpTemplate('groundSlabHeating') })).toBe(true);
  expect(hasUnderfloorHeating({ buildUp: buildUpTemplate('solid') })).toBe(false);
});

it('the layers give the ceiling thickness, what it is built of and the floor insulation', () => {
  expect(derivedFromBuildUp(buildUpTemplate('solid'))).toEqual({ slabThickness: 32.6, slabMaterial: 'concrete', floorInsulation: { material: 'impact_sound', thickness: 3 } });
  expect(derivedFromBuildUp(buildUpTemplate('timberPugging'))).toMatchObject({ slabMaterial: 'wood' });
  expect(derivedFromBuildUp(buildUpTemplate('groundSlab')).floorInsulation).toEqual({ material: 'xps', thickness: 8 });
  expect(derivedFromBuildUp([])).toEqual({});
  expect(layerBar(buildUpTemplate('solid'))).toMatch(/^linear-gradient\(180deg, #c08a52 0\.0%/);
});

it('sets the layers in one undo step, floor part first, and moves the floors above', () => {
  const floor = project().floors[0];
  const layers = buildUpTemplate('solidHeating');
  setFloorBuildUp(floor.id, [...layers.filter(l => l.part === 'ceiling'), ...layers.filter(l => l.part === 'floor')]);
  const saved = project().floors[0];
  expect(saved.buildUp).toEqual(buildUpTemplate('solidHeating'));
  expect(saved.slabThickness).toBe(35.6);
  expect(saved.slabMaterial).toBe('concrete');
  undo();
  expect(project().floors[0]).not.toHaveProperty('buildUp');
  expect(project().floors[0]).not.toHaveProperty('slabThickness');
});

it('refuses invalid layers and keeps the fields they gave when cleared', () => {
  const floor = project().floors[0];
  setFloorBuildUp(floor.id, [{ material: 'straw' as never, thickness: 5, part: 'floor' }]);
  setFloorBuildUp(floor.id, [{ material: 'concrete', thickness: 0, part: 'ceiling' }]);
  setFloorBuildUp(floor.id, [{ material: 'concrete', thickness: 5, part: 'wall' as never }]);
  expect(project().floors[0]).not.toHaveProperty('buildUp');
  setFloorBuildUp(floor.id, buildUpTemplate('timber'));
  setFloorBuildUp(floor.id, []);
  expect(project().floors[0]).not.toHaveProperty('buildUp');
  expect(project().floors[0].slabMaterial).toBe('wood');
});

it('reads a build-up from a project file and rejects unknown values', () => {
  const file = JSON.parse(JSON.stringify(project()));
  file.floors[0].buildUp = buildUpTemplate('groundSlab');
  expect(readProject(JSON.parse(JSON.stringify(file))).floors[0].buildUp).toEqual(buildUpTemplate('groundSlab'));
  file.floors[0].buildUp[0].material = 'straw';
  expect(() => readProject(JSON.parse(JSON.stringify(file)))).toThrow(/buildUp\[0\]\.material/);
  file.floors[0].buildUp[0] = { material: 'concrete', thickness: -1, part: 'floor' };
  expect(() => readProject(JSON.parse(JSON.stringify(file)))).toThrow(/buildUp\[0\]\.thickness/);
});
