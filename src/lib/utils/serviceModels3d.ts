import * as THREE from 'three';
import { gangCells } from './electricalModels';
import { drawSolarModule } from './solarModule';

/*
 * Heating, ventilation and network for DomusVox's building services: radiators, boilers, manifolds,
 * fans, units, sockets and network gear, as 3D models and plan icons. Each model stands on its own bottom (y = 0)
 * with its back to the wall at -Z; the elevation lifts the wall-hung ones to their usual height.
 */

type DrawFn = (ctx: CanvasRenderingContext2D, w: number, d: number, color: string) => void;

function createMaterial(color: string, roughness = 0.7, metalness = 0.1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function glowMaterial(color: string, intensity: number): THREE.MeshStandardMaterial {
  const m = createMaterial(color, 0.2, 0);
  m.emissive = new THREE.Color(color); m.emissiveIntensity = intensity;
  return m;
}

function addBox(group: THREE.Object3D, mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); group.add(m); return m;
}

/** A vertical pipe stub or rod along Y. */
function addRod(group: THREE.Object3D, mat: THREE.Material, r: number, len: number, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), mat); m.position.set(x, y + len / 2, z); group.add(m); return m;
}

/** A round part facing forward (+Z), e.g. a fan grille or a valve disc. */
function addDisc(group: THREE.Object3D, mat: THREE.Material, r: number, thick: number, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, thick, 24), mat); m.rotation.x = Math.PI / 2; m.position.set(x, y, z + thick / 2); group.add(m); return m;
}

/** Panel radiator: two profiled panels on wall brackets, a thermostat head at the top right. */
function createPanelRadiator(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const body = createMaterial(color || '#f1f5f9', 0.35, 0.2);
  const metal = createMaterial('#cbd5e1', 0.3, 0.6);
  const panel = Math.max(1, d * 0.22);
  const back = -d / 2 + d * 0.25;
  addBox(group, body, w, h * 0.92, panel, 0, h * 0.04, back + panel / 2);
  addBox(group, body, w, h * 0.92, panel, 0, h * 0.04, back + panel * 2.2);
  // Vertical profile lines on the front panel.
  const ribs = Math.max(4, Math.round(w / 5));
  for (let i = 1; i < ribs; i++) addBox(group, body, 0.4, h * 0.86, 0.4, -w / 2 + (i * w) / ribs, h * 0.07, back + panel * 2.7 + 0.2);
  addBox(group, body, w, 1, panel * 2.2, 0, h * 0.96, back + panel * 1.3); // top cover
  for (const x of [-w * 0.35, w * 0.35]) addBox(group, metal, 3, h * 0.5, d * 0.25, x, h * 0.25, -d / 2 + d * 0.125); // brackets
  const valve = Math.min(3, d * 0.3);
  addRod(group, metal, 0.9, 6, w / 2 - 3, h * 0.96, back + panel * 1.3);
  addRod(group, body, valve, 7, w / 2 - 3, h * 0.96 + 6, back + panel * 1.3); // thermostat head
  addRod(group, metal, 0.9, h * 0.2, w / 2 - 6, -h * 0.2, back + panel * 1.3); // connection to the floor
}

/** Towel radiator: two upright tubes with horizontal rails, gaps for towels. */
function createTowelRadiator(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const body = createMaterial(color || '#f1f5f9', 0.3, 0.3);
  const z = -d / 2 + d * 0.6, r = Math.max(1, Math.min(2.5, d * 0.2));
  for (const x of [-w / 2 + r, w / 2 - r]) addRod(group, body, r, h, x, 0, z);
  const rails = Math.max(6, Math.round(h / 7));
  for (let i = 0; i < rails; i++) {
    const y = 3 + (i * (h - 6)) / (rails - 1);
    if (i % 6 === 5) continue; // the towel gap
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, w - 2 * r, 10), body);
    rail.rotation.z = Math.PI / 2; rail.position.set(0, y, z); group.add(rail);
  }
  for (const y of [h * 0.15, h * 0.85]) for (const x of [-w / 2 + r, w / 2 - r]) addBox(group, body, 1.5, 1.5, d * 0.6, x, y, -d / 2 + d * 0.3);
}

