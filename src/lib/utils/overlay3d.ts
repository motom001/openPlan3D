import * as THREE from 'three';
import type { Floor, Point, Project } from '$lib/models/types';
import type { HostOverlay, OverlayPoint } from '$lib/stores/hostOverlay';
import { getRoomPolygon } from './roomDetection';
import { pointInPolygon } from './hitTesting';
import { floorElevations } from './floors';

/**
 * The host's overlay in 3D (#264): calm, see-through room colours, coloured grids, flat arrows
 * and small labels over the house. Drawn only: no shadows, never hit by a tap, never saved.
 */

/** Just above the floor, so a room colour never flickers against the floor surface. */
const ROOM_LIFT = 1.5;

/** The floors on view: the active one, or all of its building when the floors are stacked. */
export function overlayFloors(project: Project, active: Floor, stacked: boolean): Floor[] {
  return stacked ? project.floors.filter(f => f.buildingId === active.buildingId) : [active];
}

/** The floor an item stands on: its level among the floors on view, the active floor without one. */
export function overlayFloor(floors: Floor[], active: Floor, level: number | undefined): Floor | undefined {
  if (level === undefined) return floors.includes(active) ? active : undefined;
  return floors.find(f => f.level === level);
}

/** A room's outline on a floor: by id, else the room holding the point. */
export function overlayRoomOutline(floor: Floor, id: string | undefined, at: OverlayPoint | undefined): Point[] | null {
  const byId = id ? floor.rooms.find(r => r.id === id) : undefined;
  if (byId) { const outline = getRoomPolygon(byId, floor.walls); return outline.length >= 3 ? outline : null; }
  if (!at) return null;
  for (const room of floor.rooms) {
    const outline = getRoomPolygon(room, floor.walls);
    if (outline.length >= 3 && pointInPolygon(at, outline)) return outline;
  }
  return null;
}

function dispose(group: THREE.Group) {
  for (const child of [...group.children]) {
    group.remove(child);
    child.traverse(o => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
      for (const m of Array.isArray(material) ? material : material ? [material] : []) {
        (m as THREE.MeshBasicMaterial).map?.dispose();
        m.dispose();
      }
    });
  }
}

const flat = (color: string, opacity: number) => new THREE.MeshBasicMaterial({
  color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
});

/** A flat shape on the plan (x, y in cm) lying at height y. */
function lying(shape: THREE.Shape, y: number, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
  // Shape x/y → world x/z: turn the shape down onto the floor, so plan y becomes world z.
  mesh.rotation.x = Math.PI / 2;
  mesh.position.y = y;
  return mesh;
}

function roomMesh(outline: Point[], y: number, color: string, opacity: number): THREE.Mesh {
  const shape = new THREE.Shape(outline.map(p => new THREE.Vector2(p.x, p.y)));
  return lying(shape, y, flat(color, opacity));
}

/** A cell's colour as RGBA bytes; without its own alpha a cell is a little see-through. */
export function cellRgba(cell: string): [number, number, number, number] {
  const byte = (at: number) => parseInt(cell.slice(at, at + 2), 16);
  return [byte(1), byte(3), byte(5), cell.length === 9 ? byte(7) : 160];
}

function gridMesh(grid: HostOverlay['grids'][number], y: number): THREE.Mesh {
  const data = new Uint8Array(grid.cols * grid.rows * 4);
  grid.cells.forEach((cell, i) => {
    if (!cell) return;
    data.set(cellRgba(cell), i * 4);
  });
  const texture = new THREE.DataTexture(data, grid.cols, grid.rows, THREE.RGBAFormat);
  texture.magFilter = THREE.NearestFilter; texture.minFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  const width = grid.cols * grid.cell, depth = grid.rows * grid.cell;
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
  // Plane faces +z with v up; lying flat, texture row 0 (v = 0) sits at the smallest plan y.
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(grid.origin.x + width / 2, y, grid.origin.y + depth / 2);
  return mesh;
}

