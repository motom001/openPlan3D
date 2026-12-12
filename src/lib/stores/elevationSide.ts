/**
 * The face of the wall the wall view looks at (#341). Set with the wall when the face is known (a
 * click on the plan in front of it); for any other wall the view starts at its preferred face.
 */
import { writable } from 'svelte/store';
import type { WallSide } from '$lib/utils/wallFaces';

export const elevationFace = writable<{ wallId: string; side: WallSide } | null>(null);
