import { describe, expect, it } from 'vitest';
import type { FurnitureItem, ServiceLine } from '$lib/models/types';
import { drainingDownpipe, fallArrow, gutterChannel, isRainLine, lowEnd } from '$lib/utils/rainwater';
import { defaultServiceLineHeight, serviceLineChoice, serviceLineDiameter } from '$lib/utils/serviceLines';
import { readProject } from '$lib/utils/projectValidation';
import { roomProject } from './fixtures/project';

// Made up: a gutter 7 m long between a carport and a workshop, falling to its end.
const gutter: ServiceLine = { id: 'g', kind: 'water', medium: 'rain', run: 'eave', points: [{ x: 0, y: 0 }, { x: 700, y: 0 }], height: 230, fall: 'end' };
const pipe = (id: string, x: number, y: number): FurnitureItem => ({ id, catalogId: 'downpipe', position: { x, y }, rotation: 0, scale: { x: 1, y: 1, z: 1 } });

describe('gutters and downpipes (#343)', () => {
  it('are rainwater lines along the eave, at the top of the walls, 125 mm wide unless set', () => {
    expect(isRainLine(gutter)).toBe(true);
    expect(serviceLineChoice('water-rain')).toMatchObject({ kind: 'water', medium: 'rain' });
    expect(defaultServiceLineHeight('eave', 230)).toBe(230);
    expect(serviceLineDiameter(gutter)).toBe(12.5);
  });

  it('drain into the downpipe at their low end', () => {
    expect(lowEnd(gutter)).toEqual({ x: 700, y: 0 });
    const pipes = [pipe('a', 5, 10), pipe('b', 690, 20)];
    expect(drainingDownpipe(gutter, pipes)?.id).toBe('b');
    expect(drainingDownpipe({ ...gutter, fall: 'start' }, pipes)?.id).toBe('a');
    // Without a fall, the nearest downpipe at either end; none further than half a metre.
    expect(drainingDownpipe({ ...gutter, fall: undefined }, [pipe('c', 0, 30)])?.id).toBe('c');
    expect(drainingDownpipe(gutter, [pipe('d', 350, 0)])).toBeUndefined();
  });

  it('show the fall as an arrow pointing to the low end', () => {
    const [chevron] = fallArrow([{ x: 0, y: 0 }, { x: 200, y: 0 }], 'end');
    expect(chevron[1].x).toBeGreaterThan(chevron[0].x);
    const [back] = fallArrow([{ x: 0, y: 0 }, { x: 200, y: 0 }], 'start');
    expect(back[1].x).toBeLessThan(back[0].x);
    expect(fallArrow([{ x: 0, y: 0 }, { x: 200, y: 0 }], undefined)).toEqual([]);
  });

  it('build an open channel hanging below the eave', () => {
    const half = gutterChannel({ x: 0, y: 0 }, { x: 100, y: 0 }, 230, 12.5, 'halfRound');
    const heights = half.filter((_, i) => i % 3 === 1);
    expect(Math.max(...heights)).toBeCloseTo(230);
    expect(Math.min(...heights)).toBeCloseTo(230 - 6.25);
    const box = gutterChannel({ x: 0, y: 0 }, { x: 100, y: 0 }, 230, 10, 'box');
    expect(Math.min(...box.filter((_, i) => i % 3 === 1))).toBeCloseTo(224);
  });

  it('read the fall and the gutter section from a file', () => {
    const project = roomProject();
    project.floors[0].serviceLines = [{ ...gutter, profile: 'box' }];
    expect(readProject(JSON.parse(JSON.stringify(project))).floors[0].serviceLines?.[0]).toMatchObject({ medium: 'rain', run: 'eave', fall: 'end', profile: 'box' });
    project.floors[0].serviceLines = [{ ...gutter, fall: 'middle' as never }];
    expect(() => readProject(JSON.parse(JSON.stringify(project)))).toThrow(/fall/);
  });
});
