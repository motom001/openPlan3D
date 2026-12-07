import { get } from 'svelte/store';
import { beforeEach, describe, expect, it } from 'vitest';
import { serviceLineKind, serviceLineLayers } from '$lib/stores/project';
import { activeTopic, chooseTopic, faintForTopic, readHostTopics, setHostTopics, topicHeading } from '$lib/stores/topics';
import { objectHeadings } from '$lib/utils/objectTaxonomy';
import { hiddenServiceLineLayers } from '$lib/utils/serviceLines';

const topics = [
  { id: 'electrical', name: 'Elektrik', lineKinds: ['electrical', 'conduit'], catalogCategories: ['electrical', 'lighting'], barControls: [] },
  { id: 'water', name: 'Wasser', lineKinds: ['water'], catalogCategories: ['plumbing'], barControls: [] },
];

describe('topics from the host (DomusVox #502)', () => {
  beforeEach(() => {
    serviceLineLayers.set({ ...hiddenServiceLineLayers(), water: true, gas: true });
    setHostTopics([]);
  });

  it('reads entries one by one and leaves out what it cannot read', () => {
    const read = readHostTopics([...topics, { id: 'Bad Id', name: 'x' }, { id: 'gas' }, 'nonsense',
      { id: 'water', name: 'twice' }, { id: 'odd', name: 'Odd', lineKinds: ['lava', 'gas'] }]);
    expect(read.map(t => t.id)).toEqual(['electrical', 'water', 'odd']);
    expect(read[2]!.lineKinds).toEqual(['gas']);
    expect(readHostTopics('x')).toEqual([]);
  });

  it('a topic switches its line layers on, the others off, and back with Everything', () => {
    setHostTopics(topics);
    chooseTopic('electrical');
    expect(get(activeTopic)?.id).toBe('electrical');
    const layers = get(serviceLineLayers);
    expect(layers.electrical && layers.conduit).toBe(true);
    expect(layers.water || layers.gas).toBe(false);
    expect(get(serviceLineKind)).toBe('electrical');
    chooseTopic('water');
    chooseTopic(null);
    expect(get(serviceLineLayers)).toEqual({ ...hiddenServiceLineLayers(), water: true, gas: true });
    expect(get(activeTopic)).toBeNull();
  });

  it('keeps the choice for the next visit while the host still offers it', () => {
    setHostTopics(topics);
    chooseTopic('water');
    setHostTopics(topics);
    expect(get(activeTopic)?.id).toBe('water');
    setHostTopics(topics.slice(0, 1));
    expect(get(activeTopic)).toBeNull();
  });

  it('draws furniture of other topics faint and opens the catalog at the topic', () => {
    const [electrical] = readHostTopics(topics);
    expect(faintForTopic('sofa', electrical!)).toBe(true);
    expect(faintForTopic('sym_outlet', electrical!)).toBe(false);
    expect(faintForTopic('sofa', null)).toBe(false);
    expect(topicHeading(electrical!, objectHeadings.kind)).toBe('electrical');
  });
});
