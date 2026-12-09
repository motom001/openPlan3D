import { describe, expect, it, vi } from 'vitest';
import { RightDragPan, RIGHT_DRAG_THRESHOLD } from '$lib/utils/rightDragPan';
import { glidePoint, VIEW_GLIDE_MS } from '$lib/utils/viewGlide';
import { wheelGesture, wheelTurnDegrees } from '$lib/utils/wheelTurn';
import { labelCentre, selectionBox, toolbarPlace, ROTATE_HANDLE_GAP_PX, TOOLBAR_SIZE } from '$lib/utils/selectionClearance';

// The plan and the 3D view answer the mouse the same way: right or middle drag moves the view,
// a double-click brings a point to the middle, the wheel turns an object under the pointer.

describe('a right-drag on the plan', () => {
  it('pans once it has moved, and then keeps the context menu shut (menu on the press, as on macOS and Linux)', () => {
    const pan = new RightDragPan();
    pan.down(100, 100);
    expect(pan.contextMenu(0)).toBe('defer');
    expect(pan.move(101, 101)).toBe(false);
    expect(pan.move(100 + RIGHT_DRAG_THRESHOLD, 100)).toBe(true);
    expect(pan.up(10)).toBe(false); // a drag: the held-back menu is dropped
  });

  it('swallows the menu that Windows sends after the release of a drag, but only that one', () => {
    const pan = new RightDragPan();
    pan.down(0, 0); pan.move(50, 0); pan.up(1000);
    expect(pan.contextMenu(1010)).toBe('swallow');
    expect(pan.contextMenu(1020)).toBe('open'); // Shift+F10 right after still opens it
  });

  it('opens the menu of a right-click that follows a drag at once', () => {
    const pan = new RightDragPan();
    pan.down(0, 0); pan.move(50, 0); pan.up(1000);
    pan.down(0, 0);
    expect(pan.contextMenu(1040)).toBe('defer');
    expect(pan.up(1041)).toBe(true);
    expect(pan.contextMenu(1041)).toBe('open'); // the held-back menu, opened from the release
  });

  it('opens the menu for a right-click without a drag', () => {
    const pan = new RightDragPan();
    pan.down(0, 0);
    expect(pan.contextMenu(0)).toBe('defer');
    expect(pan.up(5)).toBe(true); // the caller opens the held-back menu now
    pan.down(0, 0); pan.up(5);
    expect(pan.contextMenu(6)).toBe('open'); // Windows: the menu comes after the release
  });
});

describe('a double-click on the plan', () => {
  it('glides the clicked point to the middle in the same time as the 3D view', () => {
    const from = { x: 0, y: 0 }, to = { x: 200, y: -100 };
    expect(VIEW_GLIDE_MS).toBe(350);
    expect(glidePoint(from, to, 0)).toEqual(from);
    expect(glidePoint(from, to, VIEW_GLIDE_MS / 2)).toEqual({ x: 100, y: -50 });
    expect(glidePoint(from, to, VIEW_GLIDE_MS * 2)).toEqual(to);
  });
});

describe('the wheel over a selected object', () => {
  it('turns it the way it turns an object being placed', () => {
    expect(wheelTurnDegrees(120)).toBe(15);
    expect(wheelTurnDegrees(-3)).toBe(-15);
  });

  it('makes one undo step of one turn of the wheel', () => {
    vi.useFakeTimers();
    const begin = vi.fn(), end = vi.fn(), step = vi.fn();
    const wheel = wheelGesture(begin, end, 400);
    wheel.run(step); vi.advanceTimersByTime(100); wheel.run(step); wheel.run(step);
    expect([begin.mock.calls.length, end.mock.calls.length, step.mock.calls.length]).toEqual([1, 0, 3]);
    vi.advanceTimersByTime(400);
    expect(end).toHaveBeenCalledTimes(1);
    wheel.run(step); wheel.flush(); wheel.flush();
    expect([begin.mock.calls.length, end.mock.calls.length]).toEqual([2, 2]);
    vi.useRealTimers();
  });
});

describe('the rotation handle of a selected object', () => {
  const box = selectionBox({ x: 300, y: 300 }, 40, 40, 0);

  it('stands above the object, turning with it', () => {
    expect(box.handle).toEqual({ x: 300, y: 280 - ROTATE_HANDLE_GAP_PX });
    const turned = selectionBox({ x: 300, y: 300 }, 40, 40, 90).handle;
    expect(turned.x).toBeCloseTo(300 + 20 + ROTATE_HANDLE_GAP_PX);
    expect(turned.y).toBeCloseTo(300);
  });

  it('is not covered by a short distance label: the label moves beside its line', () => {
    // 27 cm up to the desk: the line runs from the top edge straight through the handle.
    const from = { x: 300, y: 280 }, to = { x: 300, y: 250 };
    const centre = labelCentre(from, to, 40, 14, [box.handleRect]);
    const r = box.handleRect;
    const clear = centre.x - 20 >= r.x + r.w || centre.x + 20 <= r.x || centre.y - 7 >= r.y + r.h || centre.y + 7 <= r.y;
    expect(clear).toBe(true);
    expect(centre.y).toBe(265); // still level with its line
  });

  it('keeps a label in the middle of its line when nothing is in the way', () => {
    expect(labelCentre({ x: 320, y: 300 }, { x: 400, y: 300 }, 40, 14, [box.handleRect])).toEqual({ x: 360, y: 300 });
  });

  it('is not covered by the toolbar, which goes below the object', () => {
    const bar = toolbarPlace(box, 900);
    expect(bar.y).toBeGreaterThan(320);
    expect(bar.x + TOOLBAR_SIZE.w / 2).toBe(300);
    // Near the bottom of the canvas it goes above the handle instead.
    const above = toolbarPlace(box, 340);
    expect(above.y + TOOLBAR_SIZE.h).toBeLessThanOrEqual(box.handleRect.y);
  });
});
