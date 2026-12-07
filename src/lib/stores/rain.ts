import { get, writable } from 'svelte/store';
import { letItRain, type RainResult, type RainStrength } from '$lib/utils/rainFlow';
import { currentProject } from './project';

/** The rain shown on the plan and in 3D (#244); never saved. It follows edits while it rains. */
export const rain = writable<RainResult | null>(null);

let strength: RainStrength | null = null;
let projectId: string | undefined;

export function startRain(next: RainStrength) {
  strength = next;
  projectId = get(currentProject)?.id;
  update();
}

export function stopRain() {
  strength = null;
  rain.set(null);
}

function update() {
  const project = get(currentProject);
  if (!strength || !project) return;
  rain.set(letItRain(project, strength) ?? null);
}

currentProject.subscribe(project => {
  if (!strength) return;
  // Another plan: the rain stops.
  if (project?.id !== projectId) { stopRain(); return; }
  update();
});
