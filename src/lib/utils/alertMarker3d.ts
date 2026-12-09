import * as THREE from 'three';
import type { Floor, Point, Project } from '$lib/models/types';
import type { LiveAlert } from '$lib/stores/liveAlerts';
import { floorElevations } from './floors';
import { activeKey } from './buildings';

/**
 * A ringing doorbell in 3D (#264): a round amber marker with a bell above the door, calmly
 * pulsing (one slow breath every two seconds, steady for people who ask for reduced motion),
 * drawn over everything so it can be seen from any side. An intercom someone talks on (DomusVox
 * #585) has a steady blue marker with a speech bubble. The host's words stand under the marker
 * (which bell, and what it does), so colour is never the only sign. Only shown, never saved.
 */

/** Height of the marker above the floor of the door, in cm. */
export const MARKER_HEIGHT = 250;
/** One pulse, in ms: slow enough to stay calm. */
export const PULSE_MS = 2000;

export interface AlertSpot {
  id: string;
  /** On the plan, in cm. */
  at: Point;
  /** The floor it stands on. */
  floor: Floor;
  /** What the bell does: ringing (default) or talking. */
  signal: 'ringing' | 'talking';
  /** The host's words under the marker. */
  label?: string;
}

function onWall(floor: Floor, wallId: string, position: number): Point | null {
  const wall = floor.walls.find(w => w.id === wallId);
  if (!wall) return null;
  return { x: wall.start.x + (wall.end.x - wall.start.x) * position, y: wall.start.y + (wall.end.y - wall.start.y) * position };
}

/** Where each alert stands: at its door, window or piece of furniture, else at its `at` on the floor of its level. */
export function alertSpots(project: Project, active: Floor, alerts: Record<string, LiveAlert>): AlertSpot[] {
  const spots: AlertSpot[] = [];
  const own = activeKey(project);
  const building = project.floors.filter(f => f.buildingId === own);
  for (const [id, alert] of Object.entries(alerts)) {
    let spot: AlertSpot | null = null;
    for (const floor of project.floors) {
      const door = floor.doors.find(d => d.id === id) ?? floor.windows.find(w => w.id === id);
      const point = door ? onWall(floor, door.wallId, door.position) : floor.furniture.find(f => f.id === id)?.position;
      if (point) { spot = { id, at: point, floor, signal: 'ringing' }; break; }
    }
    if (!spot && alert.at) {
      const floor = alert.floor === undefined ? active : (building.length ? building : project.floors).find(f => f.level === alert.floor) ?? active;
      spot = { id, at: alert.at, floor, signal: 'ringing' };
    }
    if (spot) spots.push({ ...spot, signal: alert.signal ?? 'ringing', ...(alert.label ? { label: alert.label } : {}) });
  }
  return spots;
}

let texture: THREE.CanvasTexture | null = null;
let talkTexture: THREE.CanvasTexture | null = null;

/** A blue disc with a white speech bubble, drawn once: someone talks on the intercom. */
function talkingTexture(): THREE.CanvasTexture {
  if (talkTexture) return talkTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2563eb';
  ctx.beginPath(); ctx.arc(64, 64, 60, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(64, 64, 56, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.ellipse(64, 58, 30, 22, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(48, 74); ctx.lineTo(42, 92); ctx.lineTo(62, 78); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2563eb';
  for (const x of [52, 64, 76]) { ctx.beginPath(); ctx.arc(x, 58, 4, 0, Math.PI * 2); ctx.fill(); }
  talkTexture = new THREE.CanvasTexture(c);
  talkTexture.colorSpace = THREE.SRGBColorSpace;
  return talkTexture;
}

/** The host's words on a dark rounded plate, as a texture, and its width to height ratio. */
function labelTexture(text: string): { map: THREE.CanvasTexture; aspect: number } {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  const font = '600 40px system-ui, sans-serif';
  ctx.font = font;
  const width = Math.min(1024, Math.ceil(ctx.measureText(text).width) + 48);
  c.width = width; c.height = 64;
  ctx.font = font;
  ctx.fillStyle = 'rgba(17, 24, 39, 0.85)';
  ctx.beginPath(); ctx.roundRect(0, 0, width, 64, 18); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  ctx.fillText(text, width / 2, 34, width - 32);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, aspect: width / 64 };
}

/** An amber disc with a white bell, drawn once. */
function bellTexture(): THREE.CanvasTexture {
  if (texture) return texture;
  const size = 128, c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d97706';
  ctx.beginPath(); ctx.arc(64, 64, 60, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(64, 64, 56, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(40, 84); ctx.quadraticCurveTo(46, 76, 46, 62); ctx.quadraticCurveTo(46, 38, 64, 36);
  ctx.quadraticCurveTo(82, 38, 82, 62); ctx.quadraticCurveTo(82, 76, 88, 84); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(64, 90, 7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(64, 32, 5, 0, Math.PI * 2); ctx.fill();
  texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Fills `group` with one marker per spot. `base` is the elevation drawn at height 0 (the active
 * floor's when one floor is shown, 0 when the floors are stacked).
 */
export function placeAlertMarkers(group: THREE.Group, spots: AlertSpot[], base: number, floors: Floor[] = spots.map(spot => spot.floor)): void {
  // Elevations follow the floors below, so they are read from all floors, not from the spot's alone.
  const elevations = new Map(floorElevations(floors).map(e => [e.floor.id, e.elevation]));
  for (const child of [...group.children]) {
    group.remove(child);
    const material = (child as THREE.Sprite).material as THREE.SpriteMaterial | undefined;
    if (child.userData.label) material?.map?.dispose();
    material?.dispose();
  }
  for (const spot of spots) {
    const talking = spot.signal === 'talking';
    const material = new THREE.SpriteMaterial({ map: talking ? talkingTexture() : bellTexture(), depthTest: false, transparent: true });
    const marker = new THREE.Sprite(material);
    marker.scale.set(90, 90, 1);
    marker.renderOrder = 1000;
    const y = (elevations.get(spot.floor.id) ?? 0) - base + MARKER_HEIGHT;
    marker.position.set(spot.at.x, y, spot.at.y);
    marker.userData.alert = spot.id;
    // A ringing bell breathes; a talk in progress stays steady.
    marker.userData.pulse = !talking;
    group.add(marker);
    if (spot.label) {
      const { map, aspect } = labelTexture(spot.label);
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true }));
      label.scale.set(32 * aspect, 32, 1);
      label.renderOrder = 1001;
      label.position.set(spot.at.x, y - 70, spot.at.y);
      label.userData.alert = spot.id;
      label.userData.label = true;
      group.add(label);
    }
  }
}

/** The marker's strength at a moment: a slow breath between 0.45 and 1, or 1 with reduced motion. */
export function pulseAt(time: number, reducedMotion: boolean): number {
  if (reducedMotion) return 1;
  return 0.725 + 0.275 * Math.cos((2 * Math.PI * time) / PULSE_MS);
}

let lastPulse = -Infinity;
/** Sets the markers' strength for `time`; true when the view should redraw (about 15 times a second). */
export function pulseAlertMarkers(group: THREE.Group | undefined, time: number, reducedMotion: boolean): boolean {
  if (!group?.children.some(c => c.userData.pulse) || reducedMotion || time - lastPulse < 66) return false;
  lastPulse = time;
  const strength = pulseAt(time, false);
  for (const child of group.children) {
    if (!child.userData.pulse) continue;
    const material = (child as THREE.Sprite).material as THREE.SpriteMaterial;
    material.opacity = strength;
    child.scale.setScalar(90 * (0.9 + 0.1 * strength));
  }
  return true;
}
