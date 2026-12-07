/**
 * Topics from the host (DomusVox #502): electrical, water, network …
 *
 * The host hands over the topics its person switched on, each with the
 * service line kinds, catalog headings and bar controls it brings. Choosing
 * one in the "Topic" menu says "I am working on the electrics now": its line
 * layers are on and all others off, other furniture is drawn faint, the
 * catalog opens at its heading and the line tool starts with its kind.
 * "Everything" brings the layers back as they were. Without topics from the
 * host there is no menu and nothing changes.
 */
import { derived, get, writable } from 'svelte/store';
import type { ServiceLineKind } from '$lib/models/types';
import { headingsOfFurniture } from '$lib/utils/objectTaxonomy';
import { isServiceLineKind, type ServiceLineLayers } from '$lib/utils/serviceLines';
import { serviceLineKind, serviceLineLayers } from './project';

export type HostTopic = {
  id: string;
  name: string;
  lineKinds: ServiceLineKind[];
  catalogCategories: string[];
  barControls: string[];
};

const ID = /^[a-z0-9-]{1,40}$/;
const STORED = 'openplan3d.topic';

/** Reads the host's topics entry by entry; anything unreadable is left out. */
export function readHostTopics(value: unknown): HostTopic[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && ID.test(s)) : []);
  const out: HostTopic[] = [];
  for (const entry of value.slice(0, 20)) {
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Record<string, unknown>;
    if (typeof e.id !== 'string' || !ID.test(e.id) || seen.has(e.id)) continue;
    if (typeof e.name !== 'string' || !e.name.trim()) continue;
    seen.add(e.id);
    out.push({
      id: e.id,
      name: e.name.trim().slice(0, 40),
      lineKinds: (Array.isArray(e.lineKinds) ? e.lineKinds : []).filter(isServiceLineKind),
      catalogCategories: strings(e.catalogCategories),
      barControls: strings(e.barControls),
    });
  }
  return out;
}

/** The topics the host sent; empty when it sent none (no menu then). */
export const hostTopics = writable<HostTopic[]>([]);

function stored(): string | null {
  try {
    return localStorage.getItem(STORED);
  } catch {
    return null;
  }
}

/** The chosen topic's id on this device, or null for "Everything". */
export const chosenTopicId = writable<string | null>(typeof window === 'undefined' ? null : stored());

/** The chosen topic, if the host still offers it. */
export const activeTopic = derived([hostTopics, chosenTopicId], ([topics, id]) => topics.find(t => t.id === id) ?? null);

/** What the last choice changed, in words for the status line. */
export const topicNote = writable<{ name: string; on: ServiceLineKind[]; off: number } | null>(null);

/** The line layers before a topic was chosen, to bring back with "Everything". */
let layersBefore: ServiceLineLayers | null = null;

/** Switches the layers and the line tool to a topic. */
function applyTopic(topic: HostTopic) {
  const layers = get(serviceLineLayers);
  if (!layersBefore) layersBefore = { ...layers };
  const next = Object.fromEntries(Object.keys(layers).map(kind => [kind, topic.lineKinds.includes(kind as ServiceLineKind)])) as ServiceLineLayers;
  serviceLineLayers.set(next);
  if (topic.lineKinds[0]) serviceLineKind.set(topic.lineKinds[0]);
  const off = Object.keys(layers).filter(kind => !topic.lineKinds.includes(kind as ServiceLineKind) && layers[kind as ServiceLineKind]).length;
  topicNote.set({ name: topic.name, on: topic.lineKinds, off });
}

/** Chooses a topic, or "Everything" with null. */
export function chooseTopic(id: string | null) {
  const topic = id ? get(hostTopics).find(t => t.id === id) ?? null : null;
  chosenTopicId.set(topic ? topic.id : null);
  try {
    if (topic) localStorage.setItem(STORED, topic.id);
    else localStorage.removeItem(STORED);
  } catch {
    // Not kept; the choice holds for this visit.
  }
  if (topic) {
    applyTopic(topic);
    return;
  }
  if (layersBefore) serviceLineLayers.set(layersBefore);
  layersBefore = null;
  topicNote.set(null);
}

/**
 * Takes the host's topics on load. A topic chosen on an earlier visit holds
 * again if the host still offers it; otherwise "Everything".
 */
export function setHostTopics(value: unknown) {
  const topics = readHostTopics(value);
  hostTopics.set(topics);
  const id = get(chosenTopicId);
  layersBefore = null;
  if (id && topics.some(t => t.id === id)) chooseTopic(id);
  else chooseTopic(null);
}

/** Whether a furniture item is drawn faint: a topic is chosen and the item is none of its headings. */
export function faintForTopic(catalogId: string, topic: HostTopic | null): boolean {
  if (!topic || topic.catalogCategories.length === 0) return false;
  return !headingsOfFurniture(catalogId).some(heading => topic.catalogCategories.includes(heading.id));
}

/** The catalog heading a topic opens at: its first category that is a heading of the catalog. */
export function topicHeading(topic: HostTopic | null, headings: readonly { id: string }[]): string | null {
  if (!topic) return null;
  return topic.catalogCategories.find(id => headings.some(h => h.id === id)) ?? null;
}
