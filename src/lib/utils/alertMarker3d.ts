import * as THREE from 'three';
import type { Floor, Point, Project } from '$lib/models/types';
import type { LiveAlert } from '$lib/stores/liveAlerts';
import { floorElevations } from './floors';
import { activeKey } from './buildings';

/**
 * A ringing doorbell in 3D (#264): a round amber marker with a bell above the door, calmly
 * pulsing (one slow breath every two seconds, steady for people who ask for reduced motion),
 * drawn over everything so it can be seen from any side. Only shown, never saved.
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
      if (point) { spot = { id, at: point, floor }; break; }
    }
    if (!spot && alert.at) {
      const floor = alert.floor === undefined ? active : (building.length ? building : project.floors).find(f => f.level === alert.floor) ?? active;
      spot = { id, at: alert.at, floor };
    }
    if (spot) spots.push(spot);
  }
  return spots;
}

let texture: THREE.CanvasTexture | null = null;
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
export function placeAlertMarkers(group: THREE.Group, spots: AlertSpot[], base: number): void {
  for (const child of [...group.children]) { group.remove(child); ((child as THREE.Sprite).material as THREE.Material)?.dispose(); }
  for (const spot of spots) {
    const material = new THREE.SpriteMaterial({ map: bellTexture(), depthTest: false, transparent: true });
    const marker = new THREE.Sprite(material);
    marker.scale.set(90, 90, 1);
    marker.renderOrder = 1000;
    marker.position.set(spot.at.x, floorElevations([spot.floor])[0].elevation - base + MARKER_HEIGHT, spot.at.y);
    marker.userData.alert = spot.id;
    group.add(marker);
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
  if (!group?.children.length || reducedMotion || time - lastPulse < 66) return false;
  lastPulse = time;
  const strength = pulseAt(time, false);
  for (const child of group.children) {
    const material = (child as THREE.Sprite).material as THREE.SpriteMaterial;
    material.opacity = strength;
    child.scale.setScalar(90 * (0.9 + 0.1 * strength));
  }
  return true;
}
