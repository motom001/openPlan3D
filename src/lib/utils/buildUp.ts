/**
 * Floor and ceiling build-up of a floor (#354): the layers from its surface down to the ceiling of the room
 * below, the templates to start from, and what follows from the layers (ceiling thickness, what the ceiling is
 * built of, the floor's insulation). The underfloor heating is a layer of its own: the heating screed.
 */
import { INSULATION_MATERIALS, type BuildUpLayer, type BuildUpMaterial, type Floor, type Insulation, type InsulationMaterial, type SlabMaterial } from '$lib/models/types';

/** Colour in the section and the layer bar, and the usual thickness in cm of a new layer. */
export const BUILD_UP_LOOK: Record<BuildUpMaterial, { color: string; thickness: number }> = {
  finish: { color: '#c08a52', thickness: 1.5 },
  cement_screed: { color: '#b8b8b0', thickness: 5 },
  heating_screed: { color: '#e07a5f', thickness: 6.5 },
  anhydrite_screed: { color: '#d6d3c4', thickness: 5 },
  dry_screed: { color: '#e2cfa8', thickness: 2.5 },
  separating_layer: { color: '#60a5fa', thickness: 0.1 },
  impact_sound: { color: '#fde68a', thickness: 3 },
  eps: { color: '#f5f5f4', thickness: 6 },
  xps: { color: '#93c5fd', thickness: 8 },
  mineral_wool: { color: '#fcd34d', thickness: 10 },
  wood_fibre: { color: '#b45309', thickness: 4 },
  pur: { color: '#fef08a', thickness: 6 },
  cellulose: { color: '#a8a29e', thickness: 10 },
  concrete: { color: '#6b7280', thickness: 20 },
  timber_joists: { color: '#a16207', thickness: 22 },
  boards: { color: '#d97706', thickness: 2.5 },
  plaster: { color: '#e5e7eb', thickness: 1.5 },
  gypsum_board: { color: '#f3f4f6', thickness: 1.25 },
  blinding: { color: '#9ca3af', thickness: 5 },
  damp_proofing: { color: '#1f2937', thickness: 0.5 },
  vapour_barrier: { color: '#2563eb', thickness: 0.1 },
  levelling_fill: { color: '#d4c4a8', thickness: 3 },
  pugging: { color: '#a3794f', thickness: 6 },
  battens: { color: '#ca8a04', thickness: 3 },
};

export const BUILD_UP_TEMPLATES = ['solid', 'solidHeating', 'timber', 'timberPugging', 'groundSlab', 'groundSlabHeating'] as const;
export type BuildUpTemplate = (typeof BUILD_UP_TEMPLATES)[number];

const layer = (material: BuildUpMaterial, thickness: number, part: BuildUpLayer['part']): BuildUpLayer => ({ material, thickness, part });

/** Usual build-ups in Germany, rounded: a start to change, not a statement about a real house. */
export function buildUpTemplate(template: BuildUpTemplate): BuildUpLayer[] {
  switch (template) {
    case 'solid': return [layer('finish', 1.5, 'floor'), layer('cement_screed', 6.5, 'floor'), layer('separating_layer', 0.1, 'floor'), layer('impact_sound', 3, 'floor'), layer('concrete', 20, 'ceiling'), layer('plaster', 1.5, 'ceiling')];
    case 'solidHeating': return [layer('finish', 1.5, 'floor'), layer('heating_screed', 6.5, 'floor'), layer('separating_layer', 0.1, 'floor'), layer('impact_sound', 3, 'floor'), layer('eps', 3, 'floor'), layer('concrete', 20, 'ceiling'), layer('plaster', 1.5, 'ceiling')];
    case 'timber': return [layer('finish', 1.5, 'floor'), layer('dry_screed', 2.5, 'floor'), layer('impact_sound', 2, 'floor'), layer('boards', 2.5, 'floor'), layer('timber_joists', 22, 'ceiling'), layer('gypsum_board', 1.25, 'ceiling')];
    case 'timberPugging': return [layer('finish', 1.5, 'floor'), layer('boards', 2.5, 'floor'), layer('timber_joists', 22, 'ceiling'), layer('pugging', 6, 'ceiling'), layer('battens', 3, 'ceiling'), layer('plaster', 2, 'ceiling')];
    case 'groundSlab': return [layer('finish', 0.5, 'floor'), layer('cement_screed', 5, 'floor'), layer('separating_layer', 0.1, 'floor'), layer('xps', 8, 'floor'), layer('damp_proofing', 0.5, 'floor'), layer('concrete', 25, 'ceiling'), layer('blinding', 5, 'ceiling')];
    case 'groundSlabHeating': return [layer('finish', 1.5, 'floor'), layer('heating_screed', 6.5, 'floor'), layer('separating_layer', 0.1, 'floor'), layer('eps', 3, 'floor'), layer('xps', 8, 'floor'), layer('damp_proofing', 0.5, 'floor'), layer('concrete', 25, 'ceiling'), layer('blinding', 5, 'ceiling')];
  }
}

