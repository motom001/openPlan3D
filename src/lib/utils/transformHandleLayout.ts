/**
 * Which resize handles a selected box shows, by its size on screen. A box too small to hold
 * handles at both ends of a side (a 2 cm deep socket) shows none along that side, so the handles
 * do not cover the box and a drag on it moves it instead of resizing it. Its size can still be
 * typed in its properties, or zoom in to get the handles back.
 */
export const HANDLE_ROOM_PX = 28;

export interface HandleLayout {
  /** The four corners. */
  corners: boolean;
  /** Left and right, which change the width. */
  sides: boolean;
  /** Top and bottom, which change the depth. */
  ends: boolean;
}

export function handleLayout(widthPx: number, depthPx: number): HandleLayout {
  const sides = widthPx >= HANDLE_ROOM_PX, ends = depthPx >= HANDLE_ROOM_PX;
  return { corners: sides && ends, sides, ends };
}

/** The resize handles of a `w` × `d` box (screen pixels, centred), as [x, y, corner]. */
export function handlePoints(w: number, d: number): [number, number, boolean][] {
  const { corners, sides, ends } = handleLayout(w, d);
  return [
    ...(corners ? [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]].map(([x, y]) => [x, y, true] as [number, number, boolean]) : []),
    ...(ends ? [[0, -d / 2, false], [0, d / 2, false]] as [number, number, boolean][] : []),
    ...(sides ? [[-w / 2, 0, false], [w / 2, 0, false]] as [number, number, boolean][] : []),
  ];
}
