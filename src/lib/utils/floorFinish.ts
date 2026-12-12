import type { FloorFinish, FloorFinishMaterial, FloorFinishPattern } from '$lib/models/types';

/** Materials a floor finish can be made of. The material sets the surface feel; the look comes from pattern and colours. */
export const FLOOR_FINISH_MATERIALS: readonly FloorFinishMaterial[] = ['wood', 'laminate', 'vinyl', 'tile', 'stone', 'carpet', 'concrete'];
/** Patterns, independent of the material: vinyl can be laid as planks, stone as a checkerboard. */
export const FLOOR_FINISH_PATTERNS: readonly FloorFinishPattern[] = ['plain', 'planks', 'herringbone', 'grid', 'checkerboard', 'running-bond'];

/** Patterns that use a second colour: the other tiles of a checkerboard, the joints of tiles and bricks. */
export const TWO_COLOUR_PATTERNS: ReadonlySet<FloorFinishPattern> = new Set(['grid', 'checkerboard', 'running-bond']);

const DEFAULTS: Record<FloorFinishMaterial, FloorFinish> = {
  wood: { material: 'wood', pattern: 'planks', colors: ['#c49a6c'] },
  laminate: { material: 'laminate', pattern: 'planks', colors: ['#b8956a'] },
  vinyl: { material: 'vinyl', pattern: 'planks', colors: ['#a8a29e'] },
  tile: { material: 'tile', pattern: 'grid', colors: ['#e7e5e4', '#a8a29e'] },
  stone: { material: 'stone', pattern: 'running-bond', colors: ['#9ca3af', '#6b7280'] },
  carpet: { material: 'carpet', pattern: 'plain', colors: ['#94a3b8'] },
  concrete: { material: 'concrete', pattern: 'plain', colors: ['#a3a3a3'] },
};

const ROUGHNESS: Record<FloorFinishMaterial, number> = { wood: 0.7, laminate: 0.5, vinyl: 0.6, tile: 0.3, stone: 0.5, carpet: 1, concrete: 0.85 };

export function defaultFloorFinish(material: FloorFinishMaterial = 'wood'): FloorFinish {
  const finish = DEFAULTS[material] ?? DEFAULTS.wood;
  return { ...finish, colors: [...finish.colors] };
}

/** Changing the material keeps the chosen pattern and colours; only a new user starts from the material's defaults. */
export function withMaterial(finish: FloorFinish, material: FloorFinishMaterial): FloorFinish {
  return { ...finish, material };
}

export function withPattern(finish: FloorFinish, pattern: FloorFinishPattern): FloorFinish {
  const colors = [...finish.colors];
  if (TWO_COLOUR_PATTERNS.has(pattern) && colors.length < 2) colors.push(secondColour(pattern, colors[0] ?? '#cccccc'));
  return { ...finish, pattern, colors };
}

export function withColour(finish: FloorFinish, index: 0 | 1, colour: string): FloorFinish {
  const colors = [...finish.colors];
  colors[index] = colour;
  if (!colors[0]) colors[0] = DEFAULTS[finish.material]?.colors[0] ?? '#cccccc';
  return { ...finish, colors };
}

/** A second colour that reads well next to the first: joints are darker, a checkerboard contrasts. */
function secondColour(pattern: FloorFinishPattern, first: string): string {
  return pattern === 'checkerboard' ? (luminance(first) > 0.5 ? '#374151' : '#f5f5f4') : shade(first, -0.35);
}

export function floorFinishRoughness(finish: FloorFinish): number {
  return ROUGHNESS[finish.material] ?? 0.7;
}

/** Real size, in centimetres, of one repeat of the pattern drawn by {@link floorFinishCanvas}. */
export function floorFinishRepeatCm(finish: FloorFinish): number {
  switch (finish.pattern) {
    case 'herringbone': return 60;
    case 'grid': case 'checkerboard': return 60;
    case 'running-bond': return 120;
    case 'planks': return 240;
    default: return 100;
  }
}

/** The colours a finish is drawn with; missing or unreadable entries fall back to the material's defaults. */
export function finishColours(finish: FloorFinish): [string, string] {
  const fallback = DEFAULTS[finish.material] ?? DEFAULTS.wood;
  const first = isHex(finish.colors?.[0]) ? finish.colors[0] : fallback.colors[0];
  const second = isHex(finish.colors?.[1]) ? finish.colors[1] : secondColour(finish.pattern, first);
  return [first, second];
}

const SIZE = 256;
const cache = new Map<string, HTMLCanvasElement>();

export function floorFinishKey(finish: FloorFinish): string {
  return [finish.material, finish.pattern, ...finishColours(finish)].join('|');
}

/** One seamless repeat of the finish, {@link floorFinishRepeatCm} wide, drawn in its colours. Cached per look. */
export function floorFinishCanvas(finish: FloorFinish): HTMLCanvasElement | null {
  const key = floorFinishKey(finish);
  const hit = cache.get(key);
  if (hit) return hit;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  drawFinish(ctx, finish);
  if (cache.size > 64) cache.clear();
  cache.set(key, canvas);
  return canvas;
}

type Draw = { ctx: CanvasRenderingContext2D; a: string; b: string; px: number; random: () => number;
  rect: (x: number, y: number, w: number, h: number, colour: string) => void; vary: (amount: number) => string };

