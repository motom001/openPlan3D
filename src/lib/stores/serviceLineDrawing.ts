/**
 * What the line tool draws next (#340): the medium of a water line and where the line runs. The kind
 * stays in `serviceLineKind` (project.ts), which topics also set. Kept here so the sidebar, the
 * bar over the plan and the canvas share one choice.
 */
import { get, writable } from 'svelte/store';
import type { ServiceLineMedium, ServiceLineRun } from '$lib/models/types';
import type { ServiceLineChoice } from '$lib/utils/serviceLines';
import { serviceLineKind } from './project';

export const serviceLineMedium = writable<ServiceLineMedium | undefined>(undefined);
export const serviceLineRun = writable<ServiceLineRun>('wall');

export function chooseServiceLine(choice: ServiceLineChoice) {
  serviceLineKind.set(choice.kind);
  serviceLineMedium.set(choice.medium);
}

/** The kind and, for water, the medium a new line gets. */
export function nextServiceLine(): { kind: ServiceLineChoice['kind']; medium?: ServiceLineMedium } {
  const kind = get(serviceLineKind), medium = get(serviceLineMedium);
  return kind === 'water' && medium ? { kind, medium } : { kind };
}
