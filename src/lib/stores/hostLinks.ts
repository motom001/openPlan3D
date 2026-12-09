import { get, writable } from 'svelte/store';
import type { Project } from '$lib/models/types';
import { selectedElementId, selectedElementIds, selectedRoomId, viewMode } from '$lib/stores/project';

/**
 * What an embedding host keeps about elements of the plan (embed message `links`): the fuse box
 * that a drawn box stands for, the access point that a drawn device is. The properties of a
 * selected element offer each as a button; a tap is reported to the host as `open`, which shows
 * its own page for it. Only shown, never saved with the project.
 */
export interface HostLink {
  /** The id of the element in the project (furniture, door, window, wall, room, …). */
  element: string;
  /** The host's id for what it keeps there; handed back with `open`. */
  id: string;
  /** In the host's language, such as "Fuse box: Hallway board". */
  label: string;
}

export const hostLinks = writable<HostLink[]>([]);

/** A link the person tapped; the embed host passes it on as `open`. */
export const hostLinkOpened = writable<{ link: HostLink; seq: number } | null>(null);

let openSeq = 0;
export function openHostLink(link: HostLink) {
  hostLinkOpened.set({ link, seq: ++openSeq });
}

/**
 * An element the host asked to show (embed message `show`): the editor switches to its floor,
 * selects it and centres the plan on it. `seq` counts up, so the same element asked for again
 * moves the view again.
 */
export const hostShow = writable<{ id: string; seq: number } | null>(null);

let showSeq = 0;
export function showElement(id: string) {
  // The element is shown on the plan (beside the 3D view where the split view is on).
  if (get(viewMode) === '3d') viewMode.set('2d');
  hostShow.set({ id, seq: ++showSeq });
}

const MAX_LINKS = 2000;
const ID = /^[A-Za-z0-9:._-]{1,128}$/;

/** Valid links from a host message; anything else dropped. */
export function readHostLinks(value: unknown): HostLink[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, MAX_LINKS).flatMap((item: unknown): HostLink[] => {
    if (!item || typeof item !== 'object') return [];
    const l = item as Record<string, unknown>;
    if (typeof l.element !== 'string' || !ID.test(l.element)) return [];
    if (typeof l.id !== 'string' || !ID.test(l.id)) return [];
    if (typeof l.label !== 'string' || !l.label.trim()) return [];
    return [{ element: l.element, id: l.id, label: l.label.trim().slice(0, 120) }];
  });
}

/** The id an element to show may have: the same characters as a link's element. */
export function readShowId(value: unknown): string | null {
  return typeof value === 'string' && ID.test(value) ? value : null;
}

export type PlanElementKind = 'room' | 'wall' | 'door' | 'window' | 'furniture' | 'stair' | 'column' | 'entourage' | 'serviceLine';

/** Where an element of the project is: its floor and what it is; null when no floor holds it. */
export function findPlanElement(project: Project, id: string): { floorId: string; kind: PlanElementKind } | null {
  for (const floor of project.floors) {
    const lists: [PlanElementKind, { id: string }[] | undefined][] = [
      ['furniture', floor.furniture],
      ['door', floor.doors],
      ['window', floor.windows],
      ['room', floor.rooms],
      ['wall', floor.walls],
      ['stair', floor.stairs],
      ['column', floor.columns],
      ['entourage', floor.entourage],
      ['serviceLine', floor.serviceLines],
    ];
    for (const [kind, list] of lists) {
      if (list?.some(element => element.id === id)) return { floorId: floor.id, kind };
    }
  }
  return null;
}

/** Selects one element of the active floor as a click would: a room by itself, anything else alone. */
export function selectPlanElement(kind: PlanElementKind, id: string) {
  selectedRoomId.set(kind === 'room' ? id : null);
  selectedElementIds.set(kind === 'room' ? new Set() : new Set([id]));
  selectedElementId.set(kind === 'room' ? null : id);
}
