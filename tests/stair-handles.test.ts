import { expect, it } from 'vitest';
import type { Stair } from '$lib/models/types';
import { findBoxHandleAt } from '$lib/utils/hitTesting';
import { stairHandleBox, stairResizable } from '$lib/utils/stairPlanGeometry';
import { resizeFurnitureFromHandle } from '$lib/utils/canvasInteraction';

const stair = (stairType: Stair['stairType'], rotation = 0): Stair => ({ id: 's', position: { x: 100, y: 200 }, rotation,
  width: 100, depth: 300, riserCount: 17, direction: 'up', stairType });

it('finds the rotation and resize handles of a straight stair (#92)', () => {
  const box = stairHandleBox(stair('straight'));
  // Rotation handle 18 px above the top edge at zoom 1.
  expect(findBoxHandleAt({ x: 100, y: 200 - 150 - 18 }, box, 1)).toBe('rotate');
  expect(findBoxHandleAt({ x: 150, y: 200 }, box, 1)).toBe('resize-r');
  expect(findBoxHandleAt({ x: 50, y: 350 }, box, 1)).toBe('resize-bl');
  expect(findBoxHandleAt({ x: 100, y: 200 }, box, 1)).toBeNull();
});

it('follows the stair rotation', () => {
  const box = stairHandleBox(stair('straight', 90));
  // Turned 90°: the top edge now faces +x.
  expect(findBoxHandleAt({ x: 100 + 150 + 18, y: 200 }, box, 1)).toBe('rotate');
});

it('resizes a straight stair with the opposite edge staying put', () => {
  const s = stair('straight');
  const resized = resizeFurnitureFromHandle({ position: s.position, rotation: 0, width: s.width, depth: s.depth,
    scale: { x: 1, y: 1 }, handle: 'resize-r', pointer: { x: 170, y: 200 }, preserveAspectRatio: false, minSize: 30 });
  expect(s.width * resized.scale.x).toBe(120);
  // Left edge stays at x = 50.
  expect(resized.position.x - 60).toBe(50);
});

it('only turns L, U and spiral stairs, with a box reaching their whole footprint', () => {
  expect(stairResizable(stair('straight'))).toBe(true);
  for (const type of ['l-shaped', 'u-shaped', 'spiral'] as const) expect(stairResizable(stair(type))).toBe(false);
  // An L reaches 50 + 150 = 200 cm to the right of its position, so the handle box is 400 wide.
  expect(stairHandleBox(stair('l-shaped')).width).toBe(400);
});
