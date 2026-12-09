import * as THREE from 'three';
import type { FurnitureItem, Project } from '$lib/models/types';

/*
 * A solar module (DomusVox #262, #584): its peak power and how it is mounted, and its 3D model. The
 * module's tilt is the item's `tilt`; on a stand the model builds its stand for that tilt (the panel
 * turns about its lower front edge, the legs stay upright and reach up to it), instead of turning
 * the whole piece as other tilted items do.
 */

/** The catalog item of a solar module. */
export const SOLAR_MODULE_ID = 'solar_module';

/** How a solar module is mounted. */
export const SOLAR_MOUNTINGS = ['stand', 'roof', 'railing', 'facade'] as const;
export type SolarMounting = typeof SOLAR_MOUNTINGS[number];

/** Where a host keeps a module's data in the project: the object's interchange attributes, under this key. */
export const SOLAR_ATTRIBUTE = 'domusvoxSolar';

/** Peak power in watts peak, at most (a whole roof's worth, as DomusVox keeps it). */
export const MAX_PEAK_POWER = 100000;

export interface SolarData {
  /** Watts peak (Wp). */
  peakPower?: number;
  mounting?: SolarMounting;
}

/** Whether the item is a solar module, so its peak power and mounting can be entered. */
export function isSolarModule(item: Pick<FurnitureItem, 'catalogId'>): boolean {
  return item.catalogId === SOLAR_MODULE_ID;
}

/** Whether the item's model shows its tilt itself (a solar module), so the piece as a whole is not turned. */
export function tiltsItself(item: Partial<Pick<FurnitureItem, 'catalogId'>>): boolean {
  return item.catalogId === SOLAR_MODULE_ID;
}

/** The module's data as kept, with anything out of range left out. */
export function readSolarData(value: unknown): SolarData {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const v = value as Record<string, unknown>;
  const data: SolarData = {};
  if (typeof v.peakPower === 'number' && Number.isFinite(v.peakPower) && v.peakPower > 0 && v.peakPower <= MAX_PEAK_POWER) data.peakPower = v.peakPower;
  if ((SOLAR_MOUNTINGS as readonly unknown[]).includes(v.mounting)) data.mounting = v.mounting as SolarMounting;
  return data;
}

/** The data kept for the item in the project. */
export function solarDataOf(project: Pick<Project, 'interchange'> | null | undefined, id: string): SolarData {
  const attributes = project?.interchange?.attributes;
  return readSolarData(attributes && Object.hasOwn(attributes, id) ? attributes[id][SOLAR_ATTRIBUTE] : undefined);
}

/**
 * The project with the item's data changed: `changes` are merged into what is kept, an undefined
 * field is removed, and no data left removes the key (and the item's attributes when empty).
 */
export function withSolarData<P extends Pick<Project, 'interchange'>>(project: P, id: string, changes: SolarData): P {
  const merged = readSolarData({ ...solarDataOf(project, id), ...changes });
  for (const key of Object.keys(changes) as (keyof SolarData)[]) if (changes[key] === undefined) delete merged[key];
  const interchange = project.interchange ?? { version: 1 as const, blocks: {} };
  const attributes = { ...(interchange.attributes ?? {}) };
  const own = { ...(Object.hasOwn(attributes, id) ? attributes[id] : {}) };
  if (Object.keys(merged).length) own[SOLAR_ATTRIBUTE] = merged;
  else delete own[SOLAR_ATTRIBUTE];
  if (Object.keys(own).length) attributes[id] = own;
  else delete attributes[id];
  return { ...project, interchange: { ...interchange, attributes } };
}

function material(color: string, roughness: number, metalness: number) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

/**
 * The module in 3D, in cm: `w` wide, `d` long (the panel's own length), `h` from the ground to the top
 * of the panel's lower edge. Turned up by `tilt` degrees about its lower front edge (front at +Z).
 * On a stand, upright legs carry it: short ones at the front and long ones at the back that reach up
 * to the panel, joined on the ground by a rail. Without a stand only the panel is drawn.
 */
export function createSolarModule(group: THREE.Group, w: number, d: number, h: number, tilt: number, onStand: boolean): void {
  const a = Math.max(0, Math.min(90, tilt)) * Math.PI / 180;
  const thickness = Math.min(4, h);
  const lift = onStand ? Math.max(0, h - thickness) : 0;
  const aluminium = material('#c0c6cc', 0.4, 0.7), cells = material('#1d2a44', 0.25, 0.3);

  // The panel turns about its lower front edge, at the top of the front legs.
  const pivot = new THREE.Group();
  pivot.position.set(0, lift, d / 2);
  pivot.rotation.x = a;
  group.add(pivot);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w, thickness, d), aluminium);
  frame.position.set(0, thickness / 2, -d / 2);
  pivot.add(frame);
  const face = new THREE.Mesh(new THREE.BoxGeometry(w - 4, 0.4, d - 4), cells);
  face.position.set(0, thickness + 0.2, -d / 2);
  pivot.add(face);
  // Light lines between the cell rows, so the panel reads as one from afar.
  const rows = Math.max(2, Math.round(d / 28));
  for (let r = 1; r < rows; r++) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(w - 4, 0.5, 0.6), aluminium);
    line.position.set(0, thickness + 0.25, -2 - (d - 4) * r / rows);
    pivot.add(line);
  }

  if (onStand) {
    const leg = 4;
    // The back legs stand under the panel a little in from its back edge.
    const along = d * 0.85;
    const backY = lift + along * Math.sin(a), backZ = d / 2 - along * Math.cos(a);
    for (const x of [-w / 2 + w * 0.12, w / 2 - w * 0.12]) {
      if (lift > 0) {
        const front = new THREE.Mesh(new THREE.BoxGeometry(leg, lift, leg), aluminium);
        front.position.set(x, lift / 2, d / 2 - leg / 2);
        group.add(front);
      }
      if (backY > 0.5) {
        const back = new THREE.Mesh(new THREE.BoxGeometry(leg, backY, leg), aluminium);
        back.position.set(x, backY / 2, backZ);
        group.add(back);
      }
      const railLength = d / 2 - backZ;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(leg, 2, railLength), aluminium);
      rail.position.set(x, 1, backZ + railLength / 2);
      group.add(rail);
    }
  }
  group.traverse(child => {
    if (child instanceof THREE.Mesh) { child.castShadow = true; child.receiveShadow = true; }
  });
}

/** The module from above: a frame with its cell rows. */
export function drawSolarModule(ctx: CanvasRenderingContext2D, w: number, d: number): void {
  ctx.fillRect(-w / 2, -d / 2, w, d); ctx.strokeRect(-w / 2, -d / 2, w, d);
  ctx.beginPath();
  for (let i = 1; i < 3; i++) { const x = -w / 2 + w * i / 3; ctx.moveTo(x, -d / 2); ctx.lineTo(x, d / 2); }
  for (let i = 1; i < 6; i++) { const y = -d / 2 + d * i / 6; ctx.moveTo(-w / 2, y); ctx.lineTo(w / 2, y); }
  ctx.stroke();
}
