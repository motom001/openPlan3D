import { get, writable } from 'svelte/store';
import { locale, translate } from '$lib/i18n';
import { customModelError } from '$lib/i18n/customModelMessages';
import { currentProject, placingFurnitureId } from '$lib/stores/project';
import { noteRecentFurniture } from '$lib/stores/objectShelf';
import { placeCustomModelAtViewCenter } from '$lib/utils/customModelPlacement';
import { hostObjectKey, modelObjectKey, type OwnObject } from '$lib/utils/ownObjects';
import { fetchHostModel, hostCatalog, placeHostCatalogItem, type HostCatalogItem } from './hostCatalog';

/** What the last placement of an own object said, shown under the objects tab's cards. */
export const ownObjectNotice = writable<{ text: string; error: boolean } | null>(null);
/** The key of the object being fetched and placed; one at a time. */
export const placingOwnObject = writable<string | null>(null);

/**
 * Places a host's object or one of the project's models, at `position` on the plan (where it was dropped)
 * or the middle of the view, and notes it among the recent objects. One undo step for the piece.
 */
export async function placeOwnObject(object: OwnObject, position?: { x: number; y: number }): Promise<void> {
  if (get(placingOwnObject)) return;
  const say = (key: Parameters<typeof translate>[1]) => translate(get(locale), key);
  placingOwnObject.set(object.key);
  placingFurnitureId.set(null);
  ownObjectNotice.set(object.source === 'host' ? { text: say('hostCatalog.loading'), error: false } : null);
  try {
    if (object.source === 'host') await placeHostCatalogItem(object.item, fetch, position);
    else if (!placeCustomModelAtViewCenter(object.model.id, undefined, position)) return;
    noteRecentFurniture(object.key);
    ownObjectNotice.set({ text: say(position ? 'objectControls.placedHere' : 'customModel.placed'), error: false });
  } catch (e) {
    ownObjectNotice.set({ text: customModelError(e instanceof Error ? e.message : say('customModel.failed'), get(locale)), error: true });
  } finally {
    placingOwnObject.set(null);
  }
}

/** Drag types of own objects on the plan; the id is the host's object id or the model id. */
export const HOST_OBJECT_DRAG = 'host-object';
export const MODEL_OBJECT_DRAG = 'custom-model';

/** Places an own object dropped on the plan; false when the drag was something else. */
export function dropOwnObject(type: string, id: string, position: { x: number; y: number }): boolean {
  if (type === HOST_OBJECT_DRAG) {
    const item = get(hostCatalog).items.find(entry => entry.id === id);
    if (item) void placeOwnObject({ key: hostObjectKey(id), source: 'host', name: item.name, width: item.width, depth: item.depth, height: item.height, item }, position);
    return true;
  }
  if (type === MODEL_OBJECT_DRAG) {
    const model = get(currentProject)?.customModels?.find(entry => entry.id === id);
    if (model) void placeOwnObject({ key: modelObjectKey(id), source: 'model', name: model.name, width: model.width, depth: model.depth, height: model.height, model }, position);
    return true;
  }
  return false;
}

/** A preview image of an own object, made from its model once and kept by its file's digest. */
export async function ownObjectPreview(object: OwnObject): Promise<string | null> {
  const { renderThumbnail } = await import('$lib/utils/furnitureThumbnails');
  const sha256 = object.source === 'host' ? object.item.sha256 : object.model.sha256;
  return renderThumbnail(`sha256:${sha256}`, async () => {
    const { loadLocalGLBModel, loadCustomModel } = await import('./customModelLoader');
    const loaded = object.source === 'host' ? await loadLocalGLBModel(await hostBytes(object.item))
      : get(currentProject) ? await loadCustomModel(get(currentProject)!, object.model.id) : null;
    return loaded ? { model: loaded.scene, release: loaded.dispose } : null;
  });
}

const hostBytes = (item: HostCatalogItem) => fetchHostModel({ model: item.model, sha256: item.sha256 });
