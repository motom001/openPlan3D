import type { FurnitureItem } from '$lib/models/types';

/**
 * Usual height of a device's drain outlet above the finished floor, in cm. No standard fixes these;
 * they are common installation heights and depend on the product, so each device can carry its own
 * (`drainHeight`). A host such as DomusVox checks the fall from here to the riser.
 * Shower and bathtub drain at the floor; the trap lies in the screed.
 */
export const USUAL_DRAIN_HEIGHTS: Readonly<Record<string, number>> = {
  sink_b: 55, sink_k: 55, toilet: 22, shower: 0, bathtub: 5, washer: 60, washer_dryer: 60, dishwasher: 50,
};

/** The highest drain outlet the editor takes, in cm above the floor. */
export const MAX_DRAIN_HEIGHT = 200;

export const hasDrain = (item: Pick<FurnitureItem, 'catalogId'>): boolean => Object.hasOwn(USUAL_DRAIN_HEIGHTS, item.catalogId);

/** The given or usual drain height of a device in cm, or undefined for an item without a drain. */
export function drainHeight(item: Pick<FurnitureItem, 'catalogId' | 'drainHeight'>): number | undefined {
  if (!hasDrain(item)) return undefined;
  return item.drainHeight ?? USUAL_DRAIN_HEIGHTS[item.catalogId];
}

/** A drain height read from a prepared handoff object (metres), in cm; left out when missing or out of range. */
export function importedDrainHeight(object: object, prepared: boolean): { drainHeight?: number } {
  const m = (object as { drainHeight?: unknown }).drainHeight;
  return prepared && typeof m === 'number' && m >= 0 && m * 100 <= MAX_DRAIN_HEIGHT ? { drainHeight: Math.round(m * 1000) / 10 } : {};
}
