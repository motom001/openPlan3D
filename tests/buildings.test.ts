import { describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import type { Floor, Project } from '$lib/models/types';
import { addFloor, createDefaultFloor, createDefaultProject, currentProject, loadProject, removeFloor, undo } from '$lib/stores/project';
import { addBuilding, editSite, removeBuilding, renameBuilding, setActiveBuilding, unlockBuilding } from '$lib/stores/buildings';
import { activeBuilding, activeBuildingFloors, contextFloor, floorForBuilding, onSite, otherBuildingFloors, sameBuildingFloors, siteFloor } from '$lib/utils/buildings';
import { otherBuildingPlacements } from '$lib/utils/plot3d';
import { readProject } from '$lib/utils/projectValidation';
import { floorBelow, stairRises } from '$lib/utils/stairLevels';
import { getFloorBelow } from '$lib/utils/floors';

function floor(id: string, level: number, buildingId?: string, elevation?: number): Floor {
  return { ...createDefaultFloor(level), id, name: id, ...(buildingId ? { buildingId } : {}), ...(elevation !== undefined ? { elevation } : {}) };
}

/** A house with three floors, a carport with one, and the plot boundary. */
function plot(): Project {
  const project = createDefaultProject('Plot');
  project.buildings = [{ id: 'house', name: 'House' }, { id: 'carport', name: 'Carport' }, { id: 'shed', name: 'Shed', locked: true }];
  project.floors = [floor('h0', 0, 'house'), floor('h1', 1, 'house', 280), floor('h2', 2, 'house', 560), floor('c0', 0, 'carport'), floor('s0', 0, 'shed')];
  project.activeFloorId = 'h1';
  project.site = { id: 'site', boundary: [{ x: -1000, y: -1000 }, { x: 3000, y: -1000 }, { x: 3000, y: 2000 }], terrain: { kept: true } };
  return project;
}

describe('reading a plot', () => {
  it('keeps buildings, site and fields of later stages, and files floors without a building under the first', () => {
    const raw = JSON.parse(JSON.stringify(plot()));
    delete raw.floors[0].buildingId;
    raw.site.links = [{ buildingIds: ['house', 'carport'] }];
    const project = readProject(raw);
    expect(project.buildings?.map(b => b.id)).toEqual(['house', 'carport', 'shed']);
    expect(project.floors[0].buildingId).toBe('house');
    expect(project.activeBuildingId).toBe('house');
    expect(project.site).toMatchObject({ id: 'site', terrain: { kept: true }, links: [{ buildingIds: ['house', 'carport'] }] });
  });

  it('opens old projects of one building unchanged', () => {
    const project = readProject(JSON.parse(JSON.stringify(createDefaultProject('Old'))));
    expect(project.buildings).toBeUndefined();
    expect(project.floors.every(f => f.buildingId === undefined)).toBe(true);
    expect(activeBuildingFloors(project)).toEqual(project.floors);
  });

  it('refuses broken buildings and boundaries', () => {
    const twice = { ...JSON.parse(JSON.stringify(plot())), buildings: [{ id: 'a', name: 'A' }, { id: 'a', name: 'B' }] };
    expect(() => readProject(twice)).toThrow(/duplicates another building/);
    const bad = { ...JSON.parse(JSON.stringify(plot())), site: { id: 's', boundary: [{ x: 'no', y: 0 }] } };
    expect(() => readProject(bad)).toThrow(/site.boundary/);
  });
});

describe('floors stay inside their building', () => {
  it('stacks stairs and the floor below per building', () => {
    const project = plot();
    expect(sameBuildingFloors(project.floors, 'c0').map(f => f.id)).toEqual(['c0']);
    expect(floorBelow(project.floors, 'h1')?.id).toBe('h0');
    expect(floorBelow(project.floors, 'c0')).toBeUndefined();
    expect(stairRises(project.floors, 'h1')).toEqual({ up: 280, down: 280 });
    expect(getFloorBelow({ ...project, activeFloorId: 'c0' })).toBeNull();
  });

  it('shows the matching floor of each other building beside the active one', () => {
    const project = plot();
    expect(otherBuildingFloors(project).map(entry => [entry.building.id, entry.floor.id])).toEqual([['carport', 'c0'], ['shed', 's0']]);
    expect(contextFloor([floor('a', 1), floor('b', 3)], 0)?.id).toBe('a');
    expect(contextFloor([floor('a', 1), floor('b', 3)], 2)?.id).toBe('a');
  });

  it('places the other buildings in 3D at their own height', () => {
    const project = plot();
    const active = project.floors.find(f => f.id === 'h1')!;
    expect(otherBuildingPlacements(project, active, false).map(p => [p.floor.id, p.yOffset])).toEqual([['c0', -280], ['s0', -280]]);
    expect(otherBuildingPlacements(project, active, true).map(p => p.yOffset)).toEqual([0, 0]);
  });
});

describe('switching and editing buildings', () => {
  it('switches to the same level, else the ground floor; never to a locked building', () => {
    loadProject(plot());
    expect(floorForBuilding(get(currentProject)!, 'carport')?.id).toBe('c0');
    setActiveBuilding('carport');
    expect(get(currentProject)!.activeFloorId).toBe('c0');
    expect(get(currentProject)!.activeBuildingId).toBe('carport');
    setActiveBuilding('shed');
    expect(activeBuilding(get(currentProject))?.id).toBe('carport');
  });

  it('adds floors to the building being edited only', () => {
    loadProject(plot());
    setActiveBuilding('carport');
    addFloor(undefined, 'empty');
    const p = get(currentProject)!;
    const added = p.floors.find(f => f.id === p.activeFloorId)!;
    expect(added).toMatchObject({ buildingId: 'carport', level: 1 });
    removeFloor(added.id);
    expect(get(currentProject)!.activeFloorId).toBe('c0');
    // The last floor of a building stays.
    removeFloor('c0');
    expect(get(currentProject)!.floors.some(f => f.id === 'c0')).toBe(true);
  });

  it('turns a plan of one building into a plot with one undo step each', () => {
    loadProject(createDefaultProject('Mine'));
    const first = get(currentProject)!.floors[0].id;
    addBuilding('Carport', 'Main building');
    let p = get(currentProject)!;
    expect(p.buildings?.map(b => b.name)).toEqual(['Main building', 'Carport']);
    expect(p.floors.find(f => f.id === first)?.buildingId).toBe(p.buildings![0].id);
    expect(activeBuilding(p)?.name).toBe('Carport');
    renameBuilding(p.buildings![1].id, '  Garage ');
    expect(get(currentProject)!.buildings![1].name).toBe('Garage');
    removeBuilding(get(currentProject)!.buildings![1].id);
    p = get(currentProject)!;
    expect(p.buildings?.map(b => b.name)).toEqual(['Main building']);
    expect(p.activeFloorId).toBe(first);
    undo(); undo();
    expect(get(currentProject)!.buildings?.map(b => b.name)).toEqual(['Main building', 'Carport']);
    undo();
    expect(get(currentProject)!.buildings).toBeUndefined();
  });
});

describe('the plot as a level of its own (#204)', () => {
  it('makes the plot level once, switches to it and back, with one undo step', () => {
    loadProject(createDefaultProject('Mine'));
    const first = get(currentProject)!.floors[0].id;
    editSite('Plot', 'Main building');
    let p = get(currentProject)!;
    const ground = siteFloor(p)!;
    expect(ground).toMatchObject({ name: 'Plot', buildingId: p.site!.id, level: 0 });
    expect(onSite(p)).toBe(true);
    expect(activeBuilding(p)).toBeUndefined();
    expect(p.activeBuildingId).toBe(p.site!.id);
    // The plot has one level; the house is shown beside it.
    addFloor(undefined, 'empty');
    expect(get(currentProject)!.floors).toHaveLength(2);
    expect(otherBuildingFloors(p).map(e => e.floor.id)).toEqual([first]);
    setActiveBuilding(p.buildings![0].id);
    p = get(currentProject)!;
    expect(p.activeFloorId).toBe(first);
    // From a building the plot's level is context without a name.
    expect(otherBuildingFloors(p)).toEqual([{ building: { id: p.site!.id, name: '' }, floor: ground }]);
    setActiveBuilding(p.site!.id);
    expect(get(currentProject)!.activeFloorId).toBe(ground.id);
    undo();
    expect(siteFloor(get(currentProject))).toBeUndefined();
    expect(get(currentProject)!.buildings).toBeUndefined();
  });

  it('keeps the plot level when reading a file and refuses a second one', () => {
    const project = plot();
    project.floors.push(floor('g', 0, 'site'));
    const read = readProject(JSON.parse(JSON.stringify(project)));
    expect(read.floors.find(f => f.id === 'g')?.buildingId).toBe('site');
    const twice = JSON.parse(JSON.stringify(project));
    twice.floors.push(floor('g2', 0, 'site'));
    expect(() => readProject(twice)).toThrow(/more than one floor of the plot/);
  });
});

describe('unlocking a building the host handed over locked', () => {
  it('unlocks it as one Undo step, after which it can be switched to', () => {
    loadProject(plot());
    setActiveBuilding('shed');
    expect(activeBuilding(get(currentProject))?.id).toBe('house');
    unlockBuilding('shed');
    expect(get(currentProject)!.buildings!.find(b => b.id === 'shed')?.locked).toBe(false);
    setActiveBuilding('shed');
    expect(activeBuilding(get(currentProject))?.id).toBe('shed');
    undo();
    undo();
    expect(get(currentProject)!.buildings!.find(b => b.id === 'shed')?.locked).toBe(true);
  });
});
