import { describe, expect, it } from 'vitest';
import { connectionsFor, readHostConnections, HOST_CONNECTION_LIMIT } from '$lib/stores/hostConnections';

describe('host connections (#236)', () => {
  it('keeps valid entries and drops broken ones and repeated ids', () => {
    const read = readHostConnections([
      { id: 'circuit-1>light-1', label: ' F1.3 → Bathroom light ', kind: 'electrical' },
      { id: 'circuit-1>light-1', label: 'again', kind: 'electrical' },
      { id: 'x', label: 'no kind', kind: 'steam' },
      { id: '', label: 'no id', kind: 'water' },
      { id: 'y', label: '  ', kind: 'water' },
      null,
      { id: 'pipe-1', label: 'Main valve → kitchen tap', kind: 'water' },
    ]);
    expect(read).toEqual([
      { id: 'circuit-1>light-1', label: 'F1.3 → Bathroom light', kind: 'electrical' },
      { id: 'pipe-1', label: 'Main valve → kitchen tap', kind: 'water' },
    ]);
  });

  it('accepts only a list, and at most the limit', () => {
    expect(readHostConnections({ id: 'a' })).toEqual([]);
    const many = Array.from({ length: HOST_CONNECTION_LIMIT + 5 }, (_, i) => ({ id: `c${i}`, label: `C ${i}`, kind: 'network' }));
    expect(readHostConnections(many)).toHaveLength(HOST_CONNECTION_LIMIT);
  });

  it('offers a line only the connections of its kind', () => {
    const all = readHostConnections([
      { id: 'a', label: 'A', kind: 'electrical' },
      { id: 'b', label: 'B', kind: 'water' },
    ]);
    expect(connectionsFor(all, 'water').map(c => c.id)).toEqual(['b']);
  });
});
