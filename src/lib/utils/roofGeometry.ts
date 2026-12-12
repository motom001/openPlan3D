import { ROOF_DEFAULTS, MAX_PITCH, ridgeAxis, roofOverhangs, type Roof } from './roof';

/**
 * The faces of a roof (#230) as triangles, from its values and the rectangle it covers. Worked out
 * along the ridge (u), across it (v) and up (z, from the top of the walls), then turned onto the
 * plan. Shapes after the usual parametric roofs: gable, half-hip, hip, shed, flat, pyramid, mansard.
 */

type P = [number, number, number];
type Box = { minX: number; minY: number; maxX: number; maxY: number };

const tan = (degrees: number) => Math.tan((Math.min(Math.max(degrees, 0), MAX_PITCH) * Math.PI) / 180);

function quad(out: P[][], a: P, b: P, c: P, d: P) { out.push([a, b, c], [a, c, d]); }

/** A hipped roof over ±a × ±b from height z; a ridge of length 2·max(0, a−b), or an apex for a pyramid. */
function hipped(out: P[][], { a, b, z, t, apex }: { a: number; b: number; z: number; t: number; apex: boolean }) {
  if (apex) {
    const top: P = [0, 0, z + Math.min(a, b) * t];
    const corners: P[] = [[-a, -b, z], [a, -b, z], [a, b, z], [-a, b, z]];
    corners.forEach((c, i) => out.push([c, corners[(i + 1) % 4], top]));
    return;
  }
  const r = Math.max(0, a - b), zr = z + b * t;
  quad(out, [-a, -b, z], [a, -b, z], [r, 0, zr], [-r, 0, zr]);
  quad(out, [a, b, z], [-a, b, z], [-r, 0, zr], [r, 0, zr]);
  out.push([[-a, b, z], [-a, -b, z], [-r, 0, zr]], [[a, -b, z], [a, b, z], [r, 0, zr]]);
}

/** Overhangs along the ridge (u) and across it (v), each at the low and the high end, in cm. */
export type Overhangs = { u0: number; u1: number; v0: number; v1: number };

/** The roof's triangles around the middle of its footprint, in (u, v, z). `sides` sets the
 *  overhang per side for gable, lean-to and flat roofs (#348); by default `overhang` all round. */
