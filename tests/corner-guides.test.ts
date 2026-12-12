import { expect, it } from 'vitest';
import { cornerAngles, cornerSnap } from '$lib/utils/cornerGuides';
import { cornerDragSnap } from '$lib/utils/cornerDrag';
import { rectangleWalls } from './fixtures/project';

// #325: a dragged corner lines up with the walls at it and with other corners, and shows its angle.
it('snaps a corner level or upright with either wall at it, within reach', () => {
  const snap = cornerSnap({ x: 404, y: 297 }, [{ x: 400, y: 0 }, { x: 0, y: 300 }], [], 10);
  expect(snap.point).toEqual({ x: 400, y: 300 });
  expect(snap.guides).toHaveLength(2);
  expect(snap.angles).toMatchObject([{ degrees: 90, right: true }]);
  expect(cornerSnap({ x: 430, y: 330 }, [{ x: 400, y: 0 }, { x: 0, y: 300 }], [], 10).point).toEqual({ x: 430, y: 330 });
});

it('lines a corner up with another corner of the plan', () => {
  const snap = cornerSnap({ x: 597, y: 250 }, [{ x: 600, y: 600 }], [{ x: 600, y: -100 }], 5);
  expect(snap.point.x).toBe(600);
  expect(snap.guides[0].from).toEqual({ x: 600, y: 600 });
});

it('gives each angle around a corner once, under 180°', () => {
  expect(cornerAngles({ x: 0, y: 0 }, [{ x: 100, y: 0 }, { x: 100, y: 100 }]).map(a => a.degrees)).toEqual([45]);
  expect(cornerAngles({ x: 0, y: 0 }, [{ x: 100, y: 0 }, { x: 0, y: 100 }, { x: -100, y: 0 }]).map(a => a.degrees)).toEqual([90, 90]);
});

it('takes the far ends of the joined walls as anchors, and snaps nothing when free', () => {
  const walls = rectangleWalls();
  const joined = [{ wallId: 'a-2', endpoint: 'start' as const }];
  expect(cornerDragSnap({ x: 405, y: 296 }, { wallId: 'a-1', endpoint: 'end' }, joined, walls, false, 10).point).toEqual({ x: 400, y: 300 });
  const free = cornerDragSnap({ x: 405, y: 296 }, { wallId: 'a-1', endpoint: 'end' }, joined, walls, true, 10);
  expect(free.point).toEqual({ x: 405, y: 296 });
  expect(free.angles).toHaveLength(1);
});