/** Infrared heater: a thin, flat white panel with a slim frame. */
function createInfraredPanel(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const face = createMaterial(color || '#f8fafc', 0.6, 0.05);
  const frame = createMaterial('#94a3b8', 0.4, 0.5);
  addBox(group, frame, w, h, d * 0.6, 0, 0, -d / 2 + d * 0.3);
  addBox(group, face, w - 2, h - 2, d * 0.4, 0, 1, -d / 2 + d * 0.8);
}

/** Underfloor heating manifold: flow and return bars with numbered loop valves, in an open cabinet. */
function createManifold(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const cabinet = createMaterial(color || '#e5e7eb', 0.5, 0.3);
  const brass = createMaterial('#b45309', 0.35, 0.7);
  const blue = createMaterial('#2563eb', 0.4, 0.1), red = createMaterial('#dc2626', 0.4, 0.1);
  const back = -d / 2;
  addBox(group, cabinet, w, h, 1, 0, 0, back + 0.5); // back plate
  for (const x of [-w / 2 + 0.5, w / 2 - 0.5]) addBox(group, cabinet, 1, h, d, x, 0, 0); // sides
  addBox(group, cabinet, w, 1, d, 0, 0, 0); addBox(group, cabinet, w, 1, d, 0, h - 1, 0);
  const z = back + d * 0.55, r = Math.max(1, Math.min(1.8, d * 0.15));
  const loops = Math.max(2, Math.min(10, Math.floor((w - 14) / 6)));
  for (const [y, cap] of [[h * 0.68, red], [h * 0.42, blue]] as const) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w - 10, 12), brass);
    bar.rotation.z = Math.PI / 2; bar.position.set(0, y, z); group.add(bar);
    for (let i = 0; i < loops; i++) {
      const x = -w / 2 + 9 + (i * (w - 18)) / Math.max(1, loops - 1);
      addRod(group, cap, r * 0.8, 3, x, y + r, z); // valve cap
      addRod(group, brass, r * 0.5, y - 2, x, 2, z - r * 0.2); // loop pipe going down
    }
  }
}

/** Wall-hung gas boiler: white casing, a control strip and pipes underneath. */
function createWallBoiler(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const body = createMaterial(color || '#f8fafc', 0.45, 0.1);
  const strip = createMaterial('#334155', 0.4, 0.2), screen = glowMaterial('#38bdf8', 0.5);
  const metal = createMaterial('#94a3b8', 0.3, 0.6);
  addBox(group, body, w, h, d, 0, 0, 0);
  addBox(group, strip, w * 0.9, h * 0.12, 0.6, 0, h * 0.06, d / 2 + 0.3);
  addBox(group, screen, w * 0.2, h * 0.05, 0.3, -w * 0.2, h * 0.095, d / 2 + 0.6);
  for (let i = 0; i < 5; i++) addRod(group, metal, 1, 12, -w * 0.32 + (i * w * 0.64) / 4, -12, -d / 2 + d * 0.35);
  addRod(group, metal, Math.min(5, w * 0.12), 12, 0, h, -d / 2 + d * 0.55); // flue on top
}

/** Floor-standing boiler: a tall casing with a door and a flue at the back. */
function createFloorBoiler(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const body = createMaterial(color || '#e2e8f0', 0.5, 0.2);
  const strip = createMaterial('#334155', 0.4, 0.2);
  const metal = createMaterial('#94a3b8', 0.3, 0.6);
  addBox(group, body, w, h, d, 0, 0, 0);
  addBox(group, strip, w * 0.8, h * 0.08, 0.6, 0, h * 0.86, d / 2 + 0.3);
  addBox(group, body, w * 0.8, h * 0.7, 0.6, 0, h * 0.08, d / 2 + 0.3);
  const flue = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(8, w * 0.1), Math.min(8, w * 0.1), d * 0.5, 16), metal);
  flue.rotation.x = Math.PI / 2; flue.position.set(0, h * 0.85, -d / 2 - d * 0.2); group.add(flue);
}

