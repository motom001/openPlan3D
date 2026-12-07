import { describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { chooseRadio, isRadioChoice, radioForHost, radioOffered } from '../src/lib/stores/barControls';
import { chosenTopicId, hostTopics } from '../src/lib/stores/topics';
import { hexBytes } from '../src/lib/utils/overlay2d';

describe('the radio choice of a topic (#271)', () => {
  it('is offered only while a topic with the wifi control is chosen, and tells the host off otherwise', () => {
    hostTopics.set([
      { id: 'network', name: 'Netzwerk', lineKinds: [], catalogCategories: [], barControls: ['wifi'] },
      { id: 'water', name: 'Wasser', lineKinds: [], catalogCategories: [], barControls: [] },
    ]);
    chooseRadio('dect');
    chosenTopicId.set(null);
    expect(get(radioOffered)).toBe(false);
    expect(get(radioForHost)).toBe('off');
    chosenTopicId.set('water');
    expect(get(radioForHost)).toBe('off');
    chosenTopicId.set('network');
    expect(get(radioOffered)).toBe(true);
    expect(get(radioForHost)).toBe('dect');
  });

  it('knows its choices', () => {
    expect(['off', '2.4', '5', 'dect'].every(isRadioChoice)).toBe(true);
    expect(isRadioChoice('6')).toBe(false);
  });
});

describe('overlay colours in the plan (#271)', () => {
  it('reads #rrggbb and #rrggbbaa', () => {
    expect(hexBytes('#20b2aa')).toEqual([32, 178, 170, 255]);
    expect(hexBytes('#20b2aa80')).toEqual([32, 178, 170, 128]);
  });
});
