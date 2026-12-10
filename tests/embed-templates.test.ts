import { expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { createDefaultProject, currentProject, fillFloorFromTemplate, loadProject, undo } from '$lib/stores/project';
import { houseTemplates } from '$lib/utils/houseTemplates';
import { v1Load } from '$lib/services/embedHost';
import { readHostMessage } from '$lib/embed/messages';

vi.mock('$app/env', () => ({ dev: true, browser: false, building: false, version: 'test' }));

it('fills the active floor from a template and keeps the floor itself (#213)', () => {
  const project = createDefaultProject('Host plan');
  const floor = project.floors[0];
  floor.id = 'ground';
  floor.name = 'Erdgeschoss';
  project.activeFloorId = 'ground';
  loadProject(project);
  const template = houseTemplates[1].create();
  fillFloorFromTemplate(template);
  const filled = get(currentProject)!;
  expect(filled.id).toBe(project.id);
  expect(filled.name).toBe('Host plan');
  expect(filled.floors).toHaveLength(1);
  const after = filled.floors[0];
  expect(after).toMatchObject({ id: 'ground', name: 'Erdgeschoss', level: 0 });
  expect(after.walls.length).toBe(template.floors[0].walls.length);
  expect(after.doors.length).toBe(template.floors[0].doors.length);
  expect(after.furniture.length).toBe(template.floors[0].furniture.length);
  // One step back is the empty floor again.
  undo();
  expect(get(currentProject)!.floors[0].walls).toHaveLength(0);
});

it('keeps start beside a v1 load, also in the older spelling', () => {
  const message = v1Load({ type: 'openplan3d', version: 1, kind: 'load', roomPlan: {}, start: 'templates' }) as Record<string, unknown>;
  expect(message.start).toBe('templates');
  expect(readHostMessage(message).kind).toBe('load');
});
