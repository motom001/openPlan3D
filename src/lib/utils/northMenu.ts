import { get } from 'svelte/store';
import { clearNorth, currentProject, moveNorthArrow, setNorthAngle, setNorthArrowShown } from '$lib/stores/project';
import { northArrowSelected } from '$lib/stores/northArrow';

/** The north arrow's own context menu (#334): turn, point up, back to its place, hide, remove. */
export const NORTH_MENU_ACTIONS = ['north-turn-cw', 'north-turn-ccw', 'north-up', 'north-auto-position', 'north-hide', 'north-remove'] as const;
export type NorthMenuAction = (typeof NORTH_MENU_ACTIONS)[number];

/** Runs a north arrow menu action; false when `action` is not one of them. Each is one undo step. */
export function runNorthMenuAction(action: string): boolean {
  const angle = get(currentProject)?.north?.angle ?? 0;
  switch (action as NorthMenuAction) {
    case 'north-turn-cw': setNorthAngle(angle + 90); return true;
    case 'north-turn-ccw': setNorthAngle(angle - 90); return true;
    case 'north-up': setNorthAngle(0); return true;
    case 'north-auto-position': moveNorthArrow(null); return true;
    case 'north-hide': setNorthArrowShown(false); northArrowSelected.set(false); return true;
    case 'north-remove': clearNorth(); northArrowSelected.set(false); return true;
    default: return false;
  }
}