/** Heat pump outdoor unit: a casing on feet with a large round fan grille in front. */
function createHeatPumpOutdoor(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const body = createMaterial(color || '#e5e7eb', 0.45, 0.2);
  const dark = createMaterial('#1f2937', 0.6, 0.2);
  const feet = Math.min(8, h * 0.1);
  for (const x of [-w * 0.4, w * 0.4]) addBox(group, dark, 6, feet, d, x, 0, 0);
  addBox(group, body, w, h - feet, d, 0, feet, 0);
  const r = Math.min((h - feet) * 0.4, w * 0.3);
  const fanX = -w / 2 + r + w * 0.08, fanY = feet + (h - feet) / 2;
  addDisc(group, dark, r, 0.8, fanX, fanY, d / 2);
  for (let i = -3; i <= 3; i++) addBox(group, body, r * 2 * Math.sqrt(1 - (i / 4) ** 2), 0.5, 0.6, fanX, fanY + (i * r) / 4 - 0.25, d / 2 + 0.8);
  addBox(group, dark, w * 0.2, (h - feet) * 0.5, 0.6, w / 2 - w * 0.16, feet + (h - feet) * 0.25, d / 2 + 0.3); // service panel
}

/** Decentral wall fan: a square cover with a round grille, the duct going into the wall. */
function createWallFan(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const body = createMaterial(color || '#f8fafc', 0.5, 0.05);
  const dark = createMaterial('#475569', 0.6, 0.1);
  addBox(group, body, w, h, d * 0.7, 0, 0, -d / 2 + d * 0.35);
  addDisc(group, dark, Math.min(w, h) * 0.32, 0.6, 0, h / 2, -d / 2 + d * 0.7);
  for (let i = -2; i <= 2; i++) addBox(group, body, Math.min(w, h) * 0.6, 0.6, 0.6, 0, h / 2 + (i * h) / 12 - 0.3, -d / 2 + d * 0.7 + 0.6);
}

/** Central ventilation unit with heat recovery: a casing with four duct stubs on top. */
function createVentilationUnit(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const body = createMaterial(color || '#f1f5f9', 0.5, 0.2);
  const duct = createMaterial('#cbd5e1', 0.35, 0.6);
  const strip = createMaterial('#334155', 0.4, 0.2);
  addBox(group, body, w, h, d, 0, 0, 0);
  addBox(group, strip, w * 0.3, h * 0.06, 0.6, -w * 0.25, h * 0.82, d / 2 + 0.3);
  const r = Math.min(8, w * 0.1, d * 0.15);
  for (const x of [-w * 0.3, -w * 0.1, w * 0.1, w * 0.3]) addRod(group, duct, r, 15, x, h, -d * 0.05);
}

/** Supply or extract air valve in the ceiling: a round disc with a centre cone. */
function createAirValve(group: THREE.Group, w: number, _d: number, h: number, color: string): void {
  const body = createMaterial(color || '#f8fafc', 0.4, 0.2);
  const r = w / 2;
  addRod(group, body, r, h * 0.3, 0, h * 0.7, 0); // collar at the ceiling
  addRod(group, body, r * 0.55, h * 0.7, 0, 0, 0); // valve cone
  addRod(group, body, r * 0.9, 0.6, 0, h * 0.4, 0);
}

