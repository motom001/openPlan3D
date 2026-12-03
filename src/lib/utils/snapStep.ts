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
