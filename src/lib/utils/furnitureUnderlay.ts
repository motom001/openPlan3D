/**
 * Furniture that stands out from any floor (#330). Symbols are drawn in translucent tints of their
 * own colour, which vanish on a wooden or tiled floor. Before the symbol itself, the same calls run
 * through this view of the context: every fill becomes opaque paper, so no floor pattern shows
 * through, and every stroke becomes a wider rim in the palette's outline colour, which stays
 * visible around and inside the symbol whatever the floor (WCAG 1.4.11, 3:1 for graphics).
 */
export const RIM_EXTRA_WIDTH = 2;

export function underlayContext(ctx: CanvasRenderingContext2D, paper: string, rim: string): CanvasRenderingContext2D {
  return new Proxy(ctx, {
    get(target, key) {
      // Read from the context itself: its accessors and methods reject the proxy as `this`.
      const value = Reflect.get(target, key, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
    set(target, key, value) {
      if (key === 'fillStyle') value = paper;
      else if (key === 'strokeStyle') value = rim;
      else if (key === 'lineWidth') value = Number(value) + RIM_EXTRA_WIDTH;
      else if (key === 'globalAlpha') value = 1;
      return Reflect.set(target, key, value, target);
    },
  });
}
