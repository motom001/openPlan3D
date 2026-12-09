import { get, writable } from 'svelte/store';
import type { CustomModelColorSlot } from '$lib/models/types';
import { HEX_COLOR, HOST_ID, SLOT_NAME } from '$lib/utils/customModelDefinitions';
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
    const sha256 = typeof entry.sha256 === 'string' && /^[0-9a-f]{64}$/.test(entry.sha256) ? entry.sha256 : undefined;
    let model: string | undefined;
    try {
      const url = typeof entry.model === 'string' ? new URL(entry.model, base) : undefined;
      // A host that keeps its models in the browser hands them over as blob: URLs of its own origin.
      if (url && origins.includes(url.origin) && (url.protocol === 'blob:' || /\.glb$/i.test(url.pathname))) model = url.href;
    } catch { /* not a URL */ }
    if (!id || ids.has(id) || !name || !width || !depth || !height || !sha256 || !model) continue;
    ids.add(id);
    const sourceUrl = text(entry.sourceUrl, 2048);
    items.push({ id, name, width, depth, height, model, sha256,
      category: text(entry.category, 60), license: text(entry.license, 120), attribution: text(entry.attribution, 300),
      sourceUrl: sourceUrl && /^https?:\/\//.test(sourceUrl) ? sourceUrl : undefined,
      colorSlots: readColorSlots(entry.colors) });
  }
  return { title: text(title, 80), items };
}

/** Fetches the item's model, adds it to the open project once and places it at the middle of the view. */
export async function placeHostCatalogItem(item: HostCatalogItem, fetcher: typeof fetch = fetch): Promise<void> {
  const project = get(currentProject);
  if (!project) return;
  const response = await fetcher(item.model, { credentials: 'same-origin' });
  if (!response.ok) throw new Error(`The model could not be loaded (${response.status}).`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.length || bytes.length > LOCAL_GLB_FILE_LIMIT) throw new Error('Choose a GLB file up to 16 MiB.');
  if ((await sha256Hex(bytes)) !== item.sha256) throw new Error('The model does not match the catalog. Reload the plan and try again.');
  const { prepareCustomModel, attachCustomModel } = await import('./customModelImport');
  const prepared = await prepareCustomModel(new File([bytes], `${item.id.replace(/[^A-Za-z0-9._-]/g, '-')}.glb`));
  try {
    const history = await getSnapshots(project.id);
    const estimate = await navigator.storage?.estimate?.().catch(() => undefined);
    if (get(currentProject) !== project) throw new Error('The plan changed while the model was loading. Try again.');
    const result = attachCustomModel(project, prepared,
      { name: item.name, attribution: item.attribution, license: item.license, sourceUrl: item.sourceUrl, colorSlots: item.colorSlots }, history, estimate);
    if (!result.reused) commitItemDetails(project, result.project, 'Imported custom model');
    // The piece keeps the host's id, so the host knows it again when the plan comes back.
    placeCustomModelAtViewCenter(result.model.id, item.id);
  } finally {
    prepared.dispose();
  }
}
