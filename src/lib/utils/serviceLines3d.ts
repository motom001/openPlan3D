/**
 * Service lines in 3D (#83): each visible line becomes a chain of thin tubes at its height,
 * junction boxes become small boxes. Lines usually sit inside walls, floors or ceilings, so a
 * faint copy is drawn through everything as well: you see where they run without hiding the walls.
 */
import * as THREE from 'three';
import type { ServiceLine } from '$lib/models/types';
import { serviceLineColor, serviceLineDiameter, type ServiceLineLayers } from './serviceLines';
import type { RiserOnFloor } from './risers';
import { gutterChannel, isRainLine } from './rainwater';

const UP = new THREE.Vector3(0, 1, 0);
const JUNCTION_SIZE = 8;

/** Plan point (x, y) at a height above the floor → scene position (x, height, y). */
const scenePoint = (p: { x: number; y: number }, height: number) => new THREE.Vector3(p.x, height, p.y);

/** The faint copy is thicker than the real pipe, so a cable of 1 cm still shows from across the house. */
const GHOST_SCALE = 3;

/** One piece twice: the real one, and a faint one drawn through walls and floors. */
function addPiece(group: THREE.Group, solid: [THREE.BufferGeometry, THREE.Material], ghost: [THREE.BufferGeometry, THREE.Material], place: (mesh: THREE.Mesh) => void) {
  for (const [geometry, material] of [solid, ghost]) {
    const mesh = new THREE.Mesh(geometry, material);
    place(mesh);
    if (material === ghost[1]) mesh.renderOrder = 10;
    group.add(mesh);
  }
}

/**
 * A riser on this floor (#340), straight up: from where it comes out on the floor it starts on, through
 * the ceiling on the floors it passes, up to where it comes out on the floor it ends on.
 */
function addRiser(group: THREE.Group, { riser, role, outlet }: RiserOnFloor, storey: number) {
  const color = new THREE.Color(serviceLineColor(riser));
  const solid = new THREE.MeshStandardMaterial({ color, roughness: 0.5 });
  const ghost = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthTest: false, depthWrite: false });
  const radius = serviceLineDiameter(riser) / 2, ceiling = storey + 20;
  const bottom = role === 'start' || role === 'only' ? Math.min(outlet ?? 0, storey) : 0;
  const top = role === 'end' || role === 'only' ? Math.max(bottom + 1, outlet ?? storey) : ceiling;
  const tube = (r: number) => new THREE.CylinderGeometry(r, r, top - bottom, 12);
  addPiece(group, [tube(radius), solid], [tube(radius * GHOST_SCALE), ghost], mesh => mesh.position.set(riser.position.x, (top + bottom) / 2, riser.position.y));
}

/** A group with the floor's visible lines and risers, in floor coordinates (y = 0 is the floor surface). */
export function buildServiceLineGroup(lines: readonly ServiceLine[] | undefined, layers: ServiceLineLayers, risers: readonly RiserOnFloor[] = [], storey = 280, pathsOf: (line: ServiceLine) => { x: number; y: number }[][] = line => [line.points]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'serviceLines';
  for (const seen of risers) if (layers[seen.riser.kind]) addRiser(group, seen, storey);
  for (const line of lines ?? []) {
    if (!layers[line.kind] || line.points.length < 2) continue;
    const color = new THREE.Color(serviceLineColor(line));
    const solid = new THREE.MeshStandardMaterial({ color, roughness: 0.5 });
    const ghost = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthTest: false, depthWrite: false });
    const radius = serviceLineDiameter(line) / 2;
    // A gutter along the eave is an open channel, not a pipe (#343).
    if (isRainLine(line) && line.run === 'eave') {
      const positions = line.points.slice(1).flatMap((p, i) => gutterChannel(line.points[i], p, line.height, radius * 2, line.profile));
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: '#8a8f96', metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide }));
      mesh.castShadow = true;
      group.add(mesh);
      continue;
    }
    const paths = pathsOf(line).map(path => path.map(p => scenePoint(p, line.height)));
    const pts = paths[0];

    for (const path of paths) for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      const length = a.distanceTo(b);
      if (length < 0.01) continue;
      const tube = (r: number) => new THREE.CylinderGeometry(r, r, length, 10);
      const direction = b.clone().sub(a).normalize();
      addPiece(group, [tube(radius), solid], [tube(radius * GHOST_SCALE), ghost], mesh => {
        mesh.position.copy(a).add(b).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(UP, direction);
      });
    }
    // Round joints so bends look like one pipe.
    const joint = new THREE.SphereGeometry(radius, 10, 8);
    const ghostJoint = new THREE.SphereGeometry(radius * GHOST_SCALE, 10, 8);
    for (const path of paths) for (let i = 1; i < path.length - 1; i++) addPiece(group, [joint, solid], [ghostJoint, ghost], mesh => mesh.position.copy(path[i]));

    const box = new THREE.BoxGeometry(JUNCTION_SIZE, JUNCTION_SIZE, JUNCTION_SIZE);
    for (const index of line.junctions ?? []) {
      const at = pts[index];
      if (at) addPiece(group, [box, solid], [box, ghost], mesh => mesh.position.copy(at));
    }
  }
  return group;
}

/** Free the geometries and materials of a group built above. */
export function disposeServiceLineGroup(group: THREE.Group): void {
  const seen = new Set<object>();
  group.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    for (const resource of [object.geometry, object.material as THREE.Material]) {
      if (seen.has(resource)) continue;
      seen.add(resource);
      resource.dispose();
    }
  });
  group.clear();
}
