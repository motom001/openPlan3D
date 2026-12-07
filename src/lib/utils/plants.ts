import type { FurnitureItem } from '$lib/models/types';
import { getCatalogItem } from './furnitureCatalog';

/**
 * What a placed plant is (#241): species, year planted, how much water and sun it wants. The shape
 * stays the catalog's tree, bush or bed; no variant per species. Hosts that keep IFC map a plant to
 * an IfcGeographicElement with PredefinedType VEGETATION.
 */
export const PLANT_WATER = ['low', 'medium', 'high'] as const;
export type PlantWater = (typeof PLANT_WATER)[number];
export const PLANT_SUN = ['full', 'partial', 'shade'] as const;
export type PlantSun = (typeof PLANT_SUN)[number];

export interface Plant {
  /** Free text, e.g. "Apple tree 'Boskoop'". */
  species?: string;
  /** Year it was planted. */
  planted?: number;
  water?: PlantWater;
  sun?: PlantSun;
}

export const MAX_SPECIES_LENGTH = 120;
export const FIRST_PLANTED_YEAR = 1800;

/** Catalog items that are not in "Landscaping" but are plants or hold them. */
const OTHER_PLANTS = new Set(['potted_plant', 'floor_plant', 'hanging_plant', 'raised_garden_bed', 'planter_box', 'lawn_rect', 'lawn_square', 'lawn_large']);

/** Whether a placed item is something that grows: trees, bushes, hedges, flowers, beds, lawns, pot plants. */
export function isPlant(item: Pick<FurnitureItem, 'catalogId'>): boolean {
  return OTHER_PLANTS.has(item.catalogId) || getCatalogItem(item.catalogId)?.category === 'Landscaping';
}

/** `plant` with `change` applied; empty fields are dropped, and nothing left means no plant data. */
export function changedPlant(plant: Plant | undefined, change: Partial<Record<keyof Plant, unknown>>): Plant | undefined {
  const next: Record<string, unknown> = { ...plant, ...change };
  const species = typeof next.species === 'string' ? next.species.trim().slice(0, MAX_SPECIES_LENGTH) : '';
  const planted = typeof next.planted === 'number' && Number.isInteger(next.planted) ? next.planted : undefined;
  const result: Plant = {
    ...(species ? { species } : {}),
    ...(planted !== undefined && planted >= FIRST_PLANTED_YEAR && planted <= new Date().getFullYear() + 1 ? { planted } : {}),
    ...(PLANT_WATER.includes(next.water as PlantWater) ? { water: next.water as PlantWater } : {}),
    ...(PLANT_SUN.includes(next.sun as PlantSun) ? { sun: next.sun as PlantSun } : {}),
  };
  return Object.keys(result).length ? result : undefined;
}

/** Checks `plant` of a furniture item read from a file or a host. */
export function readPlant(plant: unknown, path: string, fail: (path: string, reason: string) => never): void {
  if (plant === undefined) return;
  if (!plant || typeof plant !== 'object' || Array.isArray(plant)) fail(path, 'must be an object');
  const p = plant as Record<string, unknown>;
  if (p.species !== undefined && (typeof p.species !== 'string' || p.species.length > MAX_SPECIES_LENGTH)) fail(`${path}.species`, `must be text of at most ${MAX_SPECIES_LENGTH} characters`);
  if (p.planted !== undefined && (typeof p.planted !== 'number' || !Number.isInteger(p.planted) || p.planted < FIRST_PLANTED_YEAR || p.planted > 9999)) fail(`${path}.planted`, `must be a year from ${FIRST_PLANTED_YEAR}`);
  if (p.water !== undefined && !PLANT_WATER.includes(p.water as PlantWater)) fail(`${path}.water`, `must be one of ${PLANT_WATER.join(', ')}`);
  if (p.sun !== undefined && !PLANT_SUN.includes(p.sun as PlantSun)) fail(`${path}.sun`, `must be one of ${PLANT_SUN.join(', ')}`);
}
