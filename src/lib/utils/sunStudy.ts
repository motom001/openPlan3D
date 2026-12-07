import { writable } from 'svelte/store';
import type { LiveSun } from '$lib/stores/liveSun';
import type { Project } from '$lib/models/types';

/**
 * Light and shadow on the plot (#205): where the sun stands for a place, a day and a time, how far
 * the sun's shadows must reach, and which outdoor lamps light up at night.
 * Computed on the device; no service is asked.
 */

/** A place on earth in degrees; north and east are positive. */
export interface Place {
  lat: number;
  lon: number;
}

/** The sun study the user switched on in the 3D view. Never saved with the project. */
export interface SunStudy {
  on: boolean;
  /** The day, as `YYYY-MM-DD`. */
  date: string;
  /** Minutes after local midnight, 0..1439. */
  minutes: number;
  /** Where the plot lies; null until the project or the user names a place. */
  place: Place | null;
}

/** Used when no place is known: the middle of Germany, so that day and night still look right. */
export const EXAMPLE_PLACE: Place = { lat: 51, lon: 10 };

const RAD = Math.PI / 180;

/**
 * The sun for a place and a moment, accurate to about a degree (NOAA solar position equations).
 * Azimuth clockwise from north, elevation above the horizon (negative at night).
 */
export function sunAt(place: Place, time: Date): LiveSun {
  const days = time.getTime() / 86_400_000 + 2_440_587.5 - 2_451_545;
  const t = days / 36_525;
  const meanLongitude = (280.46646 + t * (36_000.76983 + t * 0.0003032)) % 360;
  const m = (357.52911 + t * (35_999.05029 - 0.0001537 * t)) * RAD;
  const eccentricity = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const centre = Math.sin(m) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(2 * m) * (0.019993 - 0.000101 * t) + Math.sin(3 * m) * 0.000289;
  const omega = (125.04 - 1934.136 * t) * RAD;
  const apparentLongitude = meanLongitude + centre - 0.00569 - 0.00478 * Math.sin(omega);
  const meanObliquity = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const obliquity = (meanObliquity + 0.00256 * Math.cos(omega)) * RAD;
  const declination = Math.asin(Math.sin(obliquity) * Math.sin(apparentLongitude * RAD));
  const y = Math.tan(obliquity / 2) ** 2, l0 = meanLongitude * RAD;
  const equationOfTime = 4 / RAD * (y * Math.sin(2 * l0) - 2 * eccentricity * Math.sin(m) + 4 * eccentricity * y * Math.sin(m) * Math.cos(2 * l0)
    - 0.5 * y * y * Math.sin(4 * l0) - 1.25 * eccentricity * eccentricity * Math.sin(2 * m));
  const utcMinutes = time.getUTCHours() * 60 + time.getUTCMinutes() + time.getUTCSeconds() / 60;
  const solarMinutes = (((utcMinutes + equationOfTime + 4 * place.lon) % 1440) + 1440) % 1440;
  const hourAngle = (solarMinutes / 4 - 180) * RAD;
  const lat = place.lat * RAD;
  const cosZenith = Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle);
  const zenith = Math.acos(Math.min(1, Math.max(-1, cosZenith)));
  const azimuth = Math.atan2(Math.sin(hourAngle), Math.cos(hourAngle) * Math.sin(lat) - Math.tan(declination) * Math.cos(lat)) / RAD + 180;
  return { azimuth: ((azimuth % 360) + 360) % 360, elevation: 90 - zenith / RAD };
}

/** A place from a host value `{ lat, lon }`, or null. Rounded to two decimals (about a kilometre): enough for the sun. */
export function readPlace(value: unknown): Place | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const { lat, lon } = value as Record<string, unknown>;
  if (typeof lat !== 'number' || typeof lon !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100 };
}

/** Where the plot lies, as a host keeps it in `site.location`. */
export function projectPlace(project: Pick<Project, 'site'> | null | undefined): Place | null {
  return readPlace(project?.site?.location);
}

/** The local moment of a day (`YYYY-MM-DD`) and minutes after midnight, in this device's time zone. */
export function localMoment(date: string, minutes: number): Date {
  const [y, mo, d] = date.split('-').map(Number);
  const moment = new Date(y || 2000, (mo || 1) - 1, d || 1, 0, 0, 0, 0);
  moment.setMinutes(Math.max(0, Math.min(1439, Math.round(minutes))));
  return moment;
}

/** Today as `YYYY-MM-DD` and the minutes since midnight, in this device's time zone. */
export function today(now = new Date()): { date: string; minutes: number } {
  const pad = (n: number) => String(n).padStart(2, '0');
  return { date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`, minutes: now.getHours() * 60 + now.getMinutes() };
}

/** `14:05` for 845 minutes. */
export function clock(minutes: number): string {
  const m = Math.max(0, Math.min(1439, Math.round(minutes)));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export const sunStudy = writable<SunStudy>({ on: false, ...today(), place: null });

/** The sun of a study: its place, or the example place when none is known. */
export function studySun(study: SunStudy): LiveSun {
  return sunAt(study.place ?? EXAMPLE_PLACE, localMoment(study.date, study.minutes));
}

/** A box in the viewer's units: its centre and the largest distance from the centre to a corner. */
export interface ShadowReach {
  center: { x: number; y: number; z: number };
  radius: number;
}

/**
 * How far the sun's shadow map must reach for a scene box, so that buildings, roofs and trees
 * anywhere on the plot throw shadows (the old fixed 30 m square cut them off on a larger plot).
 * Null for an empty box. Never smaller than 15 m, so a single room keeps its sharp shadows.
 */
export function shadowReach(min: { x: number; y: number; z: number }, max: { x: number; y: number; z: number }): ShadowReach | null {
  if (![min.x, min.y, min.z, max.x, max.y, max.z].every(Number.isFinite) || max.x < min.x || max.z < min.z) return null;
  const center = { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2 };
  const radius = Math.hypot(max.x - min.x, max.y - min.y, max.z - min.z) / 2;
  return { center, radius: Math.max(1500, Math.ceil(radius / 100) * 100) };
}

/** Shadow map size for a reach: more pixels for a large plot, so shadows stay about 3 cm sharp, but at most 4096. */
export function shadowMapSize(radius: number): number {
  return radius <= 1500 ? 1024 : radius <= 3000 ? 2048 : 4096;
}

/** Outdoor lamps that light up at night, and where their light sits in the model (cm, model space). */
export function outdoorLampLights(catalogId: string, height: number): { x: number; y: number; z: number }[] {
  switch (catalogId) {
    case 'lamp_post': return [{ x: 0, y: height * 0.88, z: 0 }];
    case 'lamp_post_double': return [{ x: -15, y: height * 0.88, z: 0 }, { x: 15, y: height * 0.88, z: 0 }];
    case 'bollard_light': return [{ x: 0, y: height * 0.9, z: 0 }];
    default: return [];
  }
}

/** Lamps throw shadows only for the first few: every lamp shadow redraws the scene six times. */
export const LAMP_SHADOWS = 3;

/** Whether it is dark enough for outdoor lamps: the sun is below the horizon (civil twilight starts at −6°, lamps go on a bit earlier). */
export function lampsOn(sunElevation: number | null, nightPreset: boolean): boolean {
  return nightPreset || (sunElevation !== null && sunElevation < 2);
}
