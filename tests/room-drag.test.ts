import { expect, it } from 'vitest';
import { roomFromDrag, TAP_ROOM } from '$lib/utils/roomDrag';

it('makes a room from a drag in either direction (#215)', () => {
  expect(roomFromDrag({ x: 100, y: 200 }, { x: 500, y: 550 })).toEqual({ center: { x: 300, y: 375 }, width: 400, depth: 350 });
  expect(roomFromDrag({ x: 500, y: 550 }, { x: 100, y: 200 })).toEqual({ center: { x: 300, y: 375 }, width: 400, depth: 350 });
});

it('takes a short drag for a tap and sets a usual room around the point', () => {
  expect(roomFromDrag({ x: 100, y: 100 }, { x: 120, y: 400 })).toEqual({ center: { x: 100, y: 100 }, ...TAP_ROOM });
});
