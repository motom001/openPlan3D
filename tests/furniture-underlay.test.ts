import { expect, it } from 'vitest';
import { underlayContext, RIM_EXTRA_WIDTH } from '$lib/utils/furnitureUnderlay';

// #330: the footing under a furniture symbol is opaque paper with a rim in the outline colour.
it('turns every fill into opaque paper and every stroke into a wider rim', () => {
  const calls: string[] = [];
  const ctx = { fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, fill() { calls.push(`fill ${this.fillStyle}`); }, stroke() { calls.push(`stroke ${this.strokeStyle} ${this.lineWidth}`); } };
  const view = underlayContext(ctx as unknown as CanvasRenderingContext2D, '#ffffff', '#555');
  view.fillStyle = '#d4a57460'; view.strokeStyle = '#d4a574'; view.lineWidth = 1.5; view.globalAlpha = .4;
  view.fill(); view.stroke();
  expect(calls).toEqual(['fill #ffffff', `stroke #555 ${1.5 + RIM_EXTRA_WIDTH}`]);
  expect(ctx.globalAlpha).toBe(1);
});
