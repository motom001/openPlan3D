import * as THREE from 'three';
import { frameGangs } from './frameGangs';

/**
 * 3D bodies of the electrical plan symbols (catalog `sym_*`). Each is built from the floor up
 * in its item's own size; its elevation (furnitureElevation.ts) lifts it onto the wall or up to
 * the ceiling. Wall items sit against their back (-z), where snapping puts the wall, and face +z.
 */

const material = (color: string, roughness = 0.5, metalness = 0.05) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const glow = (color: string) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, roughness: 0.3 });

const WHITE = '#f5f5f4';
const GREY = '#9ca3af';
const DARK = '#1f2937';

/** A box of size [w, h, d] whose bottom centre sits at [x, y, z]. */
function addBox(group: THREE.Group, mat: THREE.Material, [w, h, d]: number[], [x, y, z]: number[]) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y + h / 2, z);
  group.add(mesh);
  return mesh;
}

/** An upright cylinder of radius r and height h whose bottom centre sits at [x, y, z]. */
function addDisc(group: THREE.Group, mat: THREE.Material, r: number, h: number, [x, y, z]: number[]) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24), mat);
  mesh.position.set(x, y + h / 2, z);
  group.add(mesh);
  return mesh;
}

/** A disc facing +z (along the wall's normal) of radius r and thickness t, centred at [x, y, z]. */
function addWallDisc(group: THREE.Group, mat: THREE.Material, r: number, t: number, [x, y, z]: number[]) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, t, 24), mat);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, z);
  group.add(mesh);
}

/** The centres (x, y from the bottom) and cell size of the gangs in a `w` × `h` frame (frameGangs.ts). */
export function gangCells(w: number, h: number): { cells: [number, number][]; cw: number; chh: number } {
  const { count, upright } = frameGangs(w, h);
  const cw = upright ? w : w / count, chh = upright ? h / count : h;
  const cells = Array.from({ length: count }, (_, i): [number, number] => upright ? [0, chh * (i + 0.5)] : [-w / 2 + cw * (i + 0.5), h / 2]);
  return { cells, cw, chh };
}

/**
 * Socket: a cover plate the item's full width and height, flat on the wall, with a round insert and
 * two pin holes per gang, so an 8 × 8 cm socket looks 8 × 8 cm and a 29.3 cm wide one is a fourfold socket.
 */
function createOutlet(group: THREE.Group, w: number, d: number, h: number) {
  const back = -d / 2, plate = Math.min(2, d), { cells, cw, chh } = gangCells(w, h);
  addBox(group, material(WHITE), [w, h, plate], [0, 0, back + plate / 2]);
  for (const [x, y] of cells) {
    const r = Math.min(cw, chh) * 0.34;
    addWallDisc(group, material('#e7e5e4'), r, 0.4, [x, y, back + plate + 0.2]);
    for (const dx of [-r * 0.35, r * 0.35]) addWallDisc(group, material(DARK), r * 0.1, 0.2, [x + dx, y, back + plate + 0.45]);
  }
}

/** Light switch: a cover plate the item's full width and height with a rocker per gang. */
function createSwitch(group: THREE.Group, w: number, d: number, h: number) {
  const back = -d / 2, plate = Math.min(2, d), { cells, cw, chh } = gangCells(w, h);
  addBox(group, material(WHITE), [w, h, plate], [0, 0, back + plate / 2]);
  for (const [x, y] of cells) addBox(group, material('#e7e5e4', 0.35), [cw * 0.6, chh * 0.6, 0.6], [x, y - chh * 0.3, back + plate + 0.3]);
}

/** Surface-mounted junction box: a small grey box with a lid. */
function createJunctionBox(group: THREE.Group, w: number, d: number, h: number) {
  const side = Math.min(w * 0.7, h), deep = Math.min(5, d), back = -d / 2;
  addBox(group, material(GREY, 0.7), [side, h, deep], [0, 0, back + deep / 2]);
  addBox(group, material('#d1d5db', 0.6), [side * 0.9, h * 0.9, 0.4], [0, h * 0.05, back + deep + 0.2]);
}