/** Outside air grille: a square frame with louvres, on the outer wall. */
function createAirGrille(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const body = createMaterial(color || '#9ca3af', 0.5, 0.4);
  addBox(group, body, w, 1.5, d, 0, 0, 0); addBox(group, body, w, 1.5, d, 0, h - 1.5, 0);
  for (const x of [-w / 2 + 0.75, w / 2 - 0.75]) addBox(group, body, 1.5, h, d, x, 0, 0);
  const slats = Math.max(3, Math.round(h / 3));
  for (let i = 1; i < slats; i++) {
    const s = addBox(group, body, w - 3, 0.5, d * 0.9, 0, (i * h) / slats - 0.25, 0); s.rotation.x = -0.6;
  }
}

/** Wall socket (network or phone): a square frame with a small port opening. */
function createWallSocket(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const body = createMaterial(color || '#f8fafc', 0.4, 0.05);
  const dark = createMaterial('#1f2937', 0.6, 0.1);
  addBox(group, body, w, h, d, 0, 0, 0);
  // Two ports per gang of its frame (frameGangs.ts)
  const { cells, cw, chh } = gangCells(w, h);
  for (const [x, y] of cells) for (const side of [-1, 1]) addBox(group, dark, cw * 0.3, chh * 0.22, 0.3, x + side * cw * 0.18, y - chh * 0.18, d / 2 + 0.15);
}

/** Ceiling access point: a flat round puck with a status light, hanging from the ceiling. */
function createAccessPoint(group: THREE.Group, w: number, _d: number, h: number, color: string): void {
  const body = createMaterial(color || '#f8fafc', 0.35, 0.05);
  addRod(group, body, w / 2, h * 0.8, 0, 0, 0);
  addRod(group, body, w * 0.42, h * 0.2, 0, h * 0.8, 0);
  const led = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.08, w * 0.08, 0.2, 16), glowMaterial('#38bdf8', 0.9));
  led.position.set(0, -0.1, 0); group.add(led);
}

/** Upright router: a slim casing on a foot with two antennas and a row of status lights. */
function createRouter(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const body = createMaterial(color || '#e5e7eb', 0.4, 0.1);
  const red = createMaterial('#b91c1c', 0.5, 0.1);
  addBox(group, red, w * 0.8, h * 0.06, d * 1.6, 0, 0, 0); // foot
  addBox(group, body, w, h * 0.94, d, 0, h * 0.06, 0);
  for (let i = 0; i < 5; i++) {
    const led = new THREE.Mesh(new THREE.BoxGeometry(w * 0.06, 0.4, 0.2), glowMaterial('#22c55e', 0.8));
    led.position.set(-w * 0.3 + i * w * 0.12, h * 0.85, d / 2 + 0.1); group.add(led);
  }
}

/** Network switch: a flat box with a row of ports on the front. */
function createNetworkSwitch(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const body = createMaterial(color || '#475569', 0.45, 0.4);
  const dark = createMaterial('#0f172a', 0.6, 0.1);
  addBox(group, body, w, h, d, 0, 0, 0);
  const ports = Math.max(4, Math.min(24, Math.round(w / 2.4)));
  for (let i = 0; i < ports; i++) addBox(group, dark, w * 0.6 / ports, h * 0.5, 0.3, -w * 0.38 + (i + 0.5) * (w * 0.76) / ports, h * 0.25, d / 2 + 0.15);
}

/** Network storage: a dark box with two drive bays on the front. */
function createNas(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const body = createMaterial(color || '#1f2937', 0.5, 0.3);
  const bay = createMaterial('#374151', 0.4, 0.3);
  addBox(group, body, w, h, d, 0, 0, 0);
  for (const x of [-w * 0.2, w * 0.2]) addBox(group, bay, w * 0.36, h * 0.8, 0.4, x, h * 0.1, d / 2 + 0.2);
}

