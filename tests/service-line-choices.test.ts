import { describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { serviceLineKind } from '$lib/stores/project';
import { chooseServiceLine, nextServiceLine } from '$lib/stores/serviceLineDrawing';
import { ALL_SERVICE_LINE_CHOICES, serviceLineChoice, serviceLineChoiceId, serviceLineChoiceKey, serviceLineColor, serviceLineDiameter } from '$lib/utils/serviceLines';

describe('service line choices (#340)', () => {
  it('name, colour and size water lines by what they carry', () => {
    expect(serviceLineChoiceId({ kind: 'water', medium: 'hot' })).toBe('water-hot');
    expect(serviceLineChoiceKey({ kind: 'water', medium: 'waste' })).toBe('serviceLines.medium.waste');
    expect(serviceLineColor({ kind: 'water', medium: 'waste' })).not.toBe(serviceLineColor({ kind: 'water' }));
    expect(serviceLineDiameter({ kind: 'water', medium: 'waste' })).toBe(5);
    expect(serviceLineDiameter({ kind: 'water', medium: 'waste', diameter: 11 })).toBe(11);
    // A medium on another kind means nothing.
    expect(serviceLineChoiceId({ kind: 'electrical', medium: 'hot' })).toBe('electrical');
    expect(serviceLineColor({ kind: 'electrical', medium: 'hot' })).toBe(serviceLineColor({ kind: 'electrical' }));
  });

  it('offer every kind once', () => {
    const ids = ALL_SERVICE_LINE_CHOICES.map(c => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const kind of ['electrical', 'water', 'heating', 'gas', 'air', 'ventilation', 'conduit', 'network', 'phone', 'other']) expect(ids).toContain(kind);
  });

  it('give the next line its kind and medium', () => {
    chooseServiceLine(serviceLineChoice('water-cold')!);
    expect(get(serviceLineKind)).toBe('water');
    expect(nextServiceLine()).toEqual({ kind: 'water', medium: 'cold' });
    chooseServiceLine(serviceLineChoice('network')!);
    expect(nextServiceLine()).toEqual({ kind: 'network' });
  });
});
