import { describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import type { Door, Floor, Point, Wall } from '$lib/models/types';
import { createDefaultProject, currentProject, fillFloorFromTemplate, loadProject, undo } from '$lib/stores/project';
import { houseTemplates } from '$lib/utils/houseTemplates';
import { FIT_MAX, FIT_MIN, outlineWalls, templateInOutline } from '$lib/utils/templateInOutline';
import { doorOpeningSide } from '$lib/utils/doorStyle';
import { detectRooms } from '$lib/utils/roomDetection';

vi.mock('$app/env', () => ({ dev: true, browser: false, building: false, version: 'test' }));

/** A locked outline through the given corners. */
const outline = (corners: [number, number][]): Wall[] => corners.map(([x, y], i) => {
  const [ex, ey] = corners[(i + 1) % corners.length];
  return { id: `o${i}`, start: { x, y }, end: { x: ex, y: ey }, thickness: 36, height: 260, color: '#444444', locked: true };
});
const box = (w: number, h: number, x = 0, y = 0) => outline([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
const floorOf = (name: string): Floor => houseTemplates.find(t => t.name === name)!.create().floors[0];
const rectangular = houseTemplates.filter(t => t.name !== 'L-Shaped House').map(t => t.name);
const size = (floor: Floor) => ({ w: Math.max(...floor.walls.map(w => w.start.x)), h: Math.max(...floor.walls.map(w => w.start.y)) });

/** Where the door is, the side it opens to and the side its hinge is on, all on the plan. */
function doorOnPlan(door: Door, walls: Wall[]) {
  const w = walls.find(wall => wall.id === door.wallId)!;
  const dx = w.end.x - w.start.x, dy = w.end.y - w.start.y, length = Math.hypot(dx, dy);
  const side = doorOpeningSide(door), hinge = door.swingDirection === 'left' ? 1 : -1;
  const round = (p: Point) => ({ x: Math.round(p.x) + 0, y: Math.round(p.y) + 0 });
  return {
    opens: round({ x: -dy / length * side, y: dx / length * side }),
    hinge: round({ x: dx / length * hinge, y: dy / length * hinge }),
  };
}

describe('a template in an outline that is already there (DomusVox #856)', () => {
  it.each(rectangular)('%s keeps the outline, its rooms and its openings at every size it is offered for', name => {
    const template = floorOf(name), { w, h } = size(template), rooms = detectRooms(template.walls).length;
    for (const sx of [FIT_MIN + 0.001, 1, 1.15, FIT_MAX - 0.001]) for (const sy of [FIT_MIN + 0.001, 1, 1.15, FIT_MAX - 0.001]) {
      const walls = box(w * sx, h * sy, 120, -40), at = `${sx} × ${sy}`;
      const fitted = templateInOutline(template, walls)!;
      expect(fitted, at).not.toBeNull();
      expect(fitted.walls.slice(0, 4), at).toEqual(walls);
      expect(detectRooms(fitted.walls), at).toHaveLength(rooms);
      expect([fitted.doors.length, fitted.windows.length], at).toEqual([template.doors.length, template.windows.length]);
      // No door or window lies across a corner or a wall that meets its wall.
      for (const opening of [...fitted.doors, ...fitted.windows]) {
        const wall = fitted.walls.find(o => o.id === opening.wallId)!;
        const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y, length = Math.hypot(dx, dy);
        const centre = opening.position * length;
        for (const other of fitted.walls) {
          if (other === wall) continue;
          for (const p of [other.start, other.end]) {
            const t = ((p.x - wall.start.x) * dx + (p.y - wall.start.y) * dy) / length;
            const off = Math.abs(-(p.x - wall.start.x) * dy + (p.y - wall.start.y) * dx) / length;
            if (off > wall.thickness / 2 + 1 || t < -1 || t > length + 1) continue;
            expect(Math.abs(t - centre), `${at}: opening at ${Math.round(centre)}, wall at ${Math.round(t)}`).toBeGreaterThanOrEqual(opening.width / 2 + other.thickness / 2);
          }
        }
      }
    }
  });

  it('opens every door as in the template, whichever way the outline is drawn', () => {
    const template = floorOf('2-Bedroom House');
    const want = template.doors.map(d => doorOnPlan(d, template.walls));
    const one = box(1200, 900);
    const other = one.map(w => ({ ...w, start: w.end, end: w.start }));
    for (const walls of [one, other]) {
      const fitted = templateInOutline(template, walls)!;
      expect(fitted.doors.map(d => doorOnPlan(d, fitted.walls))).toEqual(want);
    }
  });

  it('turns a template that lies the other way', () => {
    const template = floorOf('2-Bedroom House');
    const fitted = templateInOutline(template, box(900, 1200))!;
    expect(detectRooms(fitted.walls)).toHaveLength(detectRooms(template.walls).length);
    const turn = (p: Point) => ({ x: -p.y + 0, y: p.x });
    expect(fitted.doors.map(d => doorOnPlan(d, fitted.walls)))
      .toEqual(template.doors.map(d => doorOnPlan(d, template.walls)).map(d => ({ opens: turn(d.opens), hinge: turn(d.hinge) })));
  });

  it('takes a side made of two walls', () => {
    const walls = outline([[0, 0], [700, 0], [1200, 0], [1200, 900], [0, 900]]);
    expect(templateInOutline(floorOf('2-Bedroom House'), walls)?.walls.slice(0, 5)).toEqual(walls);
  });

  it('says no to a corner cut out, a size too far off, and a template that is no rectangle', () => {
    const template = floorOf('2-Bedroom House');
    expect(templateInOutline(template, outline([[0, 0], [1200, 0], [1200, 500], [800, 500], [800, 900], [0, 900]]))).toBeNull();
    expect(templateInOutline(template, box(1200, 500))).toBeNull();
    expect(templateInOutline(floorOf('L-Shaped House'), box(1400, 1500))).toBeNull();
  });

  it('sees an outline only while nothing else is drawn', () => {
    const walls = box(1200, 900);
    expect(outlineWalls({ walls })).toBe(walls);
    expect(outlineWalls({ walls: [] })).toBeNull();
    expect(outlineWalls({ walls: [...walls, { ...walls[0], id: 'inner', locked: undefined }] })).toBeNull();
  });

  it('fills the floor in one step and leaves it alone when nothing fits', () => {
    const start = (walls: Wall[]) => {
      const project = createDefaultProject('Host plan');
      project.floors[0].walls = walls;
      loadProject(project);
    };
    const floor = () => get(currentProject)!.floors[0];
    start(box(1200, 900));
    fillFloorFromTemplate(houseTemplates[2].create());
    expect(floor().walls.filter(w => w.locked)).toHaveLength(4);
    expect(floor().walls.length).toBeGreaterThan(4);
    expect(floor().furniture).toEqual([]);
    undo();
    expect(floor().walls).toHaveLength(4);
    start(box(300, 300));
    fillFloorFromTemplate(houseTemplates[2].create());
    expect(floor().walls).toHaveLength(4);
  });
});
