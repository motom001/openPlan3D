import * as THREE from 'three';
import type { Floor, Project } from '$lib/models/types';
import { floorElevations } from './floors';
import { activeKey, otherBuildingsAllFloors } from './buildings';
import { greyOutBuilding } from './plot3d';
import { roofBaseHeight, roofFootprint, ROOF_DEFAULTS, type Roof } from './roof';
import { roofTriangles } from './roofGeometry';
import { gutterMeshes } from './gutters';
import { floorPartRoofs, type PartRoof } from './partRoofs';

/** One roof as a mesh, on top of `floor`'s walls, `yOffset` cm up. A click selects it (#348). */
export function roofMesh(floor: Floor & { roof: Roof }, yOffset: number): THREE.Mesh | undefined {
  const box = roofFootprint(floor);
  if (!box) return undefined;
  const mesh = meshOf(floor.roof, box, yOffset + roofBaseHeight(floor));
  mesh.userData.roof = floor.id;
  mesh.userData.pick = { kind: 'roof', id: floor.id }; // selected like any element (#348)
  return mesh;
}

function meshOf(roof: Roof, box: { minX: number; minY: number; maxX: number; maxY: number }, base: number): THREE.Mesh {
  const positions = roofTriangles(roof, box).flat().flatMap(([x, z, y]) => [x, base + z, y]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: roof.color ?? ROOF_DEFAULTS.color, roughness: 0.85, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** A part roof (#342) on top of its floor's walls, with its gutters. */
export function partRoofParts(part: PartRoof, floor: Floor, yOffset: number): THREE.Object3D[] {
  const base = yOffset + roofBaseHeight(floor);
  const mesh = meshOf(part.roof, part.box, base);
  mesh.userData.partRoof = `${part.floorId}:${part.roomId}`;
  mesh.userData.pick = { kind: 'roof', id: `${part.floorId}:${part.roomId}` };
  return [mesh, ...gutterMeshes(part.roof, part.box, base)];
}

/**
 * The roofs to show in 3D (#230): those of the building being edited while all its floors are
 * stacked (a roof would hide a single floor being edited), and those of the other buildings, grey
 * like their walls. Offsets as for the other buildings.
 */
export function roofMeshes(project: Project, activeFloor: Floor, stacked: boolean): THREE.Object3D[] {
  const elevations = new Map(floorElevations(project.floors).map(e => [e.floor.id, e.elevation]));
  const base = stacked ? 0 : elevations.get(activeFloor.id) ?? 0;
  const key = activeKey(project);
  const others = new Set(otherBuildingsAllFloors(project).map(f => f.id));
  const own = stacked ? project.floors.filter(f => f.buildingId === key && !others.has(f.id)) : [];
  return [...own, ...project.floors.filter(f => others.has(f.id))].flatMap(floor => {
    const yOffset = (elevations.get(floor.id) ?? 0) - base;
    // Parts of the floor with nothing above get their own roof (#342).
    const parts = floorPartRoofs(project.floors, floor).flatMap(part => partRoofParts(part, floor, yOffset));
    if (others.has(floor.id)) parts.forEach(greyOutBuilding);
    if (!floor.roof) return parts;
    const mesh = roofMesh(floor as Floor & { roof: Roof }, yOffset);
    if (!mesh) return parts;
    // Gutters hang along the eaves (#242).
    const box = roofFootprint(floor)!;
    const top: THREE.Object3D[] = [mesh, ...gutterMeshes(floor.roof, box, yOffset + roofBaseHeight(floor))];
    if (others.has(floor.id)) top.forEach(greyOutBuilding);
    return [...parts, ...top];
  });
}