/** Fuse box: a surface-mounted distribution board, a white housing with a door, a viewing strip and a latch. */
function createFuseBox(group: THREE.Group, w: number, d: number, h: number) {
  const front = Math.min(1.5, d * 0.1);
  addBox(group, material('#f3f4f6', 0.6), [w, h, d - front], [0, 0, -front / 2]);
  addBox(group, material('#e5e7eb'), [w * 0.94, h * 0.94, front], [0, h * 0.03, d / 2 - front / 2]);
  addBox(group, material(DARK, 0.15, 0.3), [w * 0.8, h * 0.12, 0.3], [0, h * 0.62, d / 2 + 0.15]);
  addBox(group, material('#6b7280', 0.4, 0.4), [Math.max(1, w * 0.04), h * 0.1, 0.8], [w * 0.38, h * 0.42, d / 2 + 0.4]);
}

/** Ceiling light: a flat round fitting with a glowing diffuser underneath. */
function createCeilingLight(group: THREE.Group, w: number, h: number) {
  const r = w / 2;
  addDisc(group, material(WHITE), r * 0.9, h * 0.7, [0, h * 0.3, 0]);
  addDisc(group, glow('#fef3c7'), r, h * 0.3, [0, 0, 0]);
}

/** Recessed light: a thin ring with a glowing lens, flush with the ceiling. */
function createRecessedLight(group: THREE.Group, w: number, h: number) {
  addDisc(group, material(WHITE), w / 2, h * 0.5, [0, h * 0.5, 0]);
  addDisc(group, glow('#fef3c7'), w * 0.35, h * 0.5, [0, 0, 0]);
}

/** Pendant light: a ceiling rose, a cord and a cone shade with a glowing bulb. */
function createPendant(group: THREE.Group, w: number, h: number) {
  const shade = Math.min(h * 0.35, w * 0.8);
  addDisc(group, material(WHITE), w * 0.25, 1.5, [0, h - 1.5, 0]);
  addDisc(group, material(DARK), 0.3, h - shade - 1.5, [0, shade, 0]);
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.12, w / 2, shade, 24, 1, true), material('#374151', 0.4, 0.2));
  (cone.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  cone.position.y = shade / 2;
  group.add(cone);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(Math.min(3, w * 0.15), 12, 8), glow('#fde68a'));
  bulb.position.y = shade * 0.3;
  group.add(bulb);
}

/** Ceiling fan: canopy, down rod, motor and four blades spanning the item's width. */
function createCeilingFan(group: THREE.Group, w: number, h: number) {
  const motor = Math.min(h * 0.3, w * 0.12);
  addDisc(group, material(WHITE), w * 0.08, h * 0.12, [0, h * 0.88, 0]);
  addDisc(group, material(GREY), Math.max(0.4, w * 0.012), h * 0.88 - motor, [0, motor, 0]);
  addDisc(group, material(WHITE), w * 0.1, motor, [0, 0, 0]);
  const blades = new THREE.Group();
  blades.position.y = motor * 0.4;
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, 0.6, w * 0.1), material('#a8a29e', 0.6));
    blade.position.x = w * 0.29;
    const arm = new THREE.Group();
    arm.rotation.y = (i * Math.PI) / 2;
    arm.add(blade);
    blades.add(arm);
  }
  group.add(blades);
}

/** Smoke detector: a flat white disc on the ceiling with a red indicator. */
function createSmokeDetector(group: THREE.Group, w: number, h: number) {
  const r = Math.min(w / 2, 6);
  addDisc(group, material(WHITE, 0.6), r, h * 0.8, [0, h * 0.2, 0]);
  addDisc(group, material('#e7e5e4', 0.6), r * 0.6, h * 0.2, [0, 0, 0]);
  const led = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.3, r * 0.06), 8, 6), glow('#ef4444'));
  led.position.set(r * 0.4, 0, 0);
  group.add(led);
}

/** Build the 3D body of an electrical symbol into `group`; false for any other catalog id. */
export function createElectricalSymbol(group: THREE.Group, catalogId: string, w: number, d: number, h: number): boolean {
  switch (catalogId) {
    case 'sym_outlet': createOutlet(group, w, d, h); break;
    case 'sym_switch': createSwitch(group, w, d, h); break;
    case 'sym_junction': createJunctionBox(group, w, d, h); break;
    case 'sym_panel': createFuseBox(group, w, d, h); break;
    case 'sym_ceiling_light': createCeilingLight(group, w, h); break;
    case 'sym_recessed_light': createRecessedLight(group, w, h); break;
    case 'sym_pendant': createPendant(group, w, h); break;
    case 'sym_ceiling_fan': createCeilingFan(group, w, h); break;
    case 'sym_smoke': createSmokeDetector(group, w, h); break;
    default: return false;
  }
  return true;
}
