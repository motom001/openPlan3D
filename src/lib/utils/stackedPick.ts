import type { FurnitureItem, Point } from '$lib/models/types';
import { findFurnitureAt } from './hitTesting';

/**
 * Pieces that lie on top of each other on the plan, such as a socket at 20 cm and one at 200 cm on
 * the same wall: a press on the stack keeps the selected piece (so a drag moves it), and a click
 * that does not move picks the next piece of the stack, topmost first, then round again.
 */

/** Every piece under `p`, topmost first. */
export function furnitureStackAt(p: Point, furniture: FurnitureItem[], zoom?: number): FurnitureItem[] {
  const stack: FurnitureItem[] = [];
  let rest = furniture;
  for (let hit = findFurnitureAt(p, rest, zoom); hit; hit = findFurnitureAt(p, rest, zoom)) {
    stack.push(hit);
    rest = rest.filter(fi => fi.id !== hit!.id);
  }
  return stack;
}

/** The piece a press at a stack takes: the selected one if it is in the stack, else the topmost. */
export function pressedInStack(stack: FurnitureItem[], selectedId: string | null): FurnitureItem | undefined {
  return stack.find(fi => fi.id === selectedId) ?? stack[0];
}

/** The piece a plain click on a stack selects next, after the one selected; undefined for a single piece. */
export function nextInStack(stack: readonly string[], selectedId: string | null): string | undefined {
  if (stack.length < 2) return undefined;
  const at = selectedId ? stack.indexOf(selectedId) : -1;
  return stack[(at + 1) % stack.length];
}

/** A press counts as a click when the pointer moved less than this (screen pixels) before release. */
export const CLICK_SLOP_PX = 4;
