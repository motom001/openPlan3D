import { get, writable } from 'svelte/store';
import type { CustomModelColorSlot, CustomModelDoors, CustomModelOptionalPart, Project } from '$lib/models/types';
import { HEX_COLOR, HOST_ID, PART_NODE, SLOT_NAME, VARIANT_KEY, validDoors } from '$lib/utils/customModelDefinitions';
import { sha256Hex } from '$lib/utils/contentHash';
import { LOCAL_GLB_FILE_LIMIT } from '$lib/utils/localGLB';
import { getSnapshots } from '$lib/stores/versionHistory';
import { currentProject, commitItemDetails } from '$lib/stores/project';
import { placeCustomModelAtViewCenter } from '$lib/utils/customModelPlacement';

/**
 * Objects a host app offers in embed mode (docs/embedding.md), e.g. furniture from the host's own
 * packages. They are listed beside the built-in catalog; placing one fetches its GLB from the host,
 * checks its digest and keeps it in the project as a custom model with its licence and source, so
 * the project stays complete wherever it goes next.
 */
export interface HostCatalogItem {
  id: string;
  name: string;
  /** The host's own grouping, shown as a small label. */
  category?: string;
  /** Centimetres. */
  width: number;
  depth: number;
  height: number;
  /** Absolute URL of the GLB on an allowed origin, or a `blob:` URL the host made for it. */
  model: string;
  sha256: string;
  license?: string;
  attribution?: string;
  sourceUrl?: string;
  /** Parts whose colour people choose; `slot` names a material in the GLB. */
  colorSlots?: CustomModelColorSlot[];
  /** Parts people switch on or off; `node` names a node in the GLB. */
  optionalParts?: CustomModelOptionalPart[];
  /** Looks of the object, one GLB each (closed, mirror or glass fronts); the first is `model`. */
  variants?: HostCatalogVariant[];
  /** Doors across its front, drawn with their swing on the plan: `{ swing: ['left', 'right'] }` or `{ slide: 2 }`. */
  doors?: CustomModelDoors;
}

export interface HostCatalogVariant {
  key: string;
  name: string;
  /** Absolute URL of the GLB on an allowed origin. */
  model: string;
  sha256: string;
}

export interface HostCatalog {
  title?: string;
  items: HostCatalogItem[];
}

export const HOST_CATALOG_LIMIT = 1000;
export const hostCatalog = writable<HostCatalog>({ items: [] });

const text = (value: unknown, max: number) =>
  typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : undefined;
const size = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 5000 ? value : undefined);

/** Colour slots of an entry: `[{ slot, name, options: [{ name, color }] }]`; broken ones are left out. */
function readColorSlots(value: unknown): CustomModelColorSlot[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const slots: CustomModelColorSlot[] = [];
  for (const raw of value.slice(0, 4)) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as Record<string, unknown>;
    const name = text(entry.name, 80);
    if (typeof entry.slot !== 'string' || !SLOT_NAME.test(entry.slot) || !name || slots.some(s => s.slot === entry.slot)) continue;
    const options = (Array.isArray(entry.options) ? entry.options.slice(0, 24) : []).flatMap(option => {
      const o = (option ?? {}) as Record<string, unknown>;
      const label = text(o.name, 80);
      return label && typeof o.color === 'string' && HEX_COLOR.test(o.color) ? [{ name: label, color: o.color }] : [];
    });
    if (options.length) slots.push({ slot: entry.slot, name, options });
  }
  return slots.length ? slots : undefined;
}

/** Optional parts of an entry: `[{ node, name, on }]`; broken ones are left out. */
function readOptionalParts(value: unknown): CustomModelOptionalPart[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const parts: CustomModelOptionalPart[] = [];
  for (const raw of value.slice(0, 8)) {
    const entry = (raw ?? {}) as Record<string, unknown>;
    const name = text(entry.name, 80);
    if (typeof entry.node !== 'string' || !PART_NODE.test(entry.node) || !name || typeof entry.on !== 'boolean' || parts.some(p => p.node === entry.node)) continue;
    parts.push({ node: entry.node, name, on: entry.on });
  }
  return parts.length ? parts : undefined;
}

/** A GLB URL relative to the editor's page, absolute on one of `origins` or a `blob:` URL made on one, else undefined. */
function modelUrl(value: unknown, base: string, origins: string[]): string | undefined {
  try {
    const url = typeof value === 'string' ? new URL(value, base) : undefined;
    // A host that keeps its models in the browser hands them over as blob: URLs of its own origin.
    if (url && origins.includes(url.origin) && (url.protocol === 'blob:' || /\.glb$/i.test(url.pathname))) return url.href;
  } catch { /* not a URL */ }
  return undefined;
}
const digest = (value: unknown) => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value) ? value : undefined;

/** Looks of an entry: `[{ key, name, model, sha256 }]`, the first being the entry's own model; fewer than two → none. */
function readVariants(value: unknown, base: string, origins: string[], model: string, sha256: string): HostCatalogVariant[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const variants: HostCatalogVariant[] = [];
  for (const raw of value.slice(0, 12)) {
    const entry = (raw ?? {}) as Record<string, unknown>;
    const name = text(entry.name, 80);
    const url = modelUrl(entry.model, base, origins);
    const hash = digest(entry.sha256);
    if (typeof entry.key !== 'string' || !VARIANT_KEY.test(entry.key) || !name || !url || !hash || variants.some(v => v.key === entry.key)) continue;
    variants.push({ key: entry.key, name, model: url, sha256: hash });
  }
  // The first look is what the entry places; a list that starts elsewhere is not trusted.
  return variants.length > 1 && variants[0].model === model && variants[0].sha256 === sha256 ? variants : undefined;
}