export function roofFaces(roof: Roof, length: number, width: number, sides?: Overhangs): P[][] {
  const out: P[][] = [];
  const o = Math.max(0, roof.overhang ?? ROOF_DEFAULTS.overhang);
  const { u0, u1, v0, v1 } = sides ?? { u0: o, u1: o, v0: o, v1: o };
  const l = length / 2, w = width / 2, a = l + o, b = w + o, t = tan(roof.pitch);
  const z0 = -o * t;
  // The far ends of the roof along and across the ridge.
  const a0 = -(l + u0), a1 = l + u1, b0 = -(w + v0), b1 = w + v1;
  switch (roof.shape) {
    case 'flat': {
      const h = ROOF_DEFAULTS.flatThickness;
      quad(out, [a0, b0, h], [a1, b0, h], [a1, b1, h], [a0, b1, h]);
      quad(out, [a0, b0, 0], [a0, b1, 0], [a1, b1, 0], [a1, b0, 0]);
      quad(out, [a0, b0, 0], [a1, b0, 0], [a1, b0, h], [a0, b0, h]);
      quad(out, [a1, b1, 0], [a0, b1, 0], [a0, b1, h], [a1, b1, h]);
      quad(out, [a0, b1, 0], [a0, b0, 0], [a0, b0, h], [a0, b1, h]);
      quad(out, [a1, b0, 0], [a1, b1, 0], [a1, b1, h], [a1, b0, h]);
      break;
    }
    case 'gable': {
      // Each side falls from the ridge over the middle of the walls; its eave ends lower the further it reaches.
      const zr = w * t;
      quad(out, [a0, b0, -v0 * t], [a1, b0, -v0 * t], [a1, 0, zr], [a0, 0, zr]);
      quad(out, [a1, b1, -v1 * t], [a0, b1, -v1 * t], [a0, 0, zr], [a1, 0, zr]);
      // The gable walls up to the ridge, flush with the walls below.
      for (const u of [-l, l]) out.push([[u, -w, 0], [u, w, 0], [u, 0, zr]]);
      break;
    }
    case 'halfHip': {
      // A gable whose top is hipped back: the upper part of each gable end slopes like the sides.
      const zr = w * t, f = 0.35, zc = zr - f * b * t, r = a - f * b;
      for (const side of [-1, 1]) {
        const s = (u: number, v: number, z: number): P => [u, side * v, z];
        const face: P[] = [s(-a, -b, z0), s(a, -b, z0), s(a, -f * b, zc), s(r, 0, zr), s(-r, 0, zr), s(-a, -f * b, zc)];
        for (let i = 1; i < face.length - 1; i++) out.push(side < 0 ? [face[0], face[i], face[i + 1]] : [face[0], face[i + 1], face[i]]);
      }
      for (const u of [-1, 1]) {
        out.push([[u * a, -f * b, zc], [u * a, f * b, zc], [u * r, 0, zr]]);
        quad(out, [u * l, -w, 0], [u * l, w, 0], [u * l, f * b, zc], [u * l, -f * b, zc]);
      }
      break;
    }
    case 'shed': {
      // One plane rising from the wall at −v; it ends past the walls on both sides.
      const high = 2 * w * t;
      quad(out, [a0, b0, -v0 * t], [a1, b0, -v0 * t], [a1, b1, (2 * w + v1) * t], [a0, b1, (2 * w + v1) * t]);
      for (const u of [-l, l]) out.push([[u, -w, 0], [u, w, 0], [u, w, high]]);
      quad(out, [-l, w, 0], [l, w, 0], [l, w, high], [-l, w, high]);
      break;
    }
    case 'hip':
    case 'pyramid':
      hipped(out, { a, b, z: z0, t, apex: roof.shape === 'pyramid' });
      break;
    case 'mansard': {
      // A steep lower part up to a break a little inside the walls, then a flat-pitched hipped top.
      const inset = Math.min(l, w) * 0.25, zb = inset * t;
      const ia = l - inset, ib = w - inset;
      const outer: P[] = [[-a, -b, z0], [a, -b, z0], [a, b, z0], [-a, b, z0]];
      const inner: P[] = [[-ia, -ib, zb], [ia, -ib, zb], [ia, ib, zb], [-ia, ib, zb]];
      for (let i = 0; i < 4; i++) quad(out, outer[i], outer[(i + 1) % 4], inner[(i + 1) % 4], inner[i]);
      hipped(out, { a: ia, b: ib, z: zb, t: tan(roof.upperPitch ?? ROOF_DEFAULTS.upperPitch), apex: false });
      break;
    }
  }
  return out;
}

/** The roof's triangles on the plan: each corner as [x, height above the walls, y], in cm. */
export function roofTriangles(roof: Roof, box: Box): [number, number, number][][] {
  const axis = ridgeAxis(roof, box);
  const cx = (box.minX + box.maxX) / 2, cy = (box.minY + box.maxY) / 2;
  const sx = box.maxX - box.minX, sy = box.maxY - box.minY;
  // A lean-to is low at −v; falling to the bottom or right turns it round (#342).
  const flip = roof.shape === 'shed' && (roof.fall === 'bottom' || roof.fall === 'right') ? -1 : 1;
  // The plan's sides in the roof's own frame: u runs along x or y, v across, turned round by `flip`.
  const o = roofOverhangs(roof);
  const [lo, hi] = axis === 'x' ? [o.top, o.bottom] : [o.left, o.right];
  const sides: Overhangs = axis === 'x'
    ? { u0: o.left, u1: o.right, v0: flip > 0 ? lo : hi, v1: flip > 0 ? hi : lo }
    : { u0: o.top, u1: o.bottom, v0: flip > 0 ? lo : hi, v1: flip > 0 ? hi : lo };
  const faces = axis === 'x' ? roofFaces(roof, sx, sy, sides) : roofFaces(roof, sy, sx, sides);
  return faces.map(face => face.map(([u, v, z]) => (axis === 'x' ? [cx + u, z, cy + flip * v] : [cx + flip * v, z, cy + u]) as [number, number, number]));
}

/** The highest point of the roof above the walls, in cm. */
export function roofHeight(roof: Roof, box: Box): number {
  return Math.max(0, ...roofTriangles(roof, box).flat().map(p => p[1]));
}
