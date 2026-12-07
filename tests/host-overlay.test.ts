import { describe, expect, it } from 'vitest';
import { readHostOverlay } from '../src/lib/stores/hostOverlay';
import { readOverlayMessage } from '../src/lib/services/embedHost';
import { cellRgba, overlayFloor, overlayFloors, overlayRoomOutline } from '../src/lib/utils/overlay3d';

describe('overlay from a host (#264)', () => {
  it('reads rooms, grids, arrows and labels and drops what is not valid', () => {
    const overlay = readHostOverlay({
      rooms: [
        { id: 'r1', color: '#88c0a8' },
        { at: { x: 10, y: 20 }, floor: 1, color: '#f0c060', opacity: 3 },
        { color: '#ffffff' },
        { id: 'r2', color: 'red' },
      ],
      grids: [
        { origin: { x: 0, y: 0 }, cell: 25, cols: 2, rows: 1, cells: ['#ff000080', 'nope'], height: 110 },
        { origin: { x: 0, y: 0 }, cell: 25, cols: 2, rows: 2, cells: ['#ff0000'] },
        { origin: { x: 0, y: 0 }, cell: 1, cols: 1, rows: 1, cells: ['#ff0000'] },
      ],
      arrows: [
        { from: { x: 0, y: 0 }, to: { x: 100, y: 0 } },
        { from: { x: 0, y: 0 }, to: { x: 0.5, y: 0 } },
      ],
      labels: [
        { at: { x: 1, y: 2 }, text: ' Bad \n 21,5 °C \n third line ' },
        { at: { x: 1, y: 2 }, text: '   ' },
      ],
    });
    expect(overlay.rooms).toEqual([
      { id: 'r1', color: '#88c0a8', opacity: 0.35 },
      { at: { x: 10, y: 20 }, floor: 1, color: '#f0c060', opacity: 1 },
    ]);
    expect(overlay.grids).toEqual([{ origin: { x: 0, y: 0 }, cell: 25, cols: 2, rows: 1, cells: ['#ff000080', null], height: 110 }]);
    expect(overlay.arrows).toEqual([{ from: { x: 0, y: 0 }, to: { x: 100, y: 0 }, color: '#2f6f8f', height: 4 }]);
    expect(overlay.labels).toEqual([{ at: { x: 1, y: 2 }, text: 'Bad\n21,5 °C', height: 120 }]);
  });

  it('keeps the cell budget across grids', () => {
    const big = { origin: { x: 0, y: 0 }, cell: 25, cols: 200, rows: 200, cells: Array(40_000).fill(null) };
    expect(readHostOverlay({ grids: [big, { ...big, cols: 1, rows: 1, cells: [null] }] }).grids).toHaveLength(1);
  });

  it('is its own message kind', () => {
    expect(readOverlayMessage({ type: 'openplan3d', version: 1, kind: 'overlay', labels: [{ at: { x: 0, y: 0 }, text: 'A' }] })?.labels).toHaveLength(1);
    expect(readOverlayMessage({ type: 'openplan3d', version: 1, kind: 'states' })).toBeNull();
    expect(readOverlayMessage({ type: 'openplan3d', version: 1, kind: 'overlay' })).toEqual({ rooms: [], grids: [], arrows: [], labels: [] });
  });

  it('turns cell colours into bytes', () => {
    expect(cellRgba('#ff8000')).toEqual([255, 128, 0, 160]);
    expect(cellRgba('#ff800040')).toEqual([255, 128, 0, 64]);
  });

  it('finds its floor and its room by id or by a point inside', () => {
    const walls = [
      { id: 'a', start: { x: 0, y: 0 }, end: { x: 400, y: 0 }, thickness: 10, height: 250 },
      { id: 'b', start: { x: 400, y: 0 }, end: { x: 400, y: 300 }, thickness: 10, height: 250 },
      { id: 'c', start: { x: 400, y: 300 }, end: { x: 0, y: 300 }, thickness: 10, height: 250 },
      { id: 'd', start: { x: 0, y: 300 }, end: { x: 0, y: 0 }, thickness: 10, height: 250 },
    ];
    const room = { id: 'r', name: 'Bad', walls: ['a', 'b', 'c', 'd'], floorTexture: 'wood' };
    const eg = { id: 'eg', level: 0, buildingId: 'h', walls, rooms: [room] } as never;
    const og = { id: 'og', level: 1, buildingId: 'h', walls: [], rooms: [] } as never;
    const shed = { id: 's', level: 0, buildingId: 'x', walls: [], rooms: [] } as never;
    const project = { floors: [eg, og, shed] } as never;
    expect(overlayFloors(project, eg, false)).toEqual([eg]);
    expect(overlayFloors(project, eg, true)).toEqual([eg, og]);
    expect(overlayFloor([eg], eg, undefined)).toBe(eg);
    expect(overlayFloor([eg], eg, 1)).toBeUndefined();
    expect(overlayFloor([eg, og], eg, 1)).toBe(og);
    expect(overlayRoomOutline(eg, 'r', undefined)?.length).toBeGreaterThanOrEqual(3);
    expect(overlayRoomOutline(eg, undefined, { x: 200, y: 150 })?.length).toBeGreaterThanOrEqual(3);
    expect(overlayRoomOutline(eg, undefined, { x: 900, y: 150 })).toBeNull();
  });
});
