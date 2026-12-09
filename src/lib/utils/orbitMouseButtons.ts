import { MOUSE } from 'three';

/** OrbitControls' button mapping: drag with the left button to orbit and the right to pan, or the
 * other way round with Settings > "Swap the mouse buttons in 3D" (issue #161). The middle button
 * pans as well, so the right and the middle button move the view in the 3D view as in the plan;
 * the wheel still zooms. */
export function orbitMouseButtons(swapped: boolean | undefined) {
  return swapped
    ? { LEFT: MOUSE.PAN, MIDDLE: MOUSE.PAN, RIGHT: MOUSE.ROTATE }
    : { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.PAN, RIGHT: MOUSE.PAN };
}
