import { describe, expect, it } from 'vitest';
import type { Wall } from '$lib/models/types';
import { detectRooms, getRoomPolygon } from '$lib/utils/roomDetection';
import { roomSideDimensions } from '$lib/utils/roomSideDimensions';
import { readableAngle } from '$lib/utils/canvasLayerDimensions';

// Two rooms above (living room 0–420, kitchen 420–600) and three below (hall 0–350, WC 350–480, bath 480–600).
// The wall between them is drawn in pieces at every junction, from above and from below.
let n = 0;
const w = (x1: number, y1: number, x2: number, y2: number): Wall =>
  ({ id: `w${n++}`, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 12, height: 250, color: '#fff' });
const walls = [
  w(0, 0, 420, 0), w(420, 0, 600, 0), w(600, 0, 600, 500), w(600, 500, 600, 800), w(600, 800, 480, 800), w(480, 800, 350, 800),
  w(350, 800, 0, 800), w(0, 800, 0, 500), w(0, 500, 0, 0),
  w(0, 500, 350, 500), w(350, 500, 420, 500), w(420, 500, 480, 500), w(480, 500, 600, 500),
  w(420, 0, 420, 500), w(350, 500, 350, 800), w(480, 500, 480, 800),
];
const polygons = detectRooms(walls).map(room => getRoomPolygon(room, walls));
const sizes = (mode: 'edge' | 'centerline') => roomSideDimensions(polygons, walls, mode).sides.filter(s => !s.outside).map(s => Math.round(s.length));

describe('room side dimensions', () => {
  it('measures each side of a room from corner to corner, whatever meets the wall from the other side', () => {
    expect(polygons).toHaveLength(5);
    const found = sizes('edge');
    // Living room: 420 × 500 between centre lines, 408 × 488 inside. Its lower side runs on past the WC wall below.
    expect(found.filter(l => l === 408)).toHaveLength(2);
    expect(found.filter(l => l === 488).length).toBeGreaterThanOrEqual(2);
    // The WC (130 × 300 between centre lines) gets all four of its sides, the upper one too, unbroken by the
    // kitchen wall that meets it from above.
    expect(found.filter(l => l === 118)).toHaveLength(2);
    expect(found.filter(l => l === 288).length).toBeGreaterThanOrEqual(2);
    expect(found).not.toContain(58);
    expect(found).not.toContain(64);
    // Every room has a dimension on each of its four sides.
    expect(found).toHaveLength(20);
  });

  it('states centre-line lengths when walls are measured along their centre lines', () => {
    const found = sizes('centerline');
    expect(found.filter(l => l === 420)).toHaveLength(2);
    expect(found.filter(l => l === 130)).toHaveLength(2);
  });

  it('places each span on the inner face, with its normal into the room', () => {
    const { sides } = roomSideDimensions(polygons, walls, 'edge');
    const upperWc = sides.find(s => Math.round(s.length) === 118 && Math.round(s.from.y) === 506)!;
    expect(upperWc).toBeDefined();
    expect(upperWc.toward.y).toBeCloseTo(1);
    expect([upperWc.from.x, upperWc.to.x].map(Math.round).sort((a, b) => a - b)).toEqual([356, 474]);
  });

  it('measures the outside walls along their outer face, outside the house, from corner to corner', () => {
    const outside = roomSideDimensions(polygons, walls, 'edge').sides.filter(s => s.outside);
    // Nine pieces of outside wall: the top in two (426 + 186), right in two, bottom in three, left in two.
    expect(outside).toHaveLength(9);
    const top = outside.filter(s => Math.round(s.from.y) === -6 && Math.round(s.to.y) === -6);
    expect(top.map(s => Math.round(s.length)).sort((a, b) => a - b)).toEqual([186, 426]);
    expect(top.every(s => s.toward.y === -1)).toBe(true);
    // The corner pieces run to the outer corner: 612 in all along the top (600 between centre lines), as a builder measures it.
    expect(top.reduce((sum, s) => sum + s.length, 0)).toBeCloseTo(612);
    const left = outside.filter(s => Math.round(s.from.x) === -6 && Math.round(s.to.x) === -6);
    expect(left.reduce((sum, s) => sum + s.length, 0)).toBeCloseTo(812);
    expect(left.every(s => s.toward.x === -1)).toBe(true);
    // Inner walls (rooms on both sides) get no outside dimension: every one lies on an outer face.
    const onOuterFace = (s: { from: { x: number; y: number }; to: { x: number; y: number } }) =>
      [s.from.x, s.to.x].every(x => [-6, 606].includes(Math.round(x))) || [s.from.y, s.to.y].every(y => [-6, 806].includes(Math.round(y)));
    expect(outside.every(onOuterFace)).toBe(true);
  });

  it('hands every straight wall of a room to the rooms', () => {
    expect(roomSideDimensions(polygons, walls, 'edge').walls.size).toBe(walls.length);
    const loose = w(1000, 0, 1200, 0);
    expect(roomSideDimensions(polygons, [...walls, loose], 'edge').walls.has(loose.id)).toBe(false);
  });
});

describe('label angle', () => {
  it('reads from left to right or from bottom to top', () => {
    expect(readableAngle(10, 0)).toBeCloseTo(0);
    expect(readableAngle(-10, 0)).toBeCloseTo(0);
    expect(readableAngle(0, 10)).toBeCloseTo(-Math.PI / 2);
    expect(readableAngle(0, -10)).toBeCloseTo(-Math.PI / 2);
  });
});
