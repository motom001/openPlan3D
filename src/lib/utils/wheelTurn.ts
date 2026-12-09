/**
 * The wheel turns the selected object when the pointer is over it, as it turns an object being
 * placed. One turn of the wheel arrives as many events; they make one undo step that ends once
 * the wheel rests for `restMs`, or earlier with `flush` (a press on the plan, say).
 */
export const WHEEL_TURN_DEGREES = 15;

/** The rotation in degrees for one wheel event: down turns clockwise, as while placing. */
export const wheelTurnDegrees = (deltaY: number) => deltaY > 0 ? WHEEL_TURN_DEGREES : -WHEEL_TURN_DEGREES;

export function wheelGesture(begin: () => void, end: () => void, restMs = 400) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => { if (!timer) return; clearTimeout(timer); timer = null; end(); };
  const run = (step: () => void) => {
    if (timer) clearTimeout(timer); else begin();
    step();
    timer = setTimeout(flush, restMs);
  };
  return { run, flush };
}