function arrowMesh(from: OverlayPoint, to: OverlayPoint, y: number, color: string): THREE.Mesh {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const width = Math.max(6, Math.min(20, length * 0.12));
  const head = Math.min(length * 0.45, width * 2.4);
  // Along +x from 0 to length, then turned and moved onto the plan.
  const shape = new THREE.Shape([
    new THREE.Vector2(0, -width / 2), new THREE.Vector2(length - head, -width / 2),
    new THREE.Vector2(length - head, -width * 1.3), new THREE.Vector2(length, 0),
    new THREE.Vector2(length - head, width * 1.3), new THREE.Vector2(length - head, width / 2),
    new THREE.Vector2(0, width / 2),
  ]);
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const geometry = new THREE.ShapeGeometry(shape);
  geometry.rotateZ(angle);
  geometry.translate(from.x, from.y, 0);
  const mesh = new THREE.Mesh(geometry, flat(color, 0.85));
  mesh.rotation.x = Math.PI / 2;
  mesh.position.y = y;
  mesh.renderOrder = 900;
  return mesh;
}

/** A label as a sprite: dark text on a light, rounded card, the same size from every side. */
function labelSprite(text: string): THREE.Sprite {
  const lines = text.split('\n');
  const scale = 2, font = 15 * scale, pad = 7 * scale, gap = 4 * scale;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  ctx.font = `600 ${font}px system-ui, sans-serif`;
  const width = Math.ceil(Math.max(...lines.map(l => ctx.measureText(l).width)) + pad * 2);
  const height = lines.length * font + (lines.length - 1) * gap + pad * 2;
  canvas.width = width; canvas.height = height;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.strokeStyle = 'rgba(40, 48, 56, 0.25)'; ctx.lineWidth = scale;
  ctx.beginPath(); ctx.roundRect(scale / 2, scale / 2, width - scale, height - scale, 8 * scale); ctx.fill(); ctx.stroke();
  ctx.font = `600 ${font}px system-ui, sans-serif`;
  ctx.fillStyle = '#28303a'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  lines.forEach((line, i) => {
    if (i > 0) ctx.font = `400 ${font}px system-ui, sans-serif`;
    ctx.fillText(line, width / 2, pad + i * (font + gap));
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true, toneMapped: false }));
  // About 22 cm per line of text in the house: readable on a tablet, small next to a room.
  const cm = 22 / (font + gap);
  sprite.scale.set(width * cm, height * cm, 1);
  sprite.renderOrder = 950;
  return sprite;
}

/**
 * Fills `group` with the overlay for the floors on view. Height 0 is the active floor's surface
 * when one floor is shown, the plan's zero when the floors are stacked.
 */
export function placeOverlay(group: THREE.Group, project: Project, active: Floor, stacked: boolean, overlay: HostOverlay): void {
  dispose(group);
  const floors = overlayFloors(project, active, stacked);
  const elevation = new Map(floorElevations(project.floors).map(e => [e.floor.id, e.elevation]));
  const base = stacked ? 0 : elevation.get(active.id) ?? 0;
  const at = (floor: Floor, h: number) => (elevation.get(floor.id) ?? 0) - base + h;

  for (const room of overlay.rooms) {
    const floor = overlayFloor(floors, active, room.floor);
    const outline = floor && overlayRoomOutline(floor, room.id, room.at);
    if (floor && outline) group.add(roomMesh(outline, at(floor, ROOM_LIFT), room.color, room.opacity));
  }
  for (const grid of overlay.grids) {
    const floor = overlayFloor(floors, active, grid.floor);
    if (floor) group.add(gridMesh(grid, at(floor, grid.height)));
  }
  for (const arrow of overlay.arrows) {
    const floor = overlayFloor(floors, active, arrow.floor);
    if (floor) group.add(arrowMesh(arrow.from, arrow.to, at(floor, arrow.height), arrow.color));
  }
  for (const label of overlay.labels) {
    const floor = overlayFloor(floors, active, label.floor);
    if (!floor) continue;
    const sprite = labelSprite(label.text);
    sprite.position.set(label.at.x, at(floor, label.height), label.at.y);
    group.add(sprite);
  }
}
