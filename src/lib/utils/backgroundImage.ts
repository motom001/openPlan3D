import type { BackgroundImage, Point } from '$lib/models/types';

/** The image is drawn centred on `position`, rotated by `rotation` degrees and sized `width × scale`. */
export function backgroundContains(bg: BackgroundImage, imageWidth: number, imageHeight: number, p: Point): boolean {
  const angle = -bg.rotation * Math.PI / 180;
  const dx = p.x - bg.position.x;
  const dy = p.y - bg.position.y;
  const x = dx * Math.cos(angle) - dy * Math.sin(angle);
  const y = dx * Math.sin(angle) + dy * Math.cos(angle);
  return Math.abs(x) <= imageWidth * bg.scale / 2 && Math.abs(y) <= imageHeight * bg.scale / 2;
}

/**
 * Move, turn and scale the image so the two points picked on it land on the two plan points.
 * Returns null when either pair is too close together to define a direction.
 */
export function fitBackground(
  bg: Pick<BackgroundImage, 'position' | 'scale' | 'rotation'>,
  image: [Point, Point],
  plan: [Point, Point],
): Pick<BackgroundImage, 'position' | 'scale' | 'rotation'> | null {
  const ax = image[1].x - image[0].x, ay = image[1].y - image[0].y;
  const bx = plan[1].x - plan[0].x, by = plan[1].y - plan[0].y;
  const a = Math.hypot(ax, ay), b = Math.hypot(bx, by);
  if (!(a > 1e-6) || !(b > 1e-6)) return null;
  const k = b / a;
  const turn = Math.atan2(by, bx) - Math.atan2(ay, ax);
  const cos = Math.cos(turn), sin = Math.sin(turn);
  const rx = bg.position.x - image[0].x, ry = bg.position.y - image[0].y;
  const position = {
    x: plan[0].x + k * (rx * cos - ry * sin),
    y: plan[0].y + k * (rx * sin + ry * cos),
  };
  let rotation = (bg.rotation + turn * 180 / Math.PI) % 360;
  if (rotation > 180) rotation -= 360;
  if (rotation <= -180) rotation += 360;
  return { position, scale: bg.scale * k, rotation };
}
