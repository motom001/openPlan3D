import { writable } from 'svelte/store';
import type { ServiceLineKind } from '$lib/models/types';
import { SERVICE_LINE_KINDS } from '$lib/utils/serviceLines';

/**
 * Connections a host knows (embed message `load`, field `connections`): "A is connected to B",
 * whatever way the line takes, e.g. "F1.3 → bathroom light". A drawn service line can say which
 * one it carries (`ServiceLine.connection`). Only offered, never saved with the project (#236).
 */
export interface HostConnection {
  id: string;
  label: string;
  kind: ServiceLineKind;
}

export const HOST_CONNECTION_LIMIT = 2000;

/** The host's connections; empty outside an embedding host. */
export const hostConnections = writable<HostConnection[]>([]);

/** Valid connections from a host message: at most 2000, broken entries and repeated ids dropped. */
export function readHostConnections(value: unknown): HostConnection[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: HostConnection[] = [];
  for (const raw of value.slice(0, HOST_CONNECTION_LIMIT)) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as Record<string, unknown>;
    const id = typeof entry.id === 'string' && entry.id.length > 0 && entry.id.length <= 200 ? entry.id : undefined;
    const label = typeof entry.label === 'string' ? entry.label.trim().slice(0, 160) : '';
    const kind = (SERVICE_LINE_KINDS as readonly string[]).includes(entry.kind as string) ? (entry.kind as ServiceLineKind) : undefined;
    if (!id || !label || !kind || seen.has(id)) continue;
    seen.add(id);
    result.push({ id, label, kind });
  }
  return result;
}

/** The connections a line of this kind can carry, the one it names first. */
export function connectionsFor(all: readonly HostConnection[], kind: ServiceLineKind): HostConnection[] {
  return all.filter(c => c.kind === kind);
}
