import { describe, expect, it, vi } from 'vitest';
import { dimensionInput, displayLength } from '$lib/components/sidebar/properties/lengthInput';

/** A stand-in for a number input as the event hands it over. */
function field(value: string) {
  const n = value.trim() === '' ? NaN : Number(value);
  return { value, valueAsNumber: n, validity: { valid: true } } as unknown as HTMLInputElement;
}
const event = (type: 'input' | 'blur', input: HTMLInputElement) => ({ type, target: input }) as unknown as Event;

describe('distances in the properties (#332)', () => {
  it('shows whole centimetres as on the plan, inches to 0.1', () => {
    expect(displayLength(153.445, 'metric')).toBe(153);
    expect(displayLength(93.631, 'metric')).toBe(94);
    expect(displayLength(93.631, 'imperial')).toBe(36.9);
  });

  it('does not move anything when a field is only entered and left', () => {
    const save = vi.fn();
    dimensionInput(event('blur', field('153')), 153.445, save, 'metric');
    expect(save).not.toHaveBeenCalled();
  });

  it('keeps a finer value someone types, saved when the field is left', () => {
    const save = vi.fn();
    dimensionInput(event('input', field('153.5')), 153.445, save, 'metric');
    expect(save).not.toHaveBeenCalled();
    dimensionInput(event('blur', field('153.5')), 153.445, save, 'metric');
    expect(save).toHaveBeenCalledWith(153.5);
  });

  it('saves a whole number at once while typing', () => {
    const save = vi.fn();
    dimensionInput(event('input', field('160')), 153.445, save, 'metric');
    expect(save).toHaveBeenCalledWith(160);
  });
});
