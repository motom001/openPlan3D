import { describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { createDefaultProject, currentProject, loadProject, undo } from '$lib/stores/project';
import { addBuilding, linkBuilding, removeBuilding } from '$lib/stores/buildings';
import { linkLines } from '$lib/utils/buildingLinks';
import { readProject } from '$lib/utils/projectValidation';

function plot() {
  loadProject(createDefaultProject('Mine'));
  get(currentProject)!.floors[0].walls = [{ id: 'w', start: { x: 0, y: 0 }, end: { x: 1000, y: 0 }, thickness: 20, height: 280, color: '#fff' }];
  const garage = addBuilding('Garage', 'House', 'garage')!;
  const walkway = addBuilding('Walkway', 'House', 'carport')!;
  const house = get(currentProject)!.buildings![0];
  return { house, garage, walkway };
}

describe('link buildings (#204)', () => {
  it('joins two buildings as one undo step and draws a line to each', () => {
    const { house, garage, walkway } = plot();
    linkBuilding(walkway.id, [house.id, garage.id]);
    expect(get(currentProject)!.buildings!.find(b => b.id === walkway.id)!.links).toEqual([house.id, garage.id]);
    expect(linkLines(get(currentProject))).toHaveLength(2);
    undo();
    expect(get(currentProject)!.buildings!.find(b => b.id === walkway.id)!.links).toBeUndefined();
  });

  it('refuses to join a building to itself or the same building twice', () => {
    const { house, walkway } = plot();
    linkBuilding(walkway.id, [walkway.id, house.id]);
    linkBuilding(walkway.id, [house.id, house.id]);
    expect(get(currentProject)!.buildings!.find(b => b.id === walkway.id)!.links).toBeUndefined();
  });

  it('drops the link when a joined building is removed, and keeps the link building', () => {
    const { house, garage, walkway } = plot();
    linkBuilding(walkway.id, [house.id, garage.id]);
    removeBuilding(garage.id);
    const left = get(currentProject)!.buildings!.find(b => b.id === walkway.id)!;
    expect(left.links).toBeUndefined();
  });

  it('reads links from a file and rejects unknown buildings', () => {
    const { house, garage, walkway } = plot();
    linkBuilding(walkway.id, [house.id, garage.id]);
    const saved = JSON.parse(JSON.stringify(get(currentProject)));
    expect(readProject(saved).buildings!.find(b => b.id === walkway.id)!.links).toEqual([house.id, garage.id]);
    saved.buildings.find((b: { id: string }) => b.id === walkway.id).links = [house.id, 'gone'];
    expect(() => readProject(saved)).toThrow(/links/);
  });
});