/** Thickness in cm, rounded to a tenth of a millimetre so sums of 0.1 cm foils stay clean. */
export const sumOf = (layers: readonly BuildUpLayer[]) => Math.round(layers.reduce((sum, l) => sum + l.thickness, 0) * 1000) / 1000;

export const partOf = (layers: readonly BuildUpLayer[] | undefined, part: BuildUpLayer['part']) => (layers ?? []).filter(l => l.part === part);

/** Floor layers first, then the ceiling's, each part keeping its own order. */
export function ordered(layers: readonly BuildUpLayer[]): BuildUpLayer[] {
  return [...partOf(layers, 'floor'), ...partOf(layers, 'ceiling')];
}

const isInsulation = (material: BuildUpMaterial): material is InsulationMaterial => (INSULATION_MATERIALS as readonly string[]).includes(material);

/**
 * What the layers say about the fields that existed before them: the whole thickness is the ceiling thickness,
 * concrete or timber joists in the ceiling say what it is built of, and the thickest insulation in the floor is
 * the floor's insulation. A field the layers say nothing about is `undefined`.
 */
export function derivedFromBuildUp(layers: readonly BuildUpLayer[]): { slabThickness?: number; slabMaterial?: SlabMaterial; floorInsulation?: Insulation } {
  if (!layers.length) return {};
  const ceiling = partOf(layers, 'ceiling');
  const slabMaterial: SlabMaterial | undefined = ceiling.some(l => l.material === 'concrete') ? 'concrete' : ceiling.some(l => l.material === 'timber_joists') ? 'wood' : undefined;
  const insulation = partOf(layers, 'floor').filter(l => isInsulation(l.material)).sort((a, b) => b.thickness - a.thickness)[0];
  const total = sumOf(layers);
  return {
    ...(total > 0 ? { slabThickness: total } : {}),
    ...(slabMaterial ? { slabMaterial } : {}),
    ...(insulation ? { floorInsulation: { material: insulation.material as InsulationMaterial, thickness: insulation.thickness } } : {}),
  };
}

/** A floor's layer bar as a CSS gradient, top first; plain grey without layers. */
export function layerBar(layers: readonly BuildUpLayer[]): string {
  const total = sumOf(layers);
  if (!layers.length || total <= 0) return 'repeating-linear-gradient(135deg, #e5e7eb 0 3px, #f9fafb 3px 6px)';
  let at = 0;
  const stops = layers.map(l => { const from = at / total * 100; at += l.thickness; return `${BUILD_UP_LOOK[l.material].color} ${from.toFixed(1)}% ${(at / total * 100).toFixed(1)}%`; });
  return `linear-gradient(180deg, ${stops.join(', ')})`;
}

/** Whether a floor's build-up holds an underfloor heating. */
export const hasUnderfloorHeating = (floor: Pick<Floor, 'buildUp'>) => (floor.buildUp ?? []).some(l => l.material === 'heating_screed');
