/**
 * North arrow (#80): where north is on the plan, as one angle per project in degrees clockwise
 * from plan-up (0: north is up). Drawn in a corner of the 2D view and of the plan exports.
 */

/** The angle in [0, 360), or undefined when it is not a finite number. */
export function normalizedNorth(degrees: unknown): number | undefined {
  if (typeof degrees !== 'number' || !Number.isFinite(degrees)) return undefined;
  const value = ((degrees % 360) + 360) % 360;
  return Math.round(value * 10) / 10;
}

/**
 * A compass needle in a ring at (x, y): the red half points to north, an N sits at its tip.
 * Only paths, fills and text, so the SVG and DXF symbol adapters can draw it too.
 */
export function drawNorthArrow(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, degrees: number,
  colors: { ring: string; text: string } = { ring: '#374151', text: '#111827' }): void {
  const a = degrees * Math.PI / 180;
  // Plan-up is -y; turning clockwise by a gives the direction to north.
  const dir = { x: Math.sin(a), y: -Math.cos(a) }, side = { x: Math.cos(a), y: Math.sin(a) };
  const at = (along: number, across: number) => ({ x: x + dir.x * along + side.x * across, y: y + dir.y * along + side.y * across });
  ctx.save();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = colors.ring;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();
  const tip = at(radius * 0.8, 0), tail = at(-radius * 0.8, 0), left = at(0, -radius * 0.28), right = at(0, radius * 0.28);
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y); ctx.lineTo(left.x, left.y); ctx.lineTo(right.x, right.y); ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = colors.ring;
  ctx.beginPath();
  ctx.moveTo(tail.x, tail.y); ctx.lineTo(left.x, left.y); ctx.lineTo(right.x, right.y); ctx.closePath();
  ctx.stroke();
  const label = at(radius + radius * 0.45, 0);
  ctx.fillStyle = colors.text;
  ctx.font = `bold ${Math.round(radius * 0.7)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', label.x, label.y);
  ctx.restore();
}
