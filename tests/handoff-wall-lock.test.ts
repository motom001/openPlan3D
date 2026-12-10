import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createProjectFromRoomPlan, importRoomPlanFloors } from '$lib/utils/roomplanImport';
import { validateRoomPlan } from '$lib/utils/roomplanValidation';
import { projectToPreparedRoomPlan } from '$lib/utils/interchange';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/handoff-roomplan.json', import.meta.url), 'utf8'));

it('walls marked locked in the handoff arrive locked and leave locked (#33)', () => {
  const data = structuredClone(fixture);
  data.walls[0].locked = true;
  validateRoomPlan(data);
  const project = createProjectFromRoomPlan(data, 'Floor plan');
  const walls = project.floors[0].walls;
  expect(walls.find(w => w.id === data.walls[0].identifier)?.locked).toBe(true);
  expect(walls.filter(w => w.locked)).toHaveLength(1);
  const back = projectToPreparedRoomPlan(project) as { walls: { locked?: boolean }[] };
  expect(back.walls.filter(w => w.locked === true)).toHaveLength(1);
  expect(back.walls.filter(w => 'locked' in w)).toHaveLength(1);
});

it('rejects a lock that is not a boolean', () => {
  const data = structuredClone(fixture);
  data.walls[0].locked = 'yes';
  expect(() => validateRoomPlan(data)).toThrow(/locked/);
  expect(importRoomPlanFloors(structuredClone(fixture))[0].walls.some(w => w.locked)).toBe(false);
});