const MODELS: Record<string, (group: THREE.Group, w: number, d: number, h: number, color: string) => void> = {
  radiator: createPanelRadiator,
  towel_radiator: createTowelRadiator,
  infrared_panel: createInfraredPanel,
  underfloor_manifold: createManifold,
  gas_boiler: createWallBoiler,
  floor_boiler: createFloorBoiler,
  heat_pump_outdoor: createHeatPumpOutdoor,
  wall_fan: createWallFan,
  ventilation_unit: createVentilationUnit,
  air_valve: createAirValve,
  outside_air_grille: createAirGrille,
  network_socket: createWallSocket,
  phone_socket: createWallSocket,
  wifi_access_point: createAccessPoint,
  router: createRouter,
  network_switch: createNetworkSwitch,
  nas: createNas,
};

/** Builds the heating, ventilation or network model for a catalog id into the group; false for any other id. */
export function createServiceModel(catalogId: string, group: THREE.Group, w: number, d: number, h: number, color: string): boolean {
  const build = MODELS[catalogId];
  if (!build) return false;
  build(group, w, d, h, color);
  return true;
}

/** Radiator from above: a long body along the wall, with its ribs and the valve at one end. */
const drawRadiator: DrawFn = (ctx, w, d) => {
  ctx.fillRect(-w / 2, -d / 2, w, d); ctx.strokeRect(-w / 2, -d / 2, w, d);
  ctx.beginPath();
  const ribs = Math.max(4, Math.round(w / 6));
  for (let i = 1; i < ribs; i++) { const x = -w / 2 + (i * w) / ribs; ctx.moveTo(x, -d / 2); ctx.lineTo(x, d / 2); }
  ctx.stroke();
  ctx.beginPath(); ctx.arc(w / 2 - Math.min(3, w * 0.06), 0, Math.max(1, d * 0.35), 0, Math.PI * 2); ctx.stroke();
};
/** A box with a cross (installation symbol): boilers, manifolds, ventilation units. */
const drawServiceBox: DrawFn = (ctx, w, d) => {
  ctx.fillRect(-w / 2, -d / 2, w, d); ctx.strokeRect(-w / 2, -d / 2, w, d);
  ctx.beginPath(); ctx.moveTo(-w / 2, -d / 2); ctx.lineTo(w / 2, d / 2); ctx.moveTo(w / 2, -d / 2); ctx.lineTo(-w / 2, d / 2); ctx.stroke();
};
/** A fan from above: a box with a round grille. */
const drawFanBox: DrawFn = (ctx, w, d) => {
  ctx.fillRect(-w / 2, -d / 2, w, d); ctx.strokeRect(-w / 2, -d / 2, w, d);
  const r = Math.min(w, d) * 0.38;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke();
};
const drawRound: DrawFn = (ctx, w, d) => {
  ctx.beginPath(); ctx.ellipse(0, 0, w / 2, d / 2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, 0, w / 4, d / 4, 0, 0, Math.PI * 2); ctx.stroke();
};

/** Wall socket from above: a small box with a triangle pointing into the room (data outlet symbol). */
const drawSocket: DrawFn = (ctx, w, d) => {
  ctx.fillRect(-w / 2, -d / 2, w, d); ctx.strokeRect(-w / 2, -d / 2, w, d);
  ctx.beginPath(); ctx.moveTo(-w / 2, d / 2); ctx.lineTo(0, d / 2 + w * 0.6); ctx.lineTo(w / 2, d / 2); ctx.closePath(); ctx.fill(); ctx.stroke();
};

/** Plan icons of the heating, ventilation and network items. */
export const serviceIconDrawers: Record<string, DrawFn> = {
  radiator: drawRadiator, towel_radiator: drawRadiator, infrared_panel: drawRadiator, outside_air_grille: drawRadiator,
  underfloor_manifold: drawServiceBox, gas_boiler: drawServiceBox, floor_boiler: drawServiceBox, ventilation_unit: drawServiceBox,
  heat_pump_outdoor: drawFanBox, wall_fan: drawFanBox, air_valve: drawRound,
  solar_module: drawSolarModule,
  network_socket: drawSocket, phone_socket: drawSocket, wifi_access_point: drawRound, router: drawServiceBox, network_switch: drawServiceBox, nas: drawServiceBox,
};
