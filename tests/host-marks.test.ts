import { describe, expect, it } from 'vitest';
import { readHostMarks, markBounds } from '../src/lib/stores/hostMarks';
import { readMarksMessage } from '../src/lib/services/embedHost';

describe('host marks', () => {
  it('reads valid marks in centimetres and drops the rest', () => {
    const marks = readHostMarks([
      { id: 'frame-0', level: 0, points: [[0, 0], [10, 0], [10, 8]], closed: true, tone: 'frame' },
      { id: 'room-1', level: 1, points: [[9.5, 1], [10.3, 1]], tone: 'problem', label: '  0.8 m too far  ' },
      { id: 'way-out', level: 0, points: [[1, 1], [4, 1]], tone: 'escape' },
      { id: 'odd-tone', level: 0, points: [[1, 1], [4, 1]], tone: 'glow' },
      { id: 'hint-1', level: 0, points: [[2, 3]], tone: 'hint', severity: 'error', label: 'Door at a corner' },
      { id: 'hint-2', level: 0, points: [[2, 3], [3, 3]], tone: 'hint', severity: 'loud' },
      { id: 'one-line', level: 0, points: [[2, 3]], tone: 'escape' },
      { id: 'bad id!', level: 0, points: [[0, 0], [1, 1]] },
      { id: 'one-point', level: 0, points: [[0, 0]] },
      { id: 'no-level', points: [[0, 0], [1, 1]] },
    ]);
    expect(marks.map(m => m.id)).toEqual(['frame-0', 'room-1', 'way-out', 'odd-tone', 'hint-1', 'hint-2']);
    expect(marks[4]).toMatchObject({ tone: 'hint', severity: 'error', points: [{ x: 200, y: 300 }] });
    expect(marks[5].severity).toBe('unusual');
    expect(marks[0].severity).toBeUndefined();
    expect(marks[2].tone).toBe('escape');
    expect(marks[3].tone).toBe('frame');
    expect(marks[0].points[1]).toEqual({ x: 1000, y: 0 });
    expect(marks[0].closed).toBe(true);
    expect(marks[1]).toMatchObject({ tone: 'problem', closed: false, label: '0.8 m too far' });
    expect(markBounds(marks[1])).toEqual({ minX: 950, minY: 100, maxX: 1030, maxY: 100 });
  });

  it('takes only marks messages, and a focus only on a mark it has', () => {
    const base = { type: 'openplan3d', version: 1, kind: 'marks', marks: [{ id: 'a', level: 0, points: [[0, 0], [1, 0]] }] };
    expect(readMarksMessage({ ...base, focus: 'a' })?.focus).toBe('a');
    expect(readMarksMessage({ ...base, focus: 'b' })?.focus).toBeNull();
    expect(readMarksMessage({ ...base, kind: 'states' })).toBeNull();
    expect(readMarksMessage({ ...base, marks: undefined })?.marks).toEqual([]);
  });
});
