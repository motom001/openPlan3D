import { describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { addFloor, createDefaultProject, currentProject, loadProject, setActiveFloor, undo } from '$lib/stores/project';
import { chooseServiceLine } from '$lib/stores/serviceLineDrawing';
import { placeRiser, removeRiser, setRiserOutlet, updateRiser } from '$lib/stores/risers';
import { riserFloors, risersOnFloor, snapToRiser, hitTestRiser } from '$lib/utils/risers';
import { serviceLineChoice, hiddenServiceLineLayers } from '$lib/utils/serviceLines';
import { readProject } from '$lib/utils/projectValidation';
import { buildServiceLineGroup } from '$lib/utils/serviceLines3d';

/** A house with three floors, the ground floor active. */
function house() {
  loadProject(createDefaultProject('Risers'));
  addFloor('Upper', 'empty'); addFloor('Attic', 'empty');
  const floors = get(currentProject)!.floors;
  setActiveFloor(floors[0].id);
  return floors.map(f => f.id);
}

describe('risers (#340)', () => {
  it('run through the whole building from the floor they are kept on, and show on each floor', () => {
    const [ground, upper, attic] = house();
    chooseServiceLine(serviceLineChoice('water-waste')!);
    setActiveFloor(upper);
    const id = placeRiser({ x: 100, y: 50 })!;
    const project = get(currentProject)!;
    // Kept on the lowest floor, up to the highest, whichever floor it was placed on.
    expect(project.floors.find(f => f.id === ground)!.risers).toEqual([{ id, kind: 'water', medium: 'waste', position: { x: 100, y: 50 }, toFloorId: attic }]);
    expect(risersOnFloor(project, ground).map(r => r.role)).toEqual(['start']);
    expect(risersOnFloor(project, upper).map(r => r.role)).toEqual(['through']);
    expect(risersOnFloor(project, attic).map(r => r.role)).toEqual(['end']);
    expect(riserFloors(project.floors, ground, { toFloorId: attic }).map(f => f.id)).toEqual([ground, upper, attic]);
    // One undo removes it again.
    undo();
    expect(get(currentProject)!.floors.find(f => f.id === ground)!.risers).toBeUndefined();
  });

  it('change floors, outlets and kind, each as one undo step', () => {
    const [ground, upper, attic] = house();
    chooseServiceLine(serviceLineChoice('water-cold')!);
    const id = placeRiser({ x: 0, y: 0 })!;
    updateRiser(id, { fromFloorId: upper });
    let project = get(currentProject)!;
    expect(project.floors.find(f => f.id === ground)!.risers).toBeUndefined();
    expect(project.floors.find(f => f.id === upper)!.risers![0].id).toBe(id);
    expect(risersOnFloor(project, ground)).toEqual([]);
    setRiserOutlet(id, upper, 28);
    expect(risersOnFloor(get(currentProject), upper)[0].outlet).toBe(28);
    setRiserOutlet(id, upper, undefined);
    expect(get(currentProject)!.floors.find(f => f.id === upper)!.risers![0].outlets).toBeUndefined();
    updateRiser(id, { kind: 'heating' });
    expect(get(currentProject)!.floors.find(f => f.id === upper)!.risers![0].medium).toBeUndefined();
    undo();
    expect(get(currentProject)!.floors.find(f => f.id === upper)!.risers![0]).toMatchObject({ kind: 'water', medium: 'cold' });
    removeRiser(id);
    project = get(currentProject)!;
    expect(project.floors.every(f => !f.risers)).toBe(true);
    void attic;
  });

  it('are hit, snapped onto and drawn in 3D only where their layer is on', () => {
    const [ground] = house();
    chooseServiceLine(serviceLineChoice('electrical')!);
    placeRiser({ x: 200, y: 200 });
    const seen = risersOnFloor(get(currentProject), ground);
    const on = { ...hiddenServiceLineLayers(), electrical: true };
    expect(hitTestRiser({ x: 203, y: 201 }, seen, on, 1)).toBe(seen[0].riser.id);
    expect(hitTestRiser({ x: 203, y: 201 }, seen, hiddenServiceLineLayers(), 1)).toBeNull();
    expect(snapToRiser({ x: 205, y: 196 }, seen, on, 1)).toEqual({ x: 200, y: 200 });
    expect(snapToRiser({ x: 260, y: 196 }, seen, on, 1)).toEqual({ x: 260, y: 196 });
    expect(buildServiceLineGroup([], on, seen, 280).children.length).toBe(2);
    expect(buildServiceLineGroup([], hiddenServiceLineLayers(), seen, 280).children.length).toBe(0);
  });

  it('are read from files; a top floor that is gone makes the riser end on its own floor', () => {
    const [ground, upper] = house();
    chooseServiceLine(serviceLineChoice('gas')!);
    placeRiser({ x: 10, y: 10 });
    const project = structuredClone(get(currentProject)!);
    expect(readProject(structuredClone(project)).floors[0].risers![0].toFloorId).toBe(project.floors[2].id);
    const broken = structuredClone(project);
    broken.floors = broken.floors.filter(f => f.id !== project.floors[2].id);
    expect(readProject(broken).floors.find(f => f.id === ground)!.risers![0].toFloorId).toBe(ground);
    const bad = structuredClone(project);
    (bad.floors[0].risers![0] as any).kind = 'steam';
    expect(() => readProject(bad)).toThrow('risers[0].kind');
    void upper;
  });
});
