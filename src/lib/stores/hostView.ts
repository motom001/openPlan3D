import { writable } from 'svelte/store';

/**
 * What the host asks the 3D view to show (`kind: 'view'`): one floor of the house by its
 * level, or all floors stacked. The view frames the house anew when this changes.
 */
export type HostView = { floor: number | 'all' };

export const hostView = writable<HostView | null>(null);
