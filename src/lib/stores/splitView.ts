import { derived, get, readable, writable } from 'svelte/store';
import { rememberedFlag } from './panelState';

/**
 * Plan and 3D side by side (#206): the plan or the wall view on the left, the 3D view on the right.
 * Only offered on large screens; smaller screens keep one view at a time and show the plan.
 */

/** Narrowest window that gets the side-by-side view, in CSS pixels. */
export const SPLIT_MIN_WIDTH = 1280;
export const SPLIT_RATIO_MIN = 0.25;
export const SPLIT_RATIO_MAX = 0.75;
export const SPLIT_RATIO_DEFAULT = 0.5;
/** How far one arrow key press moves the divider. */
export const SPLIT_RATIO_STEP = 0.02;

/** Whether a window this wide offers the side-by-side view. */
export function splitAvailable(width: number): boolean {
  return Number.isFinite(width) && width >= SPLIT_MIN_WIDTH;
}

/** The left pane's share of the width, kept between 25 % and 75 %. */
export function clampSplitRatio(ratio: number): number {
  if (!Number.isFinite(ratio)) return SPLIT_RATIO_DEFAULT;
  return Math.min(SPLIT_RATIO_MAX, Math.max(SPLIT_RATIO_MIN, ratio));
}

/** A stored ratio, or the default when there is none or it cannot be read. */
export function parseSplitRatio(stored: string | null | undefined): number {
  if (stored == null || stored.trim() === '') return SPLIT_RATIO_DEFAULT;
  return clampSplitRatio(Number(stored));
}

/** True while the window is wide enough. Follows resizes. */
export const wideScreen = readable(false, (set) => {
  if (typeof window === 'undefined' || !window.matchMedia) return;
  const query = window.matchMedia(`(min-width: ${SPLIT_MIN_WIDTH}px)`);
  set(query.matches);
  const change = () => set(query.matches);
  query.addEventListener?.('change', change);
  return () => query.removeEventListener?.('change', change);
});

/** The person chose plan and 3D side by side. Remembered; it shows only on a wide screen and in 2D. */
export const splitPreferred = rememberedFlag('o3d_split_view');

const RATIO_KEY = 'o3d_split_ratio';
function readRatio(): number {
  try { return parseSplitRatio(typeof localStorage !== 'undefined' ? localStorage.getItem(RATIO_KEY) : null); }
  catch { return SPLIT_RATIO_DEFAULT; }
}
const ratioStore = writable(readRatio());
/** The left pane's share of the width. */
export const splitRatio = {
  subscribe: ratioStore.subscribe,
  set(value: number) { ratioStore.set(clampSplitRatio(value)); },
  /** Written once a drag ends or a key moves the divider, not on every pointer move. */
  save() {
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(RATIO_KEY, String(get(ratioStore))); } catch { /* kept for this session */ }
  },
};

/** Whether plan and 3D show side by side now, given the view mode. */
export const splitShownFor = (mode: '2d' | '3d') => derived([splitPreferred, wideScreen], ([preferred, wide]) => mode === '2d' && preferred && wide);

/** Set by the side-by-side view while it is on screen. */
export const splitActive = writable(false);
/** The pane last pointed at or focused: its keyboard shortcuts apply, the other pane's do not. */
export const splitPane = writable<'plan' | '3d'>('plan');

/** True when the side-by-side view shows and the keys belong to the other pane. */
export function keysElsewhere(pane: 'plan' | '3d'): boolean {
  return get(splitActive) && get(splitPane) !== pane;
}
