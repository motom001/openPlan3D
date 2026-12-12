import type { ServiceLineKind } from '$lib/models/types';
import type { ServiceLineLayers } from './serviceLines';

/**
 * The layers of the "Layers" menu in the top bar (#347): one tick per kind of thing the plan shows,
 * in 2D and 3D. The Elements list (#193) keeps the single walls, doors and chairs.
 */
export type PlanLayerKey = 'walls' | 'doors' | 'windows' | 'stairs' | 'columns' | 'roomLabels' | 'furniture' | 'entourage'
  | 'annotations' | 'measurements' | 'guides' | 'textAnnotations' | 'floorBelow';
export type PlanLayers = Record<PlanLayerKey, boolean>;

/** A tick: a plan layer, the automatic dimensions (a project setting) or one kind of line. */
export type LayerChoice =
  | { kind: 'layer'; key: PlanLayerKey; shown: boolean; disabled?: boolean }
  | { kind: 'automaticDimensions'; shown: boolean }
  | { kind: 'line'; key: ServiceLineKind; shown: boolean };

/** In reading order: what is built, what is furnished, what helps drawing, then the lines. */
const ORDER: PlanLayerKey[] = ['walls', 'doors', 'windows', 'stairs', 'columns', 'roomLabels', 'furniture', 'entourage', 'annotations', 'measurements', 'guides', 'textAnnotations', 'floorBelow'];

export function layerChoices(state: {
  layers: PlanLayers;
  lines: ServiceLineLayers;
  automaticDimensions: boolean;
  /** Kinds of line the floor holds; the others have nothing to show. */
  lineKinds: readonly ServiceLineKind[];
  hasFloorBelow: boolean;
}): LayerChoice[] {
  const choices: LayerChoice[] = [];
  for (const key of ORDER) {
    choices.push(key === 'floorBelow'
      ? { kind: 'layer', key, shown: state.layers[key], disabled: !state.hasFloorBelow }
      : { kind: 'layer', key, shown: state.layers[key] });
    if (key === 'annotations') choices.push({ kind: 'automaticDimensions', shown: state.automaticDimensions });
  }
  for (const key of state.lineKinds) choices.push({ kind: 'line', key, shown: state.lines[key] });
  return choices;
}

/** "9 of 11": the ticks that can be set, and how many of them are on. */
export function layerCount(choices: readonly LayerChoice[]): { on: number; all: number } {
  const live = choices.filter(choice => !(choice.kind === 'layer' && choice.disabled));
  return { on: live.filter(choice => choice.shown).length, all: live.length };
}

/** Every layer on or off at once ("All", "None"); the lines of kinds the floor lacks keep their state. */
export function allLayers(state: { layers: PlanLayers; lines: ServiceLineLayers; lineKinds: readonly ServiceLineKind[] }, on: boolean): { layers: PlanLayers; lines: ServiceLineLayers; automaticDimensions: boolean } {
  const layers = Object.fromEntries(Object.keys(state.layers).map(key => [key, on])) as PlanLayers;
  const lines = { ...state.lines };
  for (const kind of state.lineKinds) lines[kind] = on;
  return { layers, lines, automaticDimensions: on };
}
