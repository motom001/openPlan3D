import { expect, it } from 'vitest';
import type { BackgroundImage, Point } from '$lib/models/types';
import { backgroundContains, fitBackground } from '$lib/utils/backgroundImage';

const bg = (extra: Partial<BackgroundImage> = {}): BackgroundImage =>
  ({ dataUrl: '', position: { x: 100, y: 50 }, scale: 2, opacity: .5, rotation: 30, locked: false, ...extra });

// Where a point picked on the image under `from` ends up once the image is placed as `to`.
function carry(p: Point, from: Pick<BackgroundImage, 'position' | 'scale' | 'rotation'>, to: Pick<BackgroundImage, 'position' | 'scale' | 'rotation'>): Point {
  const a = -from.rotation * Math.PI / 180, b = to.rotation * Math.PI / 180;
  const dx = (p.x - from.position.x) / from.scale, dy = (p.y - from.position.y) / from.scale;
  const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
  return { x: to.position.x + to.scale * (lx * Math.cos(b) - ly * Math.sin(b)), y: to.position.y + to.scale * (lx * Math.sin(b) + ly * Math.cos(b)) };
}

it('moves, turns and scales the image so both picked points land on the plan points', () => {
  const start = bg();
  const image: [Point, Point] = [{ x: 20, y: -40 }, { x: 260, y: 90 }];
  const plan: [Point, Point] = [{ x: 0, y: 0 }, { x: 0, y: 500 }];
  const fitted = fitBackground(start, image, plan)!;
  for (const i of [0, 1]) {
    const landed = carry(image[i], start, fitted);
    expect(landed.x).toBeCloseTo(plan[i].x, 9);
    expect(landed.y).toBeCloseTo(plan[i].y, 9);
  }
  expect(fitted.scale).toBeCloseTo(start.scale * 500 / Math.hypot(240, 130), 12);
  expect(fitted.rotation).toBeGreaterThan(-180);
  expect(fitted.rotation).toBeLessThanOrEqual(180);
});

it('only moves the image when the two pairs already match in length and direction', () => {
  const fitted = fitBackground(bg(), [{ x: 0, y: 0 }, { x: 100, y: 0 }], [{ x: 40, y: 10 }, { x: 140, y: 10 }])!;
  expect(fitted.scale).toBeCloseTo(2, 12);
  expect(fitted.rotation).toBeCloseTo(30, 12);
  expect(fitted.position).toEqual({ x: 140, y: 60 });
});

it('refuses points that sit on top of each other', () => {
  expect(fitBackground(bg(), [{ x: 5, y: 5 }, { x: 5, y: 5 }], [{ x: 0, y: 0 }, { x: 10, y: 0 }])).toBeNull();
  expect(fitBackground(bg(), [{ x: 0, y: 0 }, { x: 10, y: 0 }], [{ x: 3, y: 3 }, { x: 3, y: 3 }])).toBeNull();
});

it('hits the turned image only inside its outline', () => {
  const turned = bg({ position: { x: 0, y: 0 }, scale: 1, rotation: 90 });
  // 200 × 50 image turned upright: 50 wide, 200 tall.
  expect(backgroundContains(turned, 200, 50, { x: 0, y: 90 })).toBe(true);
  expect(backgroundContains(turned, 200, 50, { x: 90, y: 0 })).toBe(false);
});
