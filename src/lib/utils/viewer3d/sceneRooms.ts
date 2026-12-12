// Room floors, slabs, name labels and flat ceilings of the active floor in the 3D view. Moved out of
// ThreeViewer.svelte unchanged; the scene group and the two settings it reads are parameters.
import * as THREE from 'three';
import { finishColours, floorFinishCanvas, floorFinishRepeatCm, floorFinishRoughness } from '$lib/utils/floorFinish';
import type { Floor } from '$lib/models/types';
import { formatArea, type ProjectSettings } from '$lib/stores/settings';
import { createRoomSlabGeometry } from '$lib/utils/roomSlabGeometry';
import { roomHoles } from '$lib/utils/roomNesting';
import { roomCeilingHeight } from '$lib/utils/wallProfiles';
import { statedRoomAreas } from '$lib/utils/statedRoomArea';
import { resolveRoomGeometry, roomLabelPosition } from '$lib/utils/roomDetection';
import { getMaterial } from '$lib/utils/materials';
import { DEPTH_ORDER, depthOffset } from '$lib/utils/depthOrder';
import { getFloorTextureCanvas } from '$lib/utils/textureGenerator';
import { ownColorCanvasTexture } from '$lib/utils/viewerTextures';
import { roomPickId, type PickTag } from '$lib/utils/viewerPicking';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Point } from '$lib/models/types';
import { ceilingOpenings, holesInside, slabPieces, stairOpenings } from '$lib/utils/stairwell';
import { roomGlowMesh } from '$lib/utils/liveLightScene';

/** Adds each room's slab, floor finish, floating label and (where its walls share one height) ceiling
 *  to `wallGroup`. A room that is open to the floor below gets a label and ceiling but no floor. */
/**
 * Fork: `floors` are the project's floors, so stairs between floors open the slab above them and the ceiling
 * below (#93); `litSpots` are the lights a host reports on, whose rooms glow (embed `states`).
 */
