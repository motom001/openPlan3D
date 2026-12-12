import { describe, expect, it } from 'vitest';
import { planExtras } from '$lib/embed/extras';
import { getCatalogItem } from '$lib/utils/furnitureCatalog';
import type { FurnitureItem, Room } from '$lib/models/types';
import { roomProject } from './fixtures/project';

const piece = (id: string, catalogId: string, extra: Partial<FurnitureItem> = {}): FurnitureItem =>
  ({ id, catalogId, position: { x: 100, y: 100 }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, ...extra }) as FurnitureItem;

describe('plan extras beside changed and done', () => {
  it('gives each room a point inside it and each piece the size the editor draws', () => {
    const project = roomProject();
    const floor = project.floors[0];
    floor.rooms = [{ id: 'r1', name: 'Wohnzimmer', walls: floor.walls.map(w => w.id), floorTexture: 'light-oak', area: 12 } as Room];
    const catalogId = 'bed_queen', catalog = getCatalogItem(catalogId)!;
    floor.furniture = [
      piece('f1', catalogId),
      piece('f2', catalogId, { width: catalog.width + 10 }),
      piece('f3', catalogId, { scale: { x: 2, y: 1, z: 1 } }),
    ];
    const extras = planExtras(project);
    expect(extras.rooms).toHaveLength(1);
    const [room] = extras.rooms;
    expect(room).toMatchObject({ id: 'r1', floorId: floor.id });
    expect(room.inside.x).toBeGreaterThan(0); expect(room.inside.x).toBeLessThan(400);
    expect(room.inside.y).toBeGreaterThan(0); expect(room.inside.y).toBeLessThan(300);
    expect(extras.furniture).toEqual([
      { id: 'f1', floorId: floor.id, width: catalog.width, depth: catalog.depth, height: catalog.height },
      { id: 'f2', floorId: floor.id, width: catalog.width + 10, depth: catalog.depth, height: catalog.height },
      { id: 'f3', floorId: floor.id, width: catalog.width * 2, depth: catalog.depth, height: catalog.height },
    ]);
  });

  it('leaves out a room without an outline', () => {
    const project = roomProject();
    project.floors[0].rooms = [{ id: 'gone', name: '', walls: [], floorTexture: 'light-oak', area: 0 } as Room];
    expect(planExtras(project).rooms).toEqual([]);
  });
});
