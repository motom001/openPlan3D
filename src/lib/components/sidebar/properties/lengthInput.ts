// Shared input handling for the properties panel: lengths are stored in centimetres and shown in the
// project's units; a blank or invalid draft never changes the plan and is restored on blur.
type Units = 'metric' | 'imperial';

/** A length as the properties show it: whole centimetres as on the plan, inches to 0.1. */
export function displayLength(cm: number, units: Units): number {
  return units === 'imperial' ? Math.round(cm / 2.54 * 10) / 10 : Math.round(cm);
}

export function lengthToCm(value: number, units: Units): number {
  return units === 'imperial' ? value * 2.54 : value;
}

export function lengthUnit(units: Units): string {
  return units === 'imperial' ? 'in' : 'cm';
}

/**
 * A typed length: saved when valid and changed; on blur an invalid draft shows the saved value again.
 * Only clicking into a field and leaving it never moves anything: the shown value is rounded, so
 * an unchanged field is not written back. A finer value than whole centimetres is kept, but saved
 * when the field is left, so the field does not round it away while it is being typed.
 */
export function dimensionInput(e: Event, current: number, save: (cm: number) => void, units: Units, zeroAllowed = false, max = Infinity): void {
  const input = e.target as HTMLInputElement;
  const value = lengthToCm(input.valueAsNumber, units);
  const valid = input.value.trim() && input.validity.valid && Number.isFinite(value) && (zeroAllowed ? value >= 0 : value > 0) && value <= max;
  const typingFraction = e.type === 'input' && units !== 'imperial' && !Number.isInteger(input.valueAsNumber);
  if (valid && typingFraction) return;
  if (valid && input.valueAsNumber !== displayLength(current, units)) {
    save(value);
    // Leaving the field shows the saved value rounded, as everywhere else.
    if (e.type === 'blur') input.value = String(displayLength(value, units));
  }
  else if (!valid && e.type === 'blur') input.value = String(displayLength(current, units));
}

/** A typed number without units (angles, counts, font sizes). */
export function scalarInput(e: Event, current: number, save: (value: number) => void): void {
  const input = e.target as HTMLInputElement;
  const value = input.valueAsNumber;
  const valid = input.value.trim() && input.validity.valid && Number.isFinite(value);
  if (valid && value !== current) save(value);
  else if (!valid && e.type === 'blur') input.value = String(current);
}
