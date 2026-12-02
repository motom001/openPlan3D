import { expect, it } from 'vitest';
import type { Wall } from '$lib/models/types';
import { boxFaces, snapBoxToFaces, wallFaces } from '$lib/utils/faceSnap';

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, thickness = 20): Wall =>
  ({ id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness, height: 250 } as Wall);

it('puts a stair flush against the inner face of a wall (#97)', () => {
  // Wall along y = 0, 20 cm thick: its face is at y = 10. A 100 × 300 stair turned 90° is 300 wide, 100 deep in y.
  const faces = wallFaces([wall('w', 0, 0, 1000, 0)]);
  const near = snapBoxToFaces({ center: { x: 500, y: 66 }, rotation: 90, width: 100, depth: 300 }, faces);
  // Turned 90°, the stair's width runs along y: half of 100 = 50 from the face.
  expect(near.center).toEqual({ x: 500, y: 60 });
  expect(near.lines).toEqual([{ start: { x: 0, y: 10 }, end: { x: 1000, y: 10 } }]);
  // Overlapping the wall pulls it out as well.
  expect(snapBoxToFaces({ center: { x: 500, y: 52 }, rotation: 90, width: 100, depth: 300 }, faces).center.y).toBe(60);
  // Too far away: left alone.
  expect(snapBoxToFaces({ center: { x: 500, y: 90 }, rotation: 90, width: 100, depth: 300 }, faces).lines).toEqual([]);
});

it('slides into a corner and snaps on the outside of a wall too', () => {
  const faces = wallFaces([wall('a', 0, 0, 1000, 0), wall('b', 0, 0, 0, 1000)]);
  expect(snapBoxToFaces({ center: { x: 64, y: 157 }, rotation: 0, width: 100, depth: 300 }, faces).center).toEqual({ x: 60, y: 160 });
  expect(snapBoxToFaces({ center: { x: 500, y: -165 }, rotation: 0, width: 100, depth: 300 }, faces).center).toEqual({ x: 500, y: -160 });
});

it('ignores walls at an angle and walls it is not beside', () => {
  const faces = wallFaces([wall('d', 0, 0, 1000, 1000), wall('short', 0, 0, 100, 0)]);
  expect(snapBoxToFaces({ center: { x: 500, y: 60 }, rotation: 0, width: 100, depth: 100 }, faces).lines).toEqual([]);
});

it('snaps edge to edge with another box', () => {
  const other = boxFaces({ center: { x: 0, y: 0 }, rotation: 0, width: 100, depth: 100 });
  expect(snapBoxToFaces({ center: { x: 105, y: 0 }, rotation: 0, width: 100, depth: 100 }, other).center).toEqual({ x: 100, y: 0 });
});
