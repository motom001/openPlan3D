import * as THREE from 'three';
import type { FurnitureItem, Project, Floor } from '$lib/models/types';
import { getCatalogItem } from '$lib/utils/furnitureCatalog';
import { siteFloor } from '$lib/utils/buildings';
import { createPlacedFurnitureModel } from '$lib/utils/furnitureModelLoader';
import { LAMP_SHADOWS, outdoorLampLights, shadowMapSize, shadowReach } from '$lib/utils/sunStudy';

/**
 * The 3D side of light and shadow on the plot (#205): the sun's shadow reaches over the whole
 * scene, outdoor lamps carry a light that is on at night, and the plot's trees and lamps stand
 * around a building while it is edited.
 */

/** Marks objects the shadow fit ignores (the endless ground and the sky). */
export const NO_SHADOW_FIT = 'noShadowFit';

/**
 * Puts the sun's light and its shadow box around everything in `root`, seen from the viewer's sun
 * angles (azimuth 0 towards +z, as the lighting panel uses them).
 */
export function fitSunShadow(sun: THREE.DirectionalLight, root: THREE.Object3D | undefined, azimuth: number, elevation: number): void {
  const box = new THREE.Box3();
  root?.traverse(object => {
    if (object.userData[NO_SHADOW_FIT] || !(object as THREE.Mesh).isMesh || !object.visible) return;
    box.expandByObject(object, false);
  });
  const reach = box.isEmpty() ? null : shadowReach(box.min, box.max);
  const center = reach?.center ?? { x: 0, y: 0, z: 0 };
  const radius = reach?.radius ?? 1500;
  const az = (azimuth * Math.PI) / 180, el = (elevation * Math.PI) / 180;
  const distance = radius * 2 + 500;
  sun.target.position.set(center.x, center.y, center.z);
  sun.target.updateMatrixWorld();
  sun.position.set(center.x + distance * Math.cos(el) * Math.sin(az), center.y + distance * Math.sin(el), center.z + distance * Math.cos(el) * Math.cos(az));
  const cam = sun.shadow.camera;
  cam.left = -radius; cam.right = radius; cam.top = radius; cam.bottom = -radius;
  cam.near = 10; cam.far = distance + radius * 2;
  cam.updateProjectionMatrix();
  const size = shadowMapSize(radius);
  if (sun.shadow.mapSize.width !== size) {
    sun.shadow.mapSize.set(size, size);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
}

/** Adds the night light of an outdoor lamp to its placed model. Lights start off. */
export function addLampLights(model: THREE.Object3D, item: FurnitureItem): void {
  const height = item.height ?? getCatalogItem(item.catalogId)?.height ?? 300;
  for (const spot of outdoorLampLights(item.catalogId, height)) {
    const bollard = item.catalogId === 'bollard_light';
    // Warm street light, even up to its reach (decay 0, faded at the edge): a lamp post about 25 m, a bollard the path around it.
    const light = new THREE.PointLight(0xffd59a, bollard ? 0.6 : 1.4, bollard ? 500 : 2500, 0);
    light.position.set(spot.x, spot.y, spot.z);
    light.visible = false;
    light.userData.outdoorLamp = bollard ? 'bollard' : 'post';
    light.shadow.mapSize.set(512, 512);
    light.shadow.bias = -0.002;
    // The lamp's own head and pole top sit inside this range and must not shade the light.
    light.shadow.camera.near = 25;
    model.add(light);
  }
}

/**
 * Switches the outdoor lamps in `root` on or off. Only the first lamp posts throw shadows
 * (each one draws the scene six more times); bollards never do.
 */
export function setLampsOn(root: THREE.Object3D | undefined, on: boolean): number {
  let lit = 0, shadows = 0;
  root?.traverse(object => {
    if (!object.userData.outdoorLamp) return;
    object.visible = on;
    const shadow = on && object.userData.outdoorLamp === 'post' && shadows < LAMP_SHADOWS;
    (object as THREE.PointLight).castShadow = shadow;
    if (shadow) shadows++;
    if (on) lit++;
  });
  return lit;
}

/**
 * Trees, lamps and other things on the plot, as models a building sees around it while it is edited:
 * they throw shadows and light, but cannot be picked. Empty unless `floor` is the plot's own floor.
 */
export function plotItemsAround(project: Project | null | undefined, active: Floor | null | undefined, floor: Floor, onLoaded?: () => void): THREE.Object3D[] {
  const plot = siteFloor(project ?? null);
  if (!plot || !active || plot.id === active.id || floor.id !== plot.id) return [];
  const models: THREE.Object3D[] = [];
  for (const item of plot.furniture) {
    const model = createPlacedFurnitureModel(item, onLoaded, project ?? undefined);
    if (!model) continue;
    addLampLights(model, item);
    model.traverse(part => { delete part.userData.pick; });
    models.push(model);
  }
  return models;
}
