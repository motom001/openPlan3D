import type { CustomModelDef } from '$lib/models/types';
import type { HostCatalogItem } from '$lib/services/hostCatalog';

/**
 * A placeable 3D object that is not in the built-in catalog: one the host app offers in embed mode,
 * or one of the project's own 3D models. The objects tab shows them as catalog cards, with where
 * they come from as a small label.
 */
export type OwnObject =
  | { key: string; source: 'host'; name: string; width: number; depth: number; height: number; item: HostCatalogItem }
  | { key: string; source: 'model'; name: string; width: number; depth: number; height: number; model: CustomModelDef };

/** Keys in the favorite and recent lists; catalog items keep their plain ids. */
export const hostObjectKey = (id: string) => `host:${id}`;
export const modelObjectKey = (id: string) => `model:${id}`;

const plain = (name: string) => name.trim().toLocaleLowerCase();
const sameSize = (a: { width: number; depth: number; height: number }, b: typeof a) =>
  Math.round(a.width) === Math.round(b.width) && Math.round(a.depth) === Math.round(b.depth) && Math.round(a.height) === Math.round(b.height);

/**
 * The host's objects, then the project's own models that are not one of them. A model is the host's object
 * when it holds the same file (it was placed from there, in any of its looks), belongs to its looks, or has
 * the same name and size (the same object imported by hand). Several looks of one object show once.
 */
export function ownObjects(host: readonly HostCatalogItem[], models: readonly CustomModelDef[]): OwnObject[] {
  const files = new Set(host.flatMap(item => [item.sha256, ...(item.variants ?? []).map(look => look.sha256)]));
  const groups = new Set(host.map(item => item.id));
  const objects: OwnObject[] = host.map(item => ({ key: hostObjectKey(item.id), source: 'host', name: item.name,
    width: item.width, depth: item.depth, height: item.height, item }));
  const seenFiles = new Set<string>(), seenGroups = new Set<string>();
  for (const model of models) {
    if (files.has(model.sha256) || seenFiles.has(model.sha256)) continue;
    if (model.variant && (groups.has(model.variant.group) || seenGroups.has(model.variant.group))) continue;
    if (host.some(item => plain(item.name) === plain(model.name) && sameSize(item, model))) continue;
    seenFiles.add(model.sha256);
    if (model.variant) seenGroups.add(model.variant.group);
    objects.push({ key: modelObjectKey(model.id), source: 'model', name: model.name,
      width: model.width, depth: model.depth, height: model.height, model });
  }
  return objects;
}
