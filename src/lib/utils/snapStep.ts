import type { TranslationKey } from '$lib/i18n';
import { formatLength, formatLengthPrecise, type ProjectSettings } from '$lib/stores/settings';
import { SNAP } from '$lib/utils/canvasInteraction';

/**
 * The steps snapping rounds to: the grid size, or the finer step. They stay metric (25 cm and
 * 10 cm) in either unit system, so in feet and inches the label keeps a tenth of an inch (25 cm
 * reads 9.8") instead of rounding to a whole inch the plan does not snap to.
 */
export function snapStepLabel(stepCm: number, units: ProjectSettings['units']): string {
  return units === 'imperial' ? formatLengthPrecise(stepCm, units) : formatLength(stepCm, units);
}

export interface SnapStatus { label: string; title: string }

/**
 * What the status-bar snapping button shows (#126): the current step, or that snapping is off.
 * Its title says that it opens the one place where snapping is set.
 */
export function snapStatus(
  t: (key: TranslationKey, variables?: Record<string, string | number>) => string,
  snapping: { enabled: boolean; snapToGrid: boolean; gridSize: number },
  units: ProjectSettings['units'],
): SnapStatus {
  const step = snapping.snapToGrid ? snapStepLabel(snapping.gridSize, units) : snapStepLabel(SNAP, units);
  return {
    label: snapping.enabled ? t('canvasDisplay.snap', { step }) : t('canvasDisplay.snapOff'),
    title: t('canvasDisplay.snapMenuHint'),
  };
}

/** The steps the snapping choice offers (#97): 1 and 5 cm for fitting things exactly, the fine step and the default grid. */
export const SNAP_STEPS = [1, 5, SNAP, 25] as const;

/**
 * The steps to choose from, smallest first: the fixed ones and the plan's own grid step, so a plan
 * saved with another grid (say 50 cm) still shows and keeps it.
 */
export function snapSteps(gridSize: number): number[] {
  return [...new Set<number>([...SNAP_STEPS, gridSize])].filter(step => step > 0).sort((a, b) => a - b);
}

/** The step snapping uses now, or null when snapping is off. */
export function currentSnapStep(snapping: { enabled: boolean; snapToGrid: boolean; gridSize: number }): number | null {
  if (!snapping.enabled) return null;
  return snapping.snapToGrid ? snapping.gridSize : SNAP;
}

/**
 * The settings that make a step the current one. The fine step stays the one S switches to; any
 * other step becomes the grid step, so S switches between it and the fine step.
 */
export function settingsForStep(step: number): { snapToGrid: false } | { snapToGrid: true; gridSize: number } {
  return step === SNAP ? { snapToGrid: false } : { snapToGrid: true, gridSize: step };
}