/**
 * The usable entries of a host's `catalog` field. Model URLs may be relative to the editor's page,
 * absolute on one of `origins`, or `blob:` URLs made on one of them; anything else, and any
 * incomplete entry, is left out.
 */
export function readHostCatalog(data: unknown, base: string, origins: string[], title?: unknown): HostCatalog {
  if (!Array.isArray(data)) return { items: [] };
  const items: HostCatalogItem[] = [];
  const ids = new Set<string>();
  for (const raw of data.slice(0, HOST_CATALOG_LIMIT)) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as Record<string, unknown>;
    const id = typeof entry.id === 'string' && HOST_ID.test(entry.id) ? entry.id : undefined;
    const name = text(entry.name, 120);
    const [width, depth, height] = [size(entry.width), size(entry.depth), size(entry.height)];
    const sha256 = digest(entry.sha256);
    const model = modelUrl(entry.model, base, origins);
    if (!id || ids.has(id) || !name || !width || !depth || !height || !sha256 || !model) continue;
    ids.add(id);
    const sourceUrl = text(entry.sourceUrl, 2048);
    items.push({ id, name, width, depth, height, model, sha256,
      category: text(entry.category, 60), license: text(entry.license, 120), attribution: text(entry.attribution, 300),
      sourceUrl: sourceUrl && /^https?:\/\//.test(sourceUrl) ? sourceUrl : undefined,
      colorSlots: readColorSlots(entry.colors), optionalParts: readOptionalParts(entry.parts),
      variants: readVariants(entry.variants, base, origins, model, sha256),
      doors: validDoors(entry.doors) ? structuredClone(entry.doors) : undefined });
  }
  return { title: text(title, 80), items };
}

/** The bytes of one look of a host's object, checked against its digest. */
export async function fetchHostModel(look: { model: string; sha256: string }, fetcher: typeof fetch = fetch): Promise<Uint8Array<ArrayBuffer>> {
  const response = await fetcher(look.model, { credentials: 'same-origin' });
  if (!response.ok) throw new Error(`The model could not be loaded (${response.status}).`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.length || bytes.length > LOCAL_GLB_FILE_LIMIT) throw new Error('Choose a GLB file up to 16 MiB.');
  if ((await sha256Hex(bytes)) !== look.sha256) throw new Error('The model does not match the catalog. Reload the plan and try again.');
  return bytes;
}

/** Fetches one look of the item, checks it against the catalog and adds it to `project` once (not saved). */
async function admitHostModel(project: Project, item: HostCatalogItem, look: { key?: string; model: string; sha256: string; name?: string }, fetcher: typeof fetch) {
  const bytes = await fetchHostModel(look, fetcher);
  const { prepareCustomModel, attachCustomModel } = await import('./customModelImport');
  const file = `${[item.id, look.key].filter(Boolean).join('-').replace(/[^A-Za-z0-9._-]/g, '-')}.glb`;
  const prepared = await prepareCustomModel(new File([bytes], file));
  try {
    const history = await getSnapshots(project.id);
    const estimate = await navigator.storage?.estimate?.().catch(() => undefined);
    if (get(currentProject) !== project) throw new Error('The plan changed while the model was loading. Try again.');
    return attachCustomModel(project, prepared, {
      name: item.name, attribution: item.attribution, license: item.license, sourceUrl: item.sourceUrl,
      colorSlots: item.colorSlots, optionalParts: item.optionalParts, doors: item.doors,
      variant: item.variants && look.key && look.name ? { group: item.id, key: look.key, name: look.name } : undefined,
    }, history, estimate);
  } finally {
    prepared.dispose();
  }
}

/**
 * Fetches the item's model, adds it to the open project once and places it at `position`
 * (a plan point, e.g. where it was dropped), else at the middle of the view.
 */
export async function placeHostCatalogItem(item: HostCatalogItem, fetcher: typeof fetch = fetch, position?: { x: number; y: number }): Promise<void> {
  const project = get(currentProject);
  if (!project) return;
  const result = await admitHostModel(project, item, item.variants?.[0] ?? { model: item.model, sha256: item.sha256 }, fetcher);
  if (!result.reused) commitItemDetails(project, result.project, 'Imported custom model');
  // The piece keeps the host's id, so the host knows it again when the plan comes back.
  placeCustomModelAtViewCenter(result.model.id, item.id, position);
}

/**
 * Shows a placed piece in another look of its host catalog item (#203): the look's model is fetched once and
 * kept in the project; the piece keeps its place, size, colours and parts. One undo step.
 */
export async function switchHostVariant(furnitureId: string, item: HostCatalogItem, key: string, fetcher: typeof fetch = fetch): Promise<void> {
  const project = get(currentProject);
  const look = item.variants?.find(variant => variant.key === key);
  if (!project || !look) return;
  const own = project.customModels?.find(model => model.sha256 === look.sha256);
  const result = own ? { project: structuredClone(project), model: own } : await admitHostModel(project, item, look, fetcher);
  const piece = result.project.floors.flatMap(floor => floor.furniture).find(f => f.id === furnitureId);
  if (!piece) throw new Error('The piece is no longer in the plan.');
  piece.customModelId = result.model.id;
  commitItemDetails(project, result.project, 'Changed look');
}