export function buildRoomSurfaces(floor: Floor, wallGroup: THREE.Group, settings: Pick<ProjectSettings, 'wallMeasureMode' | 'units'>,
  { floors = [floor], litSpots = [] }: { floors?: Floor[]; litSpots?: { at: Point; glow: number }[] } = {}) {
  const FALLBACK_ROOM_COLORS = [0xbfdbfe, 0xfde68a, 0xbbf7d0, 0xfecaca, 0xddd6fe, 0xa5f3fc, 0xfed7aa];
  // Resolve labels and materials from this floor, including after a 3D floor switch.
  const rooms = resolveRoomGeometry(floor);
  const holes = roomHoles(rooms.map(r => r.polygon));
  const slabOpenings = stairOpenings(floors, floor.id), overhead = ceilingOpenings(floors, floor.id);
  const statedAreas = statedRoomAreas(rooms, floor.walls, settings.wallMeasureMode).map(room => room.area);
  for (let ri = 0; ri < rooms.length; ri++) {
    const { room, polygon: poly } = rooms[ri];
    if (poly.length < 3) continue;

    for (const piece of room.floorOpening ? [] : slabPieces(poly, slabOpenings)) {
      const slabGeometry = createRoomSlabGeometry(piece, floor.slabThickness, piece === poly ? holes[ri] : holesInside(holes[ri], piece));
      if (!slabGeometry) continue;
      const slab = new THREE.Mesh(slabGeometry, new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.9, ...depthOffset(DEPTH_ORDER.slab) }));
      slab.userData.renderMaterial = 'floor';
      slab.userData.pick = { kind: 'room', id: roomPickId(room.walls) } satisfies PickTag;
      slab.receiveShadow = true;
      wallGroup.add(slab);
    }

    // Triangulate the polygon using ear-clipping via THREE.ShapeGeometry
    const shape = new THREE.Shape();
    // Negate Y so that after -PI/2 X rotation, 2D Y maps to +Z (matching wall coords)
    shape.moveTo(poly[0].x, -poly[0].y);
    for (let i = 1; i < poly.length; i++) shape.lineTo(poly[i].x, -poly[i].y);
    shape.closePath();

    for (const hole of holes[ri]) {
      const path = new THREE.Path();
      path.moveTo(hole[0].x,-hole[0].y);
      for (const p of hole.slice(1)) path.lineTo(p.x,-p.y);
      path.closePath();
      shape.holes.push(path);
    }

    // A stair opening cuts the floor surface into pieces like the slab (#93).
    const surfacePieces = room.floorOpening ? [poly] : slabPieces(poly, slabOpenings);
    const geo = surfacePieces.length === 1 && surfacePieces[0] === poly
      ? new THREE.ShapeGeometry(shape)
      : !surfacePieces.length ? new THREE.ShapeGeometry(new THREE.Shape())
      : mergeGeometries(surfacePieces.map(piece => {
        const part = new THREE.Shape(piece.map(p => new THREE.Vector2(p.x, -p.y)));
        for (const hole of holesInside(holes[ri], piece)) part.holes.push(new THREE.Path(hole.map(p => new THREE.Vector2(p.x, -p.y))));
        return new THREE.ShapeGeometry(part);
      })) ?? new THREE.ShapeGeometry(shape);

    // Compute room bounds for UV normalization (using negated Y to match shape coords)
    const bounds = poly.reduce((b, p) => ({
      minX: Math.min(b.minX, p.x), maxX: Math.max(b.maxX, p.x),
      minY: Math.min(b.minY, -p.y), maxY: Math.max(b.maxY, -p.y),
    }), { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity });
    const roomW = bounds.maxX - bounds.minX;
    const roomH = bounds.maxY - bounds.minY;

    // Normalize ShapeGeometry UVs from world coords to [0,1] range
    const uvAttr = geo.attributes.uv;
    for (let i = 0; i < uvAttr.count; i++) {
      const u = (uvAttr.getX(i) - bounds.minX) / (roomW || 1);
      const v = (uvAttr.getY(i) - bounds.minY) / (roomH || 1);
      uvAttr.setXY(i, u, v);
    }
    uvAttr.needsUpdate = true;

    // Use room's floor material or fallback to color coding
    let material: THREE.MeshStandardMaterial;
    const finishCanvas = room.floor ? floorFinishCanvas(room.floor) : null;
    if (room.floor) {
      // Material, pattern and colours drawn as one repeat of its real size.
      const repeatCm = floorFinishRepeatCm(room.floor);
      const tex = finishCanvas ? ownColorCanvasTexture(finishCanvas) : null;
      if (tex) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(roomW / repeatCm, roomH / repeatCm); }
      material = new THREE.MeshStandardMaterial({
        ...(tex ? { map: tex } : { color: new THREE.Color(finishColours(room.floor)[0]) }),
        roughness: floorFinishRoughness(room.floor),
        transparent: false,
        opacity: 1.0
      });
    } else if (room.floorTexture === 'none') {
      // Solid-color floor: no texture; use the room's picked color
      material = new THREE.MeshStandardMaterial({
        color: new THREE.Color(room.color ?? getMaterial('none').color),
        roughness: 0.9,
        transparent: false,
        opacity: 1.0
      });
    } else if (room.floorTexture) {
      const floorMat = getMaterial(room.floorTexture);
      const floorCanvas = getFloorTextureCanvas(room.floorTexture);
      if (floorCanvas) {
        const tex = ownColorCanvasTexture(floorCanvas);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        // Tile every 200cm — now UVs are 0-1, so repeat = room size / tile size
        const tileSizeCm = 200;
        tex.repeat.set(roomW / tileSizeCm, roomH / tileSizeCm);
        material = new THREE.MeshStandardMaterial({
          map: tex,
          // The picked room color tints the flooring instead of being dropped.
          ...(room.color ? { color: new THREE.Color(room.color) } : {}),
          roughness: floorMat.roughness ?? 0.8,
          transparent: false,
          opacity: 1.0
        });
      } else {
        material = new THREE.MeshStandardMaterial({
          color: new THREE.Color(room.color ?? floorMat.color),
          roughness: floorMat.roughness ?? 0.8,
          transparent: false,
          opacity: 1.0
        });
      }
    } else {
      // Fallback to old color system for rooms without specific materials
      const color = FALLBACK_ROOM_COLORS[ri % FALLBACK_ROOM_COLORS.length];
      material = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.9,
        transparent: true,
        opacity: 0.5
      });
    }

    Object.assign(material, depthOffset(DEPTH_ORDER.roomFloor));
    const mesh = new THREE.Mesh(geo, material);
    // Rotate to lie on XZ plane, slightly above base floor
    mesh.userData.renderMaterial = 'floor';
    mesh.userData.pick = { kind: 'room', id: roomPickId(room.walls) } satisfies PickTag;
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 1;
    mesh.receiveShadow = true;
    if (room.floorOpening) { geo.dispose(); material.dispose(); }
    else wallGroup.add(mesh);

    const glowMesh = room.floorOpening ? null : roomGlowMesh(geo, poly, litSpots);
    if (glowMesh) wallGroup.add(glowMesh);

    // Floating room label using sprite
    const centroid = roomLabelPosition(room, poly, holes[ri]);
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 64;
    const ctx2 = canvas.getContext('2d')!;
    ctx2.fillStyle = 'rgba(0,0,0,0.6)';
    ctx2.roundRect(0, 0, 256, 64, 8);
    ctx2.fill();
    ctx2.fillStyle = '#ffffff';
    ctx2.font = 'bold 22px sans-serif';
    ctx2.textAlign = 'center';
    ctx2.fillText(room.name, 128, 26);
    ctx2.font = '16px sans-serif';
    ctx2.fillStyle = '#d1d5db';
    ctx2.fillText(formatArea(statedAreas[ri], settings.units), 128, 50);

    const tex = ownColorCanvasTexture(canvas);
    const spriteMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.position.set(centroid.x, 30, centroid.y);
    sprite.scale.set(150, 40, 1);
    wallGroup.add(sprite);

    // A flat ceiling is valid only when this room's boundary has one height.
    const ceilingHeight = roomCeilingHeight(room.walls, floor.walls);
    if (ceilingHeight !== undefined) {
      const ceilMat = new THREE.MeshStandardMaterial({
        color: 0xf5f5f0,
        roughness: 0.95,
        side: THREE.BackSide // visible from below
      });
      for (const piece of slabPieces(poly, overhead)) {
        const ceilGeo = new THREE.ShapeGeometry(piece === poly ? shape : new THREE.Shape(piece.map(p => new THREE.Vector2(p.x, -p.y))));
        const ceilMesh = new THREE.Mesh(ceilGeo, ceilMat);
        ceilMesh.userData.renderExclude = true;
        ceilMesh.userData.xray = true;
        ceilMesh.rotation.x = -Math.PI / 2;
        ceilMesh.position.y = ceilingHeight;
        ceilMesh.receiveShadow = true;
        wallGroup.add(ceilMesh);
      }
    }
  }
}
