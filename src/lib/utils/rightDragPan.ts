/**
 * The plan pans with a right-drag, as the 3D view does, and a right-click without a drag still
 * opens the context menu. Browsers send `contextmenu` on the press (macOS, Linux) or after the
 * release (Windows), so the menu waits until the release shows whether the press was a click.
 */
export const RIGHT_DRAG_THRESHOLD = 4;
/** How long after a right-drag a late `contextmenu` (Windows) still belongs to it. */
const LATE_MENU_MS = 500;

export type ContextMenuDecision = 'open' | 'defer' | 'swallow';

export class RightDragPan {
  private press: { x: number; y: number; moved: boolean } | null = null;
  private draggedAt = -Infinity;

  /** A right press on the plan. */
  down(x: number, y: number) {
    this.press = { x, y, moved: false };
  }

  /** The pointer moved; true once the press has become a drag. */
  move(x: number, y: number): boolean {
    if (!this.press) return false;
    if (!this.press.moved && Math.hypot(x - this.press.x, y - this.press.y) >= RIGHT_DRAG_THRESHOLD) this.press.moved = true;
    return this.press.moved;
  }

  get active() { return this.press !== null; }
  get dragging() { return !!this.press?.moved; }

  /** The right button came up; true if it was a click, so a held-back menu may open now. */
  up(now: number): boolean {
    const press = this.press;
    this.press = null;
    if (!press) return false;
    // A click right after a drag is a click of its own: its menu opens, even on Windows.
    this.draggedAt = press.moved ? now : -Infinity;
    return !press.moved;
  }

  /** What to do with a `contextmenu` event arriving now. */
  contextMenu(now: number): ContextMenuDecision {
    if (this.press) return 'defer';
    if (now - this.draggedAt < LATE_MENU_MS) {
      this.draggedAt = -Infinity;
      return 'swallow';
    }
    return 'open';
  }
}
