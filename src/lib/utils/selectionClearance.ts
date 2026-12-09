/**
 * Keeps the rotation handle of a selected object free. The object's distance labels and its
 * floating toolbar used to sit right on it: the top distance runs from the top of the object
 * straight through the handle, and the toolbar stood just above the object's centre.
 * Everything here works in screen pixels.
 */
type Point = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };

/** How far the rotation handle stands above the object's top edge, as `findBoxHandleAt` picks it. */
export const ROTATE_HANDLE_GAP_PX = 18;
/** Room kept free around the handle (its hit area is 8 px each way). */
const HANDLE_CLEARANCE_PX = 10;
/** The selection toolbar's size, a little generous; it holds three to five small buttons. */
export const TOOLBAR_SIZE = { w: 132, h: 34 };
const TOOLBAR_GAP_PX = 12;

const rotate = (x: number, y: number, degrees: number) => {
  const a = (degrees * Math.PI) / 180;
  return { x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) };
};

/** The rotated selection box of an object `widthPx` × `depthPx` around `centre`: its corners and its handle. */
export function selectionBox(centre: Point, widthPx: number, depthPx: number, rotation: number) {
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
    const p = rotate((sx * widthPx) / 2, (sy * depthPx) / 2, rotation);
    return { x: centre.x + p.x, y: centre.y + p.y };
  });
  const h = rotate(0, -depthPx / 2 - ROTATE_HANDLE_GAP_PX, rotation);
  const handle = { x: centre.x + h.x, y: centre.y + h.y };
  const r = HANDLE_CLEARANCE_PX;
  return { corners, handle, handleRect: { x: handle.x - r, y: handle.y - r, w: 2 * r, h: 2 * r } };
}

/**
 * Where the selection toolbar goes: centred below the object, clear of its handles; above the
 * handle instead when below would leave the canvas. Returns the toolbar's top left corner.
 */
export function toolbarPlace(box: ReturnType<typeof selectionBox>, canvasHeight: number): Point {
  const xs = box.corners.map(c => c.x), ys = [...box.corners.map(c => c.y), box.handle.y];
  const x = (Math.min(...xs) + Math.max(...xs)) / 2 - TOOLBAR_SIZE.w / 2;
  const below = Math.max(...box.corners.map(c => c.y)) + TOOLBAR_GAP_PX;
  if (below + TOOLBAR_SIZE.h <= canvasHeight) return { x, y: below };
  return { x, y: Math.min(...ys) - HANDLE_CLEARANCE_PX - TOOLBAR_SIZE.h };
}

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * The centre for a distance label `w` × `h` on the line from `from` to `to`: its middle, or, if
 * that covers something in `keepClear`, moved sideways off the line until it no longer does.
 */
export function labelCentre(from: Point, to: Point, w: number, h: number, keepClear: Rect[]): Point {
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const len = Math.hypot(to.x - from.x, to.y - from.y);
  const at = (p: Point): Rect => ({ x: p.x - w / 2, y: p.y - h / 2, w, h });
  if (!len || !keepClear.some(r => overlaps(at(mid), r))) return mid;
  const n = { x: -(to.y - from.y) / len, y: (to.x - from.x) / len };
  for (let step = 4; step <= 400; step += 4) {
    for (const side of [1, -1]) {
      const p = { x: mid.x + n.x * step * side, y: mid.y + n.y * step * side };
      if (!keepClear.some(r => overlaps(at(p), r))) return p;
    }
  }
  return mid;
}
