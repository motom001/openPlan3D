import * as THREE from 'three';
import type { Floor, Project } from '$lib/models/types';
import type { RainResult } from './rainFlow';
import { floorElevations } from './floors';
import { heightAt, terrainPoints } from './terrain';

/** The rain run-off as blue lines just above the ground in 3D (#244), at the ground's offset. */
export function rainLines(project: Project, result: RainResult | null, activeFloor: Floor | undefined, stacked: boolean): THREE.Object3D | undefined {
  if (!result) return undefined;
  const ground = terrainPoints(project);
  const own = activeFloor ? floorElevations(project.floors).find(e => e.floor.id === activeFloor.id)?.elevation ?? 0 : 0;
  const base = stacked ? 0 : own;
  const positions: number[] = [];
  for (const path of result.paths) {
    for (let i = 1; i < path.points.length; i++) {
      for (const p of [path.points[i - 1], path.points[i]]) positions.push(p.x, heightAt(ground, p) - base + 4, p.y);
    }
  }
  const group = new THREE.Group();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  group.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0x1d4ed8, transparent: true, opacity: 0.8 })));
  const biggest = result.sinks[0]?.litres ?? 1;
  const water = new THREE.MeshStandardMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.6, roughness: 0.1 });
  for (const sink of result.sinks.slice(0, 12)) {
    const r = 25 + 90 * Math.sqrt(sink.litres / biggest);
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(r, 24), water);
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.set(sink.at.x, heightAt(ground, sink.at) - base + 3, sink.at.y);
    group.add(puddle);
  }
  group.userData.rain = true;
  return group;
}
