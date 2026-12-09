import { describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { findPlanElement, hostShow, readHostLinks, readShowId, selectPlanElement, showElement } from '../src/lib/stores/hostLinks';
import { readLinksMessage, readShowMessage } from '../src/lib/services/embedHost';
import { createDefaultProject, selectedElementId, selectedElementIds, selectedRoomId, viewMode } from '../src/lib/stores/project';

describe('host links', () => {
  it('reads valid links and drops the rest', () => {
    const links = readHostLinks([
      { element: 'furn-1', id: 'board:main', label: '  Fuse box: Hallway  ' },
      { element: 'furn-1', id: 'net.ap-1', label: 'Access point' },
      { element: 'bad id!', id: 'x', label: 'No' },
      { element: 'furn-2', id: 'y', label: '   ' },
      { element: 'furn-3', label: 'No id' },
      'nonsense',
    ]);
    expect(links).toEqual([
      { element: 'furn-1', id: 'board:main', label: 'Fuse box: Hallway' },
      { element: 'furn-1', id: 'net.ap-1', label: 'Access point' },
    ]);
    expect(readHostLinks('nope')).toEqual([]);
  });

  it('reads the links and show messages only', () => {
    const base = { type: 'openplan3d', version: 1 };
    expect(readLinksMessage({ ...base, kind: 'links', links: [{ element: 'a', id: 'b', label: 'C' }] })).toHaveLength(1);
    expect(readLinksMessage({ ...base, kind: 'marks', links: [] })).toBeNull();
    expect(readShowMessage({ ...base, kind: 'show', id: 'furn-1' })).toBe('furn-1');
    expect(readShowMessage({ ...base, kind: 'show', id: 'not an id' })).toBeNull();
    expect(readShowMessage({ ...base, version: 2, kind: 'show', id: 'furn-1' })).toBeNull();
    expect(readShowId(42)).toBeNull();
  });

  it('finds an element on its floor', () => {
    const project = createDefaultProject('Test');
    const upper = { ...project.floors[0], id: 'upper', level: 1, furniture: [], rooms: [], walls: [], doors: [], windows: [] };
    upper.furniture = [{ id: 'box', catalogId: 'fuse_box', position: { x: 100, y: 50 }, rotation: 0 } as never];
    project.floors.push(upper);
    expect(findPlanElement(project, 'box')).toEqual({ floorId: 'upper', kind: 'furniture' });
    expect(findPlanElement(project, 'nowhere')).toBeNull();
  });

  it('selects a room by itself and anything else alone', () => {
    selectPlanElement('room', 'r1');
    expect([get(selectedRoomId), get(selectedElementId), get(selectedElementIds).size]).toEqual(['r1', null, 0]);
    selectPlanElement('furniture', 'box');
    expect([get(selectedRoomId), get(selectedElementId), [...get(selectedElementIds)]]).toEqual([null, 'box', ['box']]);
  });

  it('goes to the plan to show an element, and counts every request', () => {
    viewMode.set('3d');
    showElement('box');
    const first = get(hostShow)!.seq;
    showElement('box');
    expect(get(viewMode)).toBe('2d');
    expect(get(hostShow)).toEqual({ id: 'box', seq: first + 1 });
  });
});