function drawPlanks({ ctx, a, px, random, rect, vary }: Draw): void {
  // Planks 20 cm wide; each row has one joint at a random place, so rows do not line up.
  const rowH = 20 * px;
  for (let row = 0; row * rowH < SIZE; row++) {
    const joint = random() * SIZE;
    const y = row * rowH;
    rect(0, y, SIZE, rowH, vary(0.16));
    rect(joint, y, SIZE - joint, rowH, vary(0.16));
    rect(joint - 0.5, y, 1, rowH, shade(a, -0.3));
    rect(0, y + rowH - 1, SIZE, 1, shade(a, -0.3));
    grain(ctx, y, rowH, a, random);
  }
}

function drawHerringboneBlock({ ctx, rect, vary }: Draw, [bx, by, bw, bh]: number[]): void {
  if (bx > SIZE || by > SIZE || bx + bw < 0 || by + bh < 0) return;
  for (const dy of [0, SIZE, -SIZE]) {
    rect(bx, by + dy, bw, bh, vary(0.16));
    ctx.strokeRect(bx + 0.5, by + dy + 0.5, bw - 1, bh - 1);
  }
}

function drawHerringbone(draw: Draw): void {
  // Blocks 30 × 7.5 cm; the pattern repeats every 8 block widths in both directions.
  const u = SIZE / 8, n = 4;
  draw.ctx.strokeStyle = shade(draw.a, -0.3); draw.ctx.lineWidth = 1;
  for (let k = -n * 2; k < 8 + n; k++) for (let shift = -2; shift <= 2; shift++) {
    const x = (k + shift * 2 * n) * u, y = k * u;
    drawHerringboneBlock(draw, [x, y, n * u, u]);
    drawHerringboneBlock(draw, [x, y + u, u, n * u]);
  }
}

function drawTiles({ a, b, px, rect }: Draw, checkerboard: boolean): void {
  // Tiles 30 × 30 cm with 3 mm joints (grid) or alternating colours (checkerboard).
  const tile = 30 * px;
  for (let i = 0; i * tile < SIZE; i++) for (let j = 0; j * tile < SIZE; j++) {
    rect(i * tile, j * tile, tile, tile, checkerboard && (i + j) % 2 ? b : a);
  }
  if (!checkerboard) for (let i = 0; i * tile < SIZE; i++) { rect(i * tile, 0, 1.5, SIZE, b); rect(0, i * tile, SIZE, 1.5, b); }
}

function drawRunningBond({ b, px, rect, vary }: Draw): void {
  // Slabs 60 × 30 cm, every second row shifted by half a slab.
  const w = 60 * px, h = 30 * px;
  rect(0, 0, SIZE, SIZE, b);
  for (let row = 0; row * h < SIZE; row++) for (let col = -1; col * w < SIZE; col++) {
    const x = col * w + (row % 2 ? w / 2 : 0);
    rect(x + 1, row * h + 1, w - 2, h - 2, vary(0.1));
  }
}

function drawPlain({ a, random, rect }: Draw): void {
  rect(0, 0, SIZE, SIZE, a);
  // A light speckle so a plain floor still reads as a surface, not as a hole.
  for (let i = 0; i < 900; i++) rect(random() * SIZE, random() * SIZE, 1, 1, shade(a, (random() - 0.5) * 0.12));
}

function drawFinish(ctx: CanvasRenderingContext2D, finish: FloorFinish): void {
  const [a, b] = finishColours(finish);
  const random = seeded(hash(floorFinishKey(finish)));
  const draw: Draw = {
    ctx, a, b, random, px: SIZE / floorFinishRepeatCm(finish),
    rect: (x, y, w, h, colour) => { ctx.fillStyle = colour; ctx.fillRect(x, y, w, h); },
    vary: amount => shade(a, (random() - 0.5) * amount),
  };
  switch (finish.pattern) {
    case 'planks': return drawPlanks(draw);
    case 'herringbone': return drawHerringbone(draw);
    case 'grid': case 'checkerboard': return drawTiles(draw, finish.pattern === 'checkerboard');
    case 'running-bond': return drawRunningBond(draw);
    default: return drawPlain(draw);
  }
}

function grain(ctx: CanvasRenderingContext2D, y: number, h: number, colour: string, random: () => number): void {
  ctx.strokeStyle = shade(colour, -0.12); ctx.globalAlpha = 0.5; ctx.lineWidth = 0.6;
  for (let i = 0; i < 4; i++) {
    const gy = y + h * (0.2 + random() * 0.6);
    ctx.beginPath(); ctx.moveTo(0, gy);
    ctx.bezierCurveTo(SIZE / 3, gy + (random() - 0.5) * 3, (2 * SIZE) / 3, gy + (random() - 0.5) * 3, SIZE, gy);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function isHex(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/** Lighter (amount > 0) or darker (amount < 0), by a fraction of the way to white or black. */
export function shade(hex: string, amount: number): string {
  const target = amount > 0 ? 255 : 0, t = Math.min(1, Math.abs(amount));
  return '#' + rgb(hex).map(c => Math.round(c + (target - c) * t).toString(16).padStart(2, '0')).join('');
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function seeded(seed: number): () => number {
  let s = seed || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
}
