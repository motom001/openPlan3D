import { describe, expect, it } from 'vitest';
import type { Floor } from '$lib/models/types';
import { resolveRooms, staleRooms } from '$lib/utils/roomDetection';

function ring(prefix: string, x0: number, y0: number, x1: number, y1: number) {
  const points = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  return points.map(([x, y], i) => ({ id: `${prefix}-${i}`, start: { x, y },
    end: { x: points[(i + 1) % 4][0], y: points[(i + 1) % 4][1] }, thickness: 10, height: 250, color: '#ccc' }));
}
const walls = ring('w', 0, 0, 400, 300);
const room = (id: string, name: string, wallIds: string[]) => ({ id, name, walls: wallIds, floorTexture: 'oak', area: 12 });
const floor = (rooms: ReturnType<typeof room>[]) => ({ walls, rooms } as unknown as Floor);
const own = walls.map(w => w.id);

describe('rooms left over from earlier plans', () => {
  it('finds rooms whose walls are gone', () => {
    const f = floor([room('kitchen', 'Kitchen', own), room('bedroom', 'Bedroom', ['gone-1', 'gone-2', 'gone-3'])]);
    expect(staleRooms(f).map(r => r.id)).toEqual(['bedroom']);
  });

  it('keeps the first of two rooms saved for the same walls, so the plan gets its name back', () => {
    const f = floor([room('a', 'Living', own), room('b', 'Living copy', own)]);
    // Saved twice, the room on the plan matches neither and loses its name.
    expect(resolveRooms(f)[0].name).not.toBe('Living');
    expect(staleRooms(f).map(r => r.id)).toEqual(['b']);
    expect(resolveRooms({ ...f, rooms: f.rooms.filter(r => r.id !== 'b') })[0].name).toBe('Living');
  });

  it('finds nothing when every saved room is on the plan', () => {
    expect(staleRooms(floor([room('kitchen', 'Kitchen', own)]))).toEqual([]);
    expect(staleRooms(floor([]))).toEqual([]);
  });
});
