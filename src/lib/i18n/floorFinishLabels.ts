import type { TranslationKey } from './index';
import type { FloorFinishMaterial, FloorFinishPattern } from '$lib/models/types';

export const floorFinishMaterialLabels: Record<FloorFinishMaterial, TranslationKey> = {
  wood: 'floorFinish.material.wood', laminate: 'floorFinish.material.laminate', vinyl: 'floorFinish.material.vinyl',
  tile: 'floorFinish.material.tile', stone: 'floorFinish.material.stone', carpet: 'floorFinish.material.carpet',
  concrete: 'floorFinish.material.concrete',
};

export const floorFinishPatternLabels: Record<FloorFinishPattern, TranslationKey> = {
  plain: 'floorFinish.pattern.plain', planks: 'floorFinish.pattern.planks', herringbone: 'floorFinish.pattern.herringbone',
  grid: 'floorFinish.pattern.grid', checkerboard: 'floorFinish.pattern.checkerboard', 'running-bond': 'floorFinish.pattern.running-bond',
};
