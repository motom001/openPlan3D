import * as THREE from 'three';

/**
 * What the camera frames: the scene without the plot around the building (its ground, other
 * buildings, trees and lamps), so the house fills the view on a large plot.
 */
export function houseBounds(wallGroup: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  wallGroup.updateMatrixWorld(true);
  const add = (object: THREE.Object3D) => {
    const data = object.userData;
    if (data.terrain || data.otherBuilding || data.plotItem) return;
    // Anything drawn counts as setFromObject counts it; a group is looked into piece by piece.
    if ((object as THREE.Mesh).geometry) box.expandByObject(object);
    else for (const child of object.children) add(child);
  };
  for (const child of wallGroup.children) add(child);
  return box.isEmpty() ? new THREE.Box3().setFromObject(wallGroup) : box;
}
