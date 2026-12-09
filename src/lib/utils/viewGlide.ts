/**
 * A double-click on the plan brings that point to the middle of the view, as a double-click in
 * the 3D view makes the clicked point the centre it orbits around. Same duration and easing as
 * the 3D glide; with reduced motion the view moves at once.
 */
export const VIEW_GLIDE_MS = 350;

type Point = { x: number; y: number };

const smoothstep = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };

/** The view's centre `t` milliseconds into a glide from `from` to `to`. */
export function glidePoint(from: Point, to: Point, t: number): Point {
  const k = smoothstep(t / VIEW_GLIDE_MS);
  return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
}

/** Moves the view's centre from `from` to `to` through `apply`; returns a function that stops it. */
export function glideView(from: Point, to: Point, apply: (centre: Point) => void): () => void {
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || typeof requestAnimationFrame !== 'function') { apply(to); return () => {}; }
  const start = performance.now();
  let frame = 0;
  const step = (now: number) => {
    apply(glidePoint(from, to, now - start));
    frame = now - start < VIEW_GLIDE_MS ? requestAnimationFrame(step) : 0;
  };
  frame = requestAnimationFrame(step);
  return () => { if (frame) cancelAnimationFrame(frame); frame = 0; };
}
