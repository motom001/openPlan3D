import { writable } from 'svelte/store';

/**
 * Where the sun stands right now, as a host reports it (embed message `states`, field `sun`).
 * The host computes it from the place and time; the 3D view only puts its light there.
 * Never saved with the project.
 */
export interface LiveSun {
  /** Compass direction to the sun in degrees clockwise from north (90: east). */
  azimuth: number;
  /** Height above the horizon in degrees; below 0 the sun is down. */
  elevation: number;
}

export const liveSun = writable<LiveSun | null>(null);

/** A valid sun from a host message, or null. */
export function readLiveSun(value: unknown): LiveSun | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const { azimuth, elevation } = value as Record<string, unknown>;
  if (typeof azimuth !== 'number' || !Number.isFinite(azimuth)) return null;
  if (typeof elevation !== 'number' || !Number.isFinite(elevation)) return null;
  return { azimuth: ((azimuth % 360) + 360) % 360, elevation: Math.max(-90, Math.min(90, elevation)) };
}

/**
 * The viewer's sun angles for a compass sun on a plan whose north points `north` degrees
 * clockwise from plan-up (unset: up). The viewer puts azimuth 0 towards +z (plan-down) and
 * keeps the sun a little above the horizon so its light still falls.
 */
export function viewerSun(sun: LiveSun, north = 0): { azimuth: number; elevation: number } {
  // Clockwise from plan-up to the sun; plan-up is -z, so the viewer's angle is 180° minus it.
  const fromUp = north + sun.azimuth;
  const azimuth = Math.round((((180 - fromUp) % 360) + 360) % 360);
  return { azimuth, elevation: Math.round(Math.max(3, sun.elevation)) };
}

/** The look of the sky for a sun: night below the horizon, low sun morning or evening, else day. */
export function skyFor(sun: LiveSun): 'morning' | 'noon' | 'evening' | 'night' {
  if (sun.elevation <= 0) return 'night';
  if (sun.elevation < 15) return sun.azimuth < 180 ? 'morning' : 'evening';
  return 'noon';
}
