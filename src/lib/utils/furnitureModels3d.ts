import * as THREE from 'three';
import type { FurnitureDef } from './furnitureCatalog';
import { proceduralMountOffset } from './furnitureElevation';
import { createServiceModel } from './serviceModels3d';
import { createElectricalSymbol } from './electricalModels'; import { createSolarModule, SOLAR_MODULE_ID } from './solarModule';

// Helper to darken/lighten colors
function adjustColor(color: string, factor: number): number {
  const tempColor = new THREE.Color(color);
  tempColor.multiplyScalar(factor);
  return tempColor.getHex();
}

// Helper to create standard material
function createMaterial(color: string, roughness = 0.7, metalness = 0.1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
  });
}

// Helper to add shadow casting to all meshes in a group
function enableShadows(group: THREE.Group): void {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

export function createFurnitureModel(catalogId: string, def: FurnitureDef): THREE.Group {
  const group = new THREE.Group();
  const { width, depth, height, color } = def;
  const w = width;
  const d = depth; 
  const h = height;

  switch (catalogId) {
    case 'stairs': {
      // Scan/import preview; building stairs remain separately editable.
      const steps = 10;
      for (let i = 0; i < steps; i++) {
        const stepHeight = h * (i + 1) / steps;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, stepHeight, d / steps), createMaterial(color));
        mesh.position.set(0, stepHeight / 2, d / 2 - (i + 0.5) * d / steps);
        group.add(mesh);
      }
      break;
    }
    case 'sofa':
      createSofa(group, w, d, h, color);
      break;
    case 'loveseat':
      createLoveseat(group, w, d, h, color);
      break;
    case 'chair':
      createArmchair(group, w, d, h, color);
      break;
    case 'coffee_table':
      createCoffeeTable(group, w, d, h, color);
      break;
    case 'tv_stand':
      createTVStand(group, w, d, h, color);
      break;
    case 'bookshelf':
      createBookshelf(group, w, d, h, color);
      break;
    case 'side_table':
      createSideTable(group, w, d, h, color);
      break;
    case 'bed_queen':
      createBed(group, w, d, h, color, 'queen');
      break;
    case 'bed_twin':
      createBed(group, w, d, h, color, 'twin');
      break;
    case 'nightstand':
      createNightstand(group, w, d, h, color);
      break;
    case 'dresser':
      createDresser(group, w, d, h, color);
      break;
    case 'wardrobe':
      createWardrobe(group, w, d, h, color);
      break;
    case 'stove':
      createStove(group, w, d, h, color);
      break;
    case 'fridge':
      createFridge(group, w, d, h, color);
      break;
    case 'sink_k':
      createKitchenSink(group, w, d, h, color);
      break;
    case 'counter':
      createCounter(group, w, d, h, color);
      break;
    case 'dishwasher':
      createDishwasher(group, w, d, h, color);
      break;
    case 'oven':
      createOven(group, w, d, h, color);
      break;
    case 'toilet':
      createToilet(group, w, d, h, color);
      break;
    case 'bathtub':
      createBathtub(group, w, d, h, color);
      break;
    case 'shower':
      createShower(group, w, d, h, color);
      break;
    case 'sink_b':
      createBathroomSink(group, w, d, h, color);
      break;
    case 'washer_dryer':
    case 'washer':
    case 'dryer':
      createWasherDryer(group, w, d, h, color);
      break;
    case 'desk':
      createDesk(group, w, d, h, color);
      break;
    case 'office_chair':
      createOfficeChair(group, w, d, h, color);
      break;
    case 'dining_table':
      createDiningTable(group, w, d, h, color);
      break;
    case 'dining_chair':
      createDiningChair(group, w, d, h, color);
      break;
    case 'fireplace':
      createFireplace(group, w, d, h, color);
      break;
    case 'television':
      createTelevision(group, w, d, h, color);
      break;
    case 'storage':
      createStorage(group, w, d, h, color);
      break;
    case 'table':
      createGenericTable(group, w, d, h, color);
      break;
    // Decor
    case 'rug':
    case 'runner_rug':
      createRug(group, w, d, h, color);
      break;
    case 'round_rug':
      createRoundRug(group, w, d, h, color);
      break;
    case 'potted_plant':
      createPottedPlant(group, w, d, h, color);
      break;
    case 'floor_plant':
      createFloorPlant(group, w, d, h, color);
      break;
    case 'hanging_plant':
      createHangingPlant(group, w, d, h, color);
      break;
    case 'curtain':
    case 'sheer_curtain':
      createCurtain(group, w, d, h, color, catalogId === 'sheer_curtain');
      break;
    case 'wall_art':
      createWallArt(group, w, d, h, color);
      break;
    case 'mirror':
      createMirror(group, w, d, h, color);
      break;
    case 'clock':
      createClock(group, w, d, h, color);
      break;
    // Lighting
    case 'ceiling_light':
      createCeilingLight(group, w, d, h, color);
      break;
    case 'chandelier':
      createChandelier(group, w, d, h, color);
      break;
    case 'recessed_light':
      createRecessedLight(group, w, d, h, color);
      break;
    case 'floor_lamp':
      createFloorLamp(group, w, d, h, color);
      break;
    case 'table_lamp':
      createTableLamp(group, w, d, h, color);
      break;
    case 'wall_sconce':
      createWallSconce(group, w, d, h, color);
      break;
    case 'pendant_light':
      createPendantLight(group, w, d, h, color);
      break;
    // Outdoor furniture
    case 'bench_outdoor':
      createBenchOutdoor(group, w, d, h, color);
      break;
    case 'picnic_table':
      createPicnicTable(group, w, d, h, color);
      break;
    case 'patio_table':
      createPatioTable(group, w, d, h, color);
      break;
    case 'patio_chair':
      createPatioChair(group, w, d, h, color);
      break;
    case 'umbrella':
      createUmbrella(group, w, d, h, color);
      break;
    case 'bbq_grill':
      createBBQGrill(group, w, d, h, color);
      break;
    case 'pergola':
      createPergola(group, w, d, h, color);
      break;
    case 'gazebo':
      createGazebo(group, w, d, h, color);
      break;
    case 'picket_fence':
      createPicketFence(group, w, d, h, color);
      break;
    case 'metal_fence':
      createMetalFence(group, w, d, h, color);
      break;
    case 'hearth_plate': createHearthPlate(group, w, d, h); break; case 'security_camera': createSecurityCamera(group, w, d, h, color); break;
    case 'hedge_row': createHedge(group, w, d, h, color); break;
    case 'flower_bed': createFlowerBed(group, w, d, h); break;
    case 'boulder': createBoulder(group, w, d, h, color); break;
    case 'raised_garden_bed': createPlankFrameBed(group, w, d, h, color, true); break;
    case 'sandbox': createPlankFrameBed(group, w, d, h, '#a0703c', false); break;
    case 'pool_ladder': createPoolLadder(group, w, d, h); break;
    case 'pool_lounge': createPoolLounger(group, w, d, h, color); break;
    case 'compost_bin': createCompostBin(group, w, d, h, color); break;
    case 'rain_barrel': createRainBarrel(group, w, d, h, color); break;
    case 'downpipe': createDownpipe(group, w, d, h, color); break;
    case 'bird_bath': createBirdBath(group, w, d, h, color); break;
    case 'statue': createStatue(group, w, d, h, color); break;
    case 'mailbox': createMailbox(group, w, d, h, color); break;
    case 'wall_sconce_outdoor': createOutdoorWallLantern(group, w, d, h, color); break;
    case 'spot_light_outdoor': createGroundSpot(group, w, d, h, color); break;
    case 'solar_path_light': createSolarPathLight(group, w, d, h, color); break;
    case 'flood_light': createFloodLight(group, w, d, h, color); break;
    case 'string_lights': createStringLights(group, w, d, h, color); break;
    case 'garage_door_single':
    case 'garage_door_double':
      createGarageDoor(group, w, d, h, color);
      break;
    case 'workbench':
      createWorkbench(group, w, d, h, color);
      break;
    case 'tool_cabinet':
      createToolCabinet(group, w, d, h, color);
      break;
    case 'bike':
      createBicycle(group, w, d, h, color);
      break;
    case 'motorcycle':
      createCruiser(group, w, d, h, color);
      break;
    case 'bar_stool_back':
      createBarStoolWithBack(group, w, d, h, color);
      break;
    case 'metal_gate':
      createMetalGate(group, w, d, h, color, 1);
      break;
    case 'metal_gate_drive':
      createMetalGate(group, w, d, h, color, 2);
      break;
    case 'lounger':
      createLounger(group, w, d, h, color);
      break;
    case 'shed':
    case 'garden_shed':
      createGardenShed(group, w, d, h, color);
      break;
    case 'planter_box':
      createPlanterBox(group, w, d, h, color);
      break;
    case 'raised_bed':
      createRaisedBed(group, w, d, h, color);
      break;
    case 'deck_patio':
      createDeckPatio(group, w, d, h, color);
      break;
    // Pool & Spa
    case 'pool_rectangular':
    case 'pool_round':
    case 'pool_lshaped':
    case 'pool_kidney':
      createPool(group, w, d, h, color, catalogId);
      break;
    case 'hot_tub':
      createHotTub(group, w, d, h, color);
      break;
    case 'diving_board':
      createDivingBoard(group, w, d, h);
      break;
    // Garage
    case 'car_sedan':
    case 'car_suv':
      createCar(group, w, d, h, color);
      break;
    // Paths & Lawns
    case 'lawn_rect':
    case 'lawn_square':
    case 'lawn_large':
      createLawn(group, w, d, h, color);
      break;
    case 'path_straight':
    case 'path_wide':
    case 'driveway':
      createPath(group, w, d, h, color);
      break;
    case 'patio_stone':
    case 'gravel_area':
      createFlatSurface(group, w, d, h, color);
      break;
    // Outdoor Lighting
    case 'lamp_post':
    case 'lamp_post_double':
      createLampPost(group, w, d, h, color, catalogId === 'lamp_post_double');
      break;
    case 'bollard_light':
      createBollardLight(group, w, d, h, color);
      break;
    // Garden Structures
    case 'greenhouse':
    case 'greenhouse_small':
      createGreenhouse(group, w, d, h);
      break;
    case 'fountain':
      createFountain(group, w, d, h, color);
      break;
    case 'arbor':
    case 'trellis':
      createArbor(group, w, d, h, color);
      break;
    default:
      if (createServiceModel(catalogId, group, w, d, h, color) || createElectricalSymbol(group, catalogId, w, d, h)) break; // services, electrical symbols
      if (catalogId === SOLAR_MODULE_ID) { createSolarModule(group, w, d, h, def.tilt ?? 0, def.onStand ?? true); break; } // builds its stand for the tilt
      const geometry = new THREE.BoxGeometry(w, h, d);
      const material = createMaterial(color);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.y = h / 2;
      group.add(mesh);
      break;
  }

  // Every model starts at the floor; wall and ceiling items are lifted by their elevation.
  const mount = proceduralMountOffset(catalogId, h);
  if (mount) for (const child of group.children) child.position.y -= mount;

  enableShadows(group);
  return group;
}

// Living Room furniture
function createSofa(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const baseColor = createMaterial(color);
  const darkColor = createMaterial(color, 0.7, 0.1);
  darkColor.color.multiplyScalar(0.9);

  // Main seat base
  const seatGeo = new THREE.BoxGeometry(w * 0.9, h * 0.5, d * 0.7);
  const seatMesh = new THREE.Mesh(seatGeo, baseColor);
  seatMesh.position.set(0, h * 0.25, d * 0.05);
  group.add(seatMesh);

  // Back cushions (3 bumps) — at negative Z (back/top in 2D)
  const cushionWidth = w * 0.25;
  for (let i = 0; i < 3; i++) {
    const cushionGeo = new THREE.BoxGeometry(cushionWidth, h * 0.6, d * 0.25);
    const cushionMesh = new THREE.Mesh(cushionGeo, baseColor);
    cushionMesh.position.set(-w * 0.3 + i * cushionWidth, h * 0.55, -d * 0.3);
    group.add(cushionMesh);
  }

  // Left armrest
  const armGeo = new THREE.BoxGeometry(w * 0.15, h * 0.8, d * 0.8);
  const leftArm = new THREE.Mesh(armGeo, darkColor);
  leftArm.position.set(-w * 0.425, h * 0.4, 0);
  group.add(leftArm);

  // Right armrest
  const rightArm = new THREE.Mesh(armGeo, darkColor);
  rightArm.position.set(w * 0.425, h * 0.4, 0);
  group.add(rightArm);
}

function createLoveseat(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const baseColor = createMaterial(color);
  const darkColor = createMaterial(color, 0.7, 0.1);
  darkColor.color.multiplyScalar(0.9);

  // Main seat base
  const seatGeo = new THREE.BoxGeometry(w * 0.9, h * 0.5, d * 0.7);
  const seatMesh = new THREE.Mesh(seatGeo, baseColor);
  seatMesh.position.set(0, h * 0.25, d * 0.05);
  group.add(seatMesh);

  // Back cushions (2 bumps for loveseat) — at negative Z (back/top in 2D)
  const cushionWidth = w * 0.35;
  for (let i = 0; i < 2; i++) {
    const cushionGeo = new THREE.BoxGeometry(cushionWidth, h * 0.6, d * 0.25);
    const cushionMesh = new THREE.Mesh(cushionGeo, baseColor);
    cushionMesh.position.set(-w * 0.175 + i * cushionWidth, h * 0.55, -d * 0.3);
    group.add(cushionMesh);
  }

  // Armrests
  const armGeo = new THREE.BoxGeometry(w * 0.15, h * 0.8, d * 0.8);
  const leftArm = new THREE.Mesh(armGeo, darkColor);
  leftArm.position.set(-w * 0.425, h * 0.4, 0);
  group.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, darkColor);
  rightArm.position.set(w * 0.425, h * 0.4, 0);
  group.add(rightArm);
}

function createArmchair(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const baseColor = createMaterial(color);
  const darkColor = createMaterial(color, 0.7, 0.1);
  darkColor.color.multiplyScalar(0.9);

  // Seat
  const seatGeo = new THREE.BoxGeometry(w * 0.7, h * 0.4, d * 0.7);
  const seatMesh = new THREE.Mesh(seatGeo, baseColor);
  seatMesh.position.set(0, h * 0.2, d * 0.05);
  group.add(seatMesh);

  // Back — at negative Z (back/top in 2D)
  const backGeo = new THREE.BoxGeometry(w * 0.7, h * 0.6, d * 0.15);
  const backMesh = new THREE.Mesh(backGeo, baseColor);
  backMesh.position.set(0, h * 0.5, -d * 0.35);
  group.add(backMesh);

  // Armrests
  const armGeo = new THREE.BoxGeometry(w * 0.2, h * 0.5, d * 0.6);
  const leftArm = new THREE.Mesh(armGeo, darkColor);
  leftArm.position.set(-w * 0.35, h * 0.35, 0);
  group.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, darkColor);
  rightArm.position.set(w * 0.35, h * 0.35, 0);
  group.add(rightArm);
}

function createCoffeeTable(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const topColor = createMaterial(color);
  const legColor = createMaterial(color, 0.7, 0.1);
  legColor.color.multiplyScalar(0.8);

  // Table top
  const topGeo = new THREE.BoxGeometry(w, h * 0.2, d);
  const topMesh = new THREE.Mesh(topGeo, topColor);
  topMesh.position.set(0, h * 0.9, 0);
  group.add(topMesh);

  // 4 legs
  const legGeo = new THREE.BoxGeometry(w * 0.05, h * 0.8, d * 0.05);
  const positions = [
    [-w * 0.4, h * 0.4, -d * 0.4],
    [w * 0.4, h * 0.4, -d * 0.4],
    [-w * 0.4, h * 0.4, d * 0.4],
    [w * 0.4, h * 0.4, d * 0.4]
  ];

  positions.forEach(pos => {
    const leg = new THREE.Mesh(legGeo, legColor);
    leg.position.set(pos[0], pos[1], pos[2]);
    group.add(leg);
  });
}

function createTVStand(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const cabinetColor = createMaterial(color);
  const screenColor = createMaterial('#1a1a1a', 0.1, 0.8);

  // Cabinet base
  const cabinetGeo = new THREE.BoxGeometry(w, h * 0.8, d);
  const cabinetMesh = new THREE.Mesh(cabinetGeo, cabinetColor);
  cabinetMesh.position.set(0, h * 0.4, 0);
  group.add(cabinetMesh);

  // TV screen on top
  const screenGeo = new THREE.BoxGeometry(w * 0.7, h * 0.8, d * 0.05);
  const screenMesh = new THREE.Mesh(screenGeo, screenColor);
  screenMesh.position.set(0, h * 1.2, -d * 0.1);
  group.add(screenMesh);
}

function createBookshelf(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const shelfColor = createMaterial(color);
  const darkColor = createMaterial(color, 0.7, 0.1);
  darkColor.color.multiplyScalar(0.9);

  // Main frame
  const frameGeo = new THREE.BoxGeometry(w, h, d);
  const frameMesh = new THREE.Mesh(frameGeo, shelfColor);
  frameMesh.position.set(0, h / 2, 0);
  group.add(frameMesh);

  // 5 horizontal shelves
  const shelfThickness = h * 0.05;
  for (let i = 0; i < 5; i++) {
    const shelfGeo = new THREE.BoxGeometry(w * 0.95, shelfThickness, d * 0.9);
    const shelf = new THREE.Mesh(shelfGeo, darkColor);
    shelf.position.set(0, (i + 0.5) * (h / 5), 0);
    group.add(shelf);
  }
}

function createSideTable(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const topColor = createMaterial(color);
  const legColor = createMaterial(color, 0.7, 0.1);
  legColor.color.multiplyScalar(0.8);

  // Table top (round)
  const topGeo = new THREE.CylinderGeometry(Math.min(w, d) / 2, Math.min(w, d) / 2, h * 0.15);
  const topMesh = new THREE.Mesh(topGeo, topColor);
  topMesh.position.set(0, h * 0.925, 0);
  group.add(topMesh);

  // Central leg
  const legGeo = new THREE.CylinderGeometry(w * 0.05, w * 0.05, h * 0.85);
  const legMesh = new THREE.Mesh(legGeo, legColor);
  legMesh.position.set(0, h * 0.425, 0);
  group.add(legMesh);
}

// Bedroom furniture
function createBed(group: THREE.Group, w: number, d: number, h: number, color: string, type: 'queen' | 'twin'): void {
  const mattressColor = createMaterial(color);
  const headboardColor = createMaterial(color, 0.7, 0.1);
  headboardColor.color.multiplyScalar(0.8);
  const pillowColor = createMaterial('#ffffff', 0.9, 0.0);

  // Mattress
  const mattressGeo = new THREE.BoxGeometry(w, h, d);
  const mattressMesh = new THREE.Mesh(mattressGeo, mattressColor);
  mattressMesh.position.set(0, h / 2, 0);
  group.add(mattressMesh);

  // Headboard — at negative Z (top/back in 2D)
  const headboardGeo = new THREE.BoxGeometry(w, h * 1.8, d * 0.1);
  const headboardMesh = new THREE.Mesh(headboardGeo, headboardColor);
  headboardMesh.position.set(0, h * 0.9, -d * 0.45);
  group.add(headboardMesh);

  // Pillows — near headboard (negative Z)
  const pillowCount = type === 'queen' ? 2 : 1;
  const pillowWidth = w / (pillowCount + 1);
  for (let i = 0; i < pillowCount; i++) {
    const pillowGeo = new THREE.BoxGeometry(pillowWidth * 0.8, h * 0.4, d * 0.3);
    const pillowMesh = new THREE.Mesh(pillowGeo, pillowColor);
    const xOffset = pillowCount === 1 ? 0 : (i - 0.5) * pillowWidth;
    pillowMesh.position.set(xOffset, h * 0.7, -d * 0.25);
    group.add(pillowMesh);
  }
}

function createNightstand(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const bodyColor = createMaterial(color);
  const drawerColor = createMaterial(color, 0.7, 0.1);
  drawerColor.color.multiplyScalar(0.9);

  // Main body
  const bodyGeo = new THREE.BoxGeometry(w, h, d);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyColor);
  bodyMesh.position.set(0, h / 2, 0);
  group.add(bodyMesh);

  // Drawer line
  const drawerGeo = new THREE.BoxGeometry(w * 0.9, h * 0.05, d * 0.02);
  const drawerMesh = new THREE.Mesh(drawerGeo, drawerColor);
  drawerMesh.position.set(0, h * 0.7, d * 0.5);
  group.add(drawerMesh);

  // Drawer handle
  const handleGeo = new THREE.BoxGeometry(w * 0.1, h * 0.03, d * 0.02);
  const handleMesh = new THREE.Mesh(handleGeo, drawerColor);
  handleMesh.position.set(0, h * 0.7, d * 0.51);
  group.add(handleMesh);
}

function createDresser(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const bodyColor = createMaterial(color);
  const drawerColor = createMaterial(color, 0.7, 0.1);
  drawerColor.color.multiplyScalar(0.9);

  // Main body
  const bodyGeo = new THREE.BoxGeometry(w, h, d);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyColor);
  bodyMesh.position.set(0, h / 2, 0);
  group.add(bodyMesh);

  // 4 drawer lines
  for (let i = 0; i < 4; i++) {
    const drawerY = h * (0.2 + i * 0.2);
    const drawerGeo = new THREE.BoxGeometry(w * 0.9, h * 0.03, d * 0.02);
    const drawerMesh = new THREE.Mesh(drawerGeo, drawerColor);
    drawerMesh.position.set(0, drawerY, d * 0.5);
    group.add(drawerMesh);

    // Handle
    const handleGeo = new THREE.BoxGeometry(w * 0.1, h * 0.02, d * 0.02);
    const handleMesh = new THREE.Mesh(handleGeo, drawerColor);
    handleMesh.position.set(0, drawerY, d * 0.51);
    group.add(handleMesh);
  }
}

function createWardrobe(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const bodyColor = createMaterial(color);
  const doorColor = createMaterial(color, 0.7, 0.1);
  doorColor.color.multiplyScalar(0.95);

  // Main body
  const bodyGeo = new THREE.BoxGeometry(w, h, d);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyColor);
  bodyMesh.position.set(0, h / 2, 0);
  group.add(bodyMesh);

  // Vertical split line (2 doors)
  const splitGeo = new THREE.BoxGeometry(w * 0.02, h * 0.9, d * 0.02);
  const splitMesh = new THREE.Mesh(splitGeo, doorColor);
  splitMesh.position.set(0, h / 2, d * 0.5);
  group.add(splitMesh);

  // Door knobs
  const knobGeo = new THREE.SphereGeometry(w * 0.02);
  const knobMaterial = createMaterial('#333333', 0.3, 0.8);
  
  const leftKnob = new THREE.Mesh(knobGeo, knobMaterial);
  leftKnob.position.set(-w * 0.3, h * 0.6, d * 0.52);
  group.add(leftKnob);

  const rightKnob = new THREE.Mesh(knobGeo, knobMaterial);
  rightKnob.position.set(w * 0.3, h * 0.6, d * 0.52);
  group.add(rightKnob);
}

// Kitchen furniture
function createStove(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const bodyColor = createMaterial(color, 0.5, 0.3);
  const burnerColor = createMaterial('#1a1a1a', 0.3, 0.7);

  // Main body
  const bodyGeo = new THREE.BoxGeometry(w, h, d);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyColor);
  bodyMesh.position.set(0, h / 2, 0);
  group.add(bodyMesh);

  // 4 burners on top
  const burnerRadius = Math.min(w, d) * 0.12;
  const burnerGeo = new THREE.CylinderGeometry(burnerRadius, burnerRadius, h * 0.02);
  
  const positions = [
    [-w * 0.25, h, -d * 0.25],
    [w * 0.25, h, -d * 0.25],
    [-w * 0.25, h, d * 0.25],
    [w * 0.25, h, d * 0.25]
  ];

  positions.forEach(pos => {
    const burner = new THREE.Mesh(burnerGeo, burnerColor);
    burner.position.set(pos[0], pos[1], pos[2]);
    group.add(burner);
  });
}

function createFridge(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const bodyColor = createMaterial(color, 0.4, 0.3);
  const handleColor = createMaterial('#333333', 0.3, 0.8);

  // Main body
  const bodyGeo = new THREE.BoxGeometry(w, h, d);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyColor);
  bodyMesh.position.set(0, h / 2, 0);
  group.add(bodyMesh);

  // Horizontal line splitting upper/lower
  const splitGeo = new THREE.BoxGeometry(w * 0.95, h * 0.02, d * 0.02);
  const splitMesh = new THREE.Mesh(splitGeo, handleColor);
  splitMesh.position.set(0, h * 0.7, d * 0.5);
  group.add(splitMesh);

  // Handle
  const handleGeo = new THREE.BoxGeometry(w * 0.05, h * 0.15, d * 0.03);
  const handleMesh = new THREE.Mesh(handleGeo, handleColor);
  handleMesh.position.set(w * 0.4, h * 0.8, d * 0.52);
  group.add(handleMesh);
}

function createKitchenSink(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const counterColor = createMaterial(color, 0.6, 0.2);
  const basinColor = createMaterial('#e5e7eb', 0.2, 0.7);

  // Counter base
  const counterGeo = new THREE.BoxGeometry(w, h, d);
  const counterMesh = new THREE.Mesh(counterGeo, counterColor);
  counterMesh.position.set(0, h / 2, 0);
  group.add(counterMesh);

  // Basin (oval/elliptical)
  const basinGeo = new THREE.CylinderGeometry(w * 0.3, w * 0.3, h * 0.2, 8);
  basinGeo.scale(1, 1, 0.7); // Make it more oval
  const basinMesh = new THREE.Mesh(basinGeo, basinColor);
  basinMesh.position.set(0, h * 0.8, 0);
  group.add(basinMesh);
}

function createCounter(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const bodyColor = createMaterial(color);
  const topColor = createMaterial(color, 0.5, 0.2);
  topColor.color.multiplyScalar(1.1);

  // Main body
  const bodyGeo = new THREE.BoxGeometry(w, h * 0.9, d);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyColor);
  bodyMesh.position.set(0, h * 0.45, 0);
  group.add(bodyMesh);

  // Top surface
  const topGeo = new THREE.BoxGeometry(w, h * 0.1, d);
  const topMesh = new THREE.Mesh(topGeo, topColor);
  topMesh.position.set(0, h * 0.95, 0);
  group.add(topMesh);
}

function createDishwasher(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const bodyColor = createMaterial(color, 0.4, 0.3);
  const handleColor = createMaterial('#333333', 0.3, 0.8);

  // Main body
  const bodyGeo = new THREE.BoxGeometry(w, h, d);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyColor);
  bodyMesh.position.set(0, h / 2, 0);
  group.add(bodyMesh);

  // Horizontal handle line
  const handleGeo = new THREE.BoxGeometry(w * 0.8, h * 0.03, d * 0.02);
  const handleMesh = new THREE.Mesh(handleGeo, handleColor);
  handleMesh.position.set(0, h * 0.8, d * 0.51);
  group.add(handleMesh);
}

// Bathroom furniture
function createToilet(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const toiletColor = createMaterial('#f8fafc', 0.2, 0.1);

  // Bowl (elliptical)
  const bowlGeo = new THREE.CylinderGeometry(w * 0.4, w * 0.35, h, 12);
  bowlGeo.scale(1, 1, 1.3); // Make it more oval
  const bowlMesh = new THREE.Mesh(bowlGeo, toiletColor);
  bowlMesh.position.set(0, h / 2, 0);
  group.add(bowlMesh);

  // Tank behind — at negative Z (back in 2D)
  const tankGeo = new THREE.BoxGeometry(w * 0.7, h * 1.8, d * 0.25);
  const tankMesh = new THREE.Mesh(tankGeo, toiletColor);
  tankMesh.position.set(0, h * 0.9, -d * 0.35);
  group.add(tankMesh);

  // Seat rim
  const seatGeo = new THREE.TorusGeometry(w * 0.35, w * 0.05, 8, 16);
  const seatMesh = new THREE.Mesh(seatGeo, toiletColor);
  seatMesh.position.set(0, h * 0.9, 0);
  seatMesh.rotation.x = -Math.PI / 2;
  group.add(seatMesh);
}

function createBathtub(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const tubColor = createMaterial('#f8fafc', 0.2, 0.1);

  // Outer shell
  const outerGeo = new THREE.BoxGeometry(w, h, d);
  const outerMesh = new THREE.Mesh(outerGeo, tubColor);
  outerMesh.position.set(0, h / 2, 0);
  group.add(outerMesh);

  // Inner hollow (smaller and lower)
  const innerColor = createMaterial('#e2e8f0', 0.3, 0.1);
  const innerGeo = new THREE.BoxGeometry(w * 0.85, h * 0.6, d * 0.85);
  const innerMesh = new THREE.Mesh(innerGeo, innerColor);
  innerMesh.position.set(0, h * 0.3, 0);
  group.add(innerMesh);
}

function createShower(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const glassColor = createMaterial('#bfdbfe', 0.1, 0.0);
  glassColor.transparent = true;
  glassColor.opacity = 0.3;

  const frameColor = createMaterial('#64748b', 0.5, 0.8);

  // Glass panels (corner enclosure)
  const panel1Geo = new THREE.BoxGeometry(w, h * 0.9, d * 0.05);
  const panel1 = new THREE.Mesh(panel1Geo, glassColor);
  panel1.position.set(0, h * 0.45, -d * 0.475);
  group.add(panel1);

  const panel2Geo = new THREE.BoxGeometry(w * 0.05, h * 0.9, d);
  const panel2 = new THREE.Mesh(panel2Geo, glassColor);
  panel2.position.set(-w * 0.475, h * 0.45, 0);
  group.add(panel2);

  // Shower head
  const headGeo = new THREE.CylinderGeometry(w * 0.05, w * 0.05, h * 0.02);
  const headMesh = new THREE.Mesh(headGeo, frameColor);
  headMesh.position.set(-w * 0.3, h * 0.85, -d * 0.3);
  group.add(headMesh);
}

function createBathroomSink(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const sinkColor = createMaterial('#f8fafc', 0.2, 0.1);

  // Pedestal
  const pedestalGeo = new THREE.CylinderGeometry(w * 0.3, w * 0.35, h * 0.8);
  const pedestalMesh = new THREE.Mesh(pedestalGeo, sinkColor);
  pedestalMesh.position.set(0, h * 0.4, 0);
  group.add(pedestalMesh);

  // Basin on top
  const basinGeo = new THREE.CylinderGeometry(w * 0.4, w * 0.35, h * 0.15);
  const basinMesh = new THREE.Mesh(basinGeo, sinkColor);
  basinMesh.position.set(0, h * 0.875, 0);
  group.add(basinMesh);
}

// Office furniture
function createDesk(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const topColor = createMaterial(color);
  const legColor = createMaterial(color, 0.7, 0.1);
  legColor.color.multiplyScalar(0.8);

  // Desktop
  const topGeo = new THREE.BoxGeometry(w, h * 0.1, d);
  const topMesh = new THREE.Mesh(topGeo, topColor);
  topMesh.position.set(0, h * 0.95, 0);
  group.add(topMesh);

  // 4 legs
  const legGeo = new THREE.BoxGeometry(w * 0.04, h * 0.9, d * 0.04);
  const positions = [
    [-w * 0.45, h * 0.45, -d * 0.45],
    [w * 0.45, h * 0.45, -d * 0.45],
    [-w * 0.45, h * 0.45, d * 0.45],
    [w * 0.45, h * 0.45, d * 0.45]
  ];

  positions.forEach(pos => {
    const leg = new THREE.Mesh(legGeo, legColor);
    leg.position.set(pos[0], pos[1], pos[2]);
    group.add(leg);
  });
}

function createOfficeChair(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const seatColor = createMaterial(color);
  const baseColor = createMaterial('#333333', 0.5, 0.8);

  // Seat
  const seatGeo = new THREE.CylinderGeometry(w * 0.4, w * 0.4, h * 0.1);
  const seatMesh = new THREE.Mesh(seatGeo, seatColor);
  seatMesh.position.set(0, h * 0.5, 0);
  group.add(seatMesh);

  // Backrest — at negative Z (back in 2D)
  const backGeo = new THREE.BoxGeometry(w * 0.7, h * 0.4, d * 0.1);
  const backMesh = new THREE.Mesh(backGeo, seatColor);
  backMesh.position.set(0, h * 0.7, -d * 0.35);
  group.add(backMesh);

  // Central pedestal
  const pedestalGeo = new THREE.CylinderGeometry(w * 0.05, w * 0.05, h * 0.4);
  const pedestalMesh = new THREE.Mesh(pedestalGeo, baseColor);
  pedestalMesh.position.set(0, h * 0.2, 0);
  group.add(pedestalMesh);

  // Base (simplified as cylinder)
  const baseGeo = new THREE.CylinderGeometry(w * 0.35, w * 0.35, h * 0.05);
  const baseMesh = new THREE.Mesh(baseGeo, baseColor);
  baseMesh.position.set(0, h * 0.025, 0);
  group.add(baseMesh);
}

// Dining furniture
function createDiningTable(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const topColor = createMaterial(color);
  const legColor = createMaterial(color, 0.7, 0.1);
  legColor.color.multiplyScalar(0.8);

  // Table top
  const topGeo = new THREE.BoxGeometry(w, h * 0.1, d);
  const topMesh = new THREE.Mesh(topGeo, topColor);
  topMesh.position.set(0, h * 0.95, 0);
  group.add(topMesh);

  // 4 legs
  const legGeo = new THREE.BoxGeometry(w * 0.05, h * 0.9, d * 0.05);
  const positions = [
    [-w * 0.4, h * 0.45, -d * 0.35],
    [w * 0.4, h * 0.45, -d * 0.35],
    [-w * 0.4, h * 0.45, d * 0.35],
    [w * 0.4, h * 0.45, d * 0.35]
  ];

  positions.forEach(pos => {
    const leg = new THREE.Mesh(legGeo, legColor);
    leg.position.set(pos[0], pos[1], pos[2]);
    group.add(leg);
  });
}

function createDiningChair(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const seatColor = createMaterial(color);
  const legColor = createMaterial(color, 0.7, 0.1);
  legColor.color.multiplyScalar(0.8);

  const seatGeo = new THREE.BoxGeometry(w * 0.9, h * 0.1, d * 0.9);
  const seatMesh = new THREE.Mesh(seatGeo, seatColor);
  seatMesh.position.set(0, h * 0.5, 0);
  group.add(seatMesh);

  const backGeo = new THREE.BoxGeometry(w * 0.9, h * 0.4, d * 0.1);
  const backMesh = new THREE.Mesh(backGeo, seatColor);
  backMesh.position.set(0, h * 0.7, -d * 0.4);
  group.add(backMesh);

  const legGeo = new THREE.BoxGeometry(w * 0.05, h * 0.5, d * 0.05);
  const positions = [
    [-w * 0.35, h * 0.25, -d * 0.35],
    [w * 0.35, h * 0.25, -d * 0.35],
    [-w * 0.35, h * 0.25, d * 0.35],
    [w * 0.35, h * 0.25, d * 0.35]
  ];
  positions.forEach(pos => {
    const leg = new THREE.Mesh(legGeo, legColor);
    leg.position.set(pos[0], pos[1], pos[2]);
    group.add(leg);
  });
}

// RoomPlan-specific furniture
function createOven(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const bodyColor = createMaterial(color, 0.5, 0.3);
  const glassColor = createMaterial('#1a1a1a', 0.1, 0.5);
  glassColor.transparent = true;
  glassColor.opacity = 0.7;

  const bodyGeo = new THREE.BoxGeometry(w, h, d);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyColor);
  bodyMesh.position.set(0, h / 2, 0);
  group.add(bodyMesh);

  // Oven door window
  const windowGeo = new THREE.BoxGeometry(w * 0.7, h * 0.4, d * 0.02);
  const windowMesh = new THREE.Mesh(windowGeo, glassColor);
  windowMesh.position.set(0, h * 0.4, d * 0.51);
  group.add(windowMesh);

  // Handle
  const handleColor = createMaterial('#333', 0.3, 0.8);
  const handleGeo = new THREE.BoxGeometry(w * 0.6, h * 0.03, d * 0.03);
  const handleMesh = new THREE.Mesh(handleGeo, handleColor);
  handleMesh.position.set(0, h * 0.75, d * 0.52);
  group.add(handleMesh);
}

function createWasherDryer(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const bodyColor = createMaterial(color, 0.4, 0.3);
  const drumColor = createMaterial('#e2e8f0', 0.2, 0.5);

  const bodyGeo = new THREE.BoxGeometry(w, h, d);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyColor);
  bodyMesh.position.set(0, h / 2, 0);
  group.add(bodyMesh);

  // Drum circle on front
  const drumGeo = new THREE.CylinderGeometry(w * 0.3, w * 0.3, d * 0.02, 24);
  drumGeo.rotateX(Math.PI / 2);
  const drumMesh = new THREE.Mesh(drumGeo, drumColor);
  drumMesh.position.set(0, h * 0.45, d * 0.51);
  group.add(drumMesh);

  // Control panel
  const panelColor = createMaterial('#94a3b8', 0.3, 0.2);
  const panelGeo = new THREE.BoxGeometry(w * 0.8, h * 0.12, d * 0.02);
  const panelMesh = new THREE.Mesh(panelGeo, panelColor);
  panelMesh.position.set(0, h * 0.85, d * 0.51);
  group.add(panelMesh);
}

function createFireplace(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const mantelColor = createMaterial(color, 0.8, 0.1);
  const fireboxColor = createMaterial('#1a1a1a', 0.9, 0.0);

  // Mantel surround
  const mantelGeo = new THREE.BoxGeometry(w, h, d);
  const mantelMesh = new THREE.Mesh(mantelGeo, mantelColor);
  mantelMesh.position.set(0, h / 2, 0);
  group.add(mantelMesh);

  // Firebox opening (carved out front)
  const openingGeo = new THREE.BoxGeometry(w * 0.6, h * 0.55, d * 0.7);
  const openingMesh = new THREE.Mesh(openingGeo, fireboxColor);
  openingMesh.position.set(0, h * 0.3, d * 0.2);
  group.add(openingMesh);

  // Mantel shelf on top
  const shelfGeo = new THREE.BoxGeometry(w * 1.1, h * 0.08, d * 1.1);
  const shelfMesh = new THREE.Mesh(shelfGeo, mantelColor);
  shelfMesh.position.set(0, h * 0.96, 0);
  group.add(shelfMesh);

  // Fire glow light
  const light = new THREE.PointLight(0xff6600, 0.4, 200);
  light.position.set(0, h * 0.3, d * 0.3);
  group.add(light);
}

function createTelevision(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const screenColor = createMaterial(color, 0.1, 0.8);
  const bezelColor = createMaterial('#111', 0.3, 0.5);

  // Screen panel
  const screenGeo = new THREE.BoxGeometry(w, h, d);
  const screenMesh = new THREE.Mesh(screenGeo, bezelColor);
  screenMesh.position.set(0, h / 2 + 80, 0); // Mounted at ~80cm
  group.add(screenMesh);

  // Screen face
  const faceGeo = new THREE.BoxGeometry(w - 4, h - 4, 1);
  const faceMat = createMaterial('#222', 0.05, 0.9);
  const faceMesh = new THREE.Mesh(faceGeo, faceMat);
  faceMesh.position.set(0, h / 2 + 80, d * 0.45);
  group.add(faceMesh);
}

function createStorage(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const bodyColor = createMaterial(color);
  const doorColor = createMaterial(color, 0.7, 0.1);
  doorColor.color.multiplyScalar(0.95);

  const bodyGeo = new THREE.BoxGeometry(w, h, d);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyColor);
  bodyMesh.position.set(0, h / 2, 0);
  group.add(bodyMesh);

  // Two doors
  const splitGeo = new THREE.BoxGeometry(w * 0.02, h * 0.9, d * 0.02);
  const splitMesh = new THREE.Mesh(splitGeo, doorColor);
  splitMesh.position.set(0, h / 2, d * 0.5);
  group.add(splitMesh);

  // Shelf line
  const shelfGeo = new THREE.BoxGeometry(w * 0.95, h * 0.02, d * 0.9);
  const shelfMesh = new THREE.Mesh(shelfGeo, doorColor);
  shelfMesh.position.set(0, h * 0.5, 0);
  group.add(shelfMesh);

  // Knobs
  const knobGeo = new THREE.SphereGeometry(w * 0.02);
  const knobMat = createMaterial('#333', 0.3, 0.8);
  const leftKnob = new THREE.Mesh(knobGeo, knobMat);
  leftKnob.position.set(-w * 0.15, h * 0.5, d * 0.52);
  group.add(leftKnob);
  const rightKnob = new THREE.Mesh(knobGeo, knobMat);
  rightKnob.position.set(w * 0.15, h * 0.5, d * 0.52);
  group.add(rightKnob);
}

function createGenericTable(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const topColor = createMaterial(color);
  const legColor = createMaterial(color, 0.7, 0.1);
  legColor.color.multiplyScalar(0.8);

  const topGeo = new THREE.BoxGeometry(w, h * 0.1, d);
  const topMesh = new THREE.Mesh(topGeo, topColor);
  topMesh.position.set(0, h * 0.95, 0);
  group.add(topMesh);

  const legGeo = new THREE.BoxGeometry(w * 0.05, h * 0.9, d * 0.05);
  const positions = [
    [-w * 0.42, h * 0.45, -d * 0.42],
    [w * 0.42, h * 0.45, -d * 0.42],
    [-w * 0.42, h * 0.45, d * 0.42],
    [w * 0.42, h * 0.45, d * 0.42]
  ];
  positions.forEach(pos => {
    const leg = new THREE.Mesh(legGeo, legColor);
    leg.position.set(pos[0], pos[1], pos[2]);
    group.add(leg);
  });
}

// Decor furniture
function createRug(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const mat = createMaterial(color, 0.95, 0.0);
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = h / 2;
  mesh.receiveShadow = true;
  group.add(mesh);
  // Border
  const borderMat = createMaterial(color, 0.9, 0.0);
  borderMat.color.multiplyScalar(0.7);
  const borderGeo = new THREE.BoxGeometry(w + 2, h * 0.5, d + 2);
  const borderMesh = new THREE.Mesh(borderGeo, borderMat);
  borderMesh.position.y = h * 0.25;
  group.add(borderMesh);
}

function createRoundRug(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const mat = createMaterial(color, 0.95, 0.0);
  const r = Math.min(w, d) / 2;
  const geo = new THREE.CylinderGeometry(r, r, h, 32);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = h / 2;
  mesh.receiveShadow = true;
  group.add(mesh);
}

function createPottedPlant(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const potMat = createMaterial('#8B6914', 0.8, 0.1);
  const potGeo = new THREE.CylinderGeometry(w * 0.3, w * 0.25, h * 0.4, 12);
  const potMesh = new THREE.Mesh(potGeo, potMat);
  potMesh.position.y = h * 0.2;
  group.add(potMesh);
  // Foliage
  const leafMat = createMaterial(color, 0.9, 0.0);
  const leafGeo = new THREE.SphereGeometry(w * 0.4, 12, 12);
  const leafMesh = new THREE.Mesh(leafGeo, leafMat);
  leafMesh.position.y = h * 0.65;
  group.add(leafMesh);
}

function createFloorPlant(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const potMat = createMaterial('#6b4423', 0.8, 0.1);
  const potGeo = new THREE.CylinderGeometry(w * 0.25, w * 0.2, h * 0.25, 12);
  const potMesh = new THREE.Mesh(potGeo, potMat);
  potMesh.position.y = h * 0.125;
  group.add(potMesh);
  // Trunk
  const trunkMat = createMaterial('#5d4037', 0.9, 0.0);
  const trunkGeo = new THREE.CylinderGeometry(w * 0.04, w * 0.05, h * 0.5, 8);
  const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
  trunkMesh.position.y = h * 0.5;
  group.add(trunkMesh);
  // Foliage cluster
  const leafMat = createMaterial(color, 0.9, 0.0);
  for (let i = 0; i < 3; i++) {
    const r = w * (0.2 + i * 0.05);
    const geo = new THREE.SphereGeometry(r, 10, 10);
    const mesh = new THREE.Mesh(geo, leafMat);
    mesh.position.set((i - 1) * w * 0.1, h * 0.75 + i * h * 0.05, 0);
    group.add(mesh);
  }
}

function createHangingPlant(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const potMat = createMaterial('#8B6914', 0.8, 0.1);
  const potGeo = new THREE.CylinderGeometry(w * 0.25, w * 0.2, h * 0.3, 10);
  const potMesh = new THREE.Mesh(potGeo, potMat);
  potMesh.position.y = h * 0.85;
  group.add(potMesh);
  // Trailing foliage
  const leafMat = createMaterial(color, 0.9, 0.0);
  const leafGeo = new THREE.SphereGeometry(w * 0.35, 10, 10);
  leafGeo.scale(1, 1.5, 1);
  const leafMesh = new THREE.Mesh(leafGeo, leafMat);
  leafMesh.position.y = h * 0.5;
  group.add(leafMesh);
}

function createCurtain(group: THREE.Group, w: number, d: number, h: number, color: string, sheer: boolean): void {
  const mat = createMaterial(color, 0.95, 0.0);
  if (sheer) { mat.transparent = true; mat.opacity = 0.5; }
  // Two panels
  for (const side of [-1, 1]) {
    const panelGeo = new THREE.BoxGeometry(w * 0.45, h, d);
    const panel = new THREE.Mesh(panelGeo, mat);
    panel.position.set(side * w * 0.275, h / 2, 0);
    group.add(panel);
  }
  // Rod
  const rodMat = createMaterial('#555', 0.3, 0.8);
  const rodGeo = new THREE.CylinderGeometry(1.5, 1.5, w * 1.1, 8);
  rodGeo.rotateZ(Math.PI / 2);
  const rod = new THREE.Mesh(rodGeo, rodMat);
  rod.position.y = h * 0.98;
  group.add(rod);
}

function createWallArt(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const frameMat = createMaterial('#333', 0.6, 0.2);
  const frameGeo = new THREE.BoxGeometry(w, h, d);
  const frameMesh = new THREE.Mesh(frameGeo, frameMat);
  frameMesh.position.y = h / 2 + 120; // Hung at ~120cm
  group.add(frameMesh);
  // Canvas
  const canvasMat = createMaterial(color, 0.9, 0.0);
  const canvasGeo = new THREE.BoxGeometry(w - 4, h - 4, d * 0.5);
  const canvasMesh = new THREE.Mesh(canvasGeo, canvasMat);
  canvasMesh.position.set(0, h / 2 + 120, d * 0.3);
  group.add(canvasMesh);
}

function createMirror(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const frameMat = createMaterial('#555', 0.5, 0.3);
  const frameGeo = new THREE.BoxGeometry(w, h, d);
  const frameMesh = new THREE.Mesh(frameGeo, frameMat);
  frameMesh.position.y = h / 2 + 100;
  group.add(frameMesh);
  const glassMat = createMaterial('#e0e8f0', 0.05, 0.9);
  const glassGeo = new THREE.BoxGeometry(w - 4, h - 4, 1);
  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  glassMesh.position.set(0, h / 2 + 100, d * 0.4);
  group.add(glassMesh);
}

function createClock(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const mat = createMaterial(color, 0.6, 0.2);
  const r = Math.min(w, d) / 2;
  const geo = new THREE.CylinderGeometry(r, r, d, 24);
  geo.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = r + 140;
  group.add(mesh);
  // Face
  const faceMat = createMaterial('#fff', 0.9, 0.0);
  const faceGeo = new THREE.CylinderGeometry(r * 0.9, r * 0.9, 1, 24);
  faceGeo.rotateX(Math.PI / 2);
  const face = new THREE.Mesh(faceGeo, faceMat);
  face.position.set(0, r + 140, d * 0.4);
  group.add(face);
}

// Lighting fixtures
function createCeilingLight(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const mat = createMaterial(color, 0.3, 0.1);
  const r = Math.min(w, d) / 2;
  const geo = new THREE.CylinderGeometry(r, r * 0.8, h, 24);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 260 - h / 2; // Mounted on ceiling
  group.add(mesh);
  // Add actual light
  const light = new THREE.PointLight(0xfff5e0, 0.8, 500);
  light.position.y = 260 - h;
  light.castShadow = true;
  group.add(light);
}

function createChandelier(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  // A hanging candle chandelier filling its box: canopy and rod from the ceiling, a hub with six
  // S-curved arms, candle cups and candles. Built from the ceiling (260 cm) down like the other ceiling lights.
  const base = 260 - h;
  const r = Math.min(w, d) / 2;
  const metal = createMaterial(color, 0.3, 0.5);
  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.16, r * 0.2, h * 0.05, 16), metal);
  canopy.position.y = base + h * 0.975;
  group.add(canopy);
  const hubY = h * 0.3;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(Math.max(0.6, r * 0.025), Math.max(0.6, r * 0.025), h * 0.65, 8), metal);
  rod.position.y = base + hubY + h * 0.325;
  group.add(rod);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(r * 0.14, 16, 12), metal);
  hub.position.y = base + hubY;
  group.add(hub);
  const finial = new THREE.Mesh(new THREE.ConeGeometry(r * 0.08, hubY, 12), metal);
  finial.rotation.x = Math.PI;
  finial.position.y = base + hubY / 2;
  group.add(finial);
  const wax = createMaterial('#f8f4e8', 0.6, 0);
  const flame = createMaterial('#fffde0', 0.1, 0);
  flame.emissive = new THREE.Color(0xfff0b0);
  flame.emissiveIntensity = 0.8;
  const tube = Math.max(0.8, r * 0.035);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, cos = Math.cos(a), sin = Math.sin(a);
    const at = (radius: number, y: number) => new THREE.Vector3(cos * radius, base + y, sin * radius);
    const curve = new THREE.CatmullRomCurve3([at(r * 0.12, hubY), at(r * 0.5, hubY - h * 0.08), at(r * 0.82, hubY), at(r * 0.88, h * 0.48)]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, tube, 6, false), metal));
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.1, r * 0.05, h * 0.05, 12), metal);
    cup.position.copy(at(r * 0.88, h * 0.5));
    group.add(cup);
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.035, r * 0.035, h * 0.16, 8), wax);
    candle.position.copy(at(r * 0.88, h * 0.6));
    group.add(candle);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(r * 0.04, 8, 6), flame);
    tip.scale.y = 1.6;
    tip.position.copy(at(r * 0.88, h * 0.71));
    group.add(tip);
  }
  const light = new THREE.PointLight(0xfff5e0, 1.2, 800);
  light.position.y = base + h * 0.6;
  light.castShadow = true;
  group.add(light);
}

function createRecessedLight(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const mat = createMaterial(color, 0.2, 0.1);
  const r = Math.min(w, d) / 2;
  const geo = new THREE.CylinderGeometry(r, r, h, 16);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 260 - h / 2;
  group.add(mesh);
  const light = new THREE.SpotLight(0xfff5e0, 0.6, 400, Math.PI / 4, 0.5);
  light.position.y = 258;
  light.target.position.set(0, 0, 0);
  group.add(light);
  group.add(light.target);
}

function createFloorLamp(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  // Base
  const baseMat = createMaterial('#333', 0.5, 0.8);
  const baseGeo = new THREE.CylinderGeometry(w * 0.25, w * 0.3, 5, 16);
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.position.y = 2.5;
  group.add(base);
  // Pole
  const poleGeo = new THREE.CylinderGeometry(2, 2, h * 0.85, 8);
  const pole = new THREE.Mesh(poleGeo, baseMat);
  pole.position.y = h * 0.425 + 5;
  group.add(pole);
  // Shade
  const shadeMat = createMaterial(color, 0.9, 0.0);
  const shadeGeo = new THREE.CylinderGeometry(w * 0.3, w * 0.2, h * 0.15, 16, 1, true);
  const shade = new THREE.Mesh(shadeGeo, shadeMat);
  shade.position.y = h * 0.925;
  group.add(shade);
  const light = new THREE.PointLight(0xfff5e0, 0.5, 300);
  light.position.y = h * 0.9;
  group.add(light);
}

function createTableLamp(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const baseMat = createMaterial('#555', 0.5, 0.5);
  const baseGeo = new THREE.CylinderGeometry(w * 0.2, w * 0.25, h * 0.15, 12);
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.position.y = h * 0.075;
  group.add(base);
  const poleGeo = new THREE.CylinderGeometry(1.5, 1.5, h * 0.5, 8);
  const pole = new THREE.Mesh(poleGeo, baseMat);
  pole.position.y = h * 0.4;
  group.add(pole);
  const shadeMat = createMaterial(color, 0.9, 0.0);
  const shadeGeo = new THREE.CylinderGeometry(w * 0.35, w * 0.45, h * 0.35, 16, 1, true);
  const shade = new THREE.Mesh(shadeGeo, shadeMat);
  shade.position.y = h * 0.825;
  group.add(shade);
  const light = new THREE.PointLight(0xfff5e0, 0.3, 200);
  light.position.y = h * 0.8;
  group.add(light);
}

function createWallSconce(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  // Back plate on the wall (-Z), a short arm and an open shade; centred at 180 cm like before.
  const y0 = 180 - h / 2;
  const metal = createMaterial('#8a8a8a', 0.3, 0.6);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(w * 0.4, h, Math.max(1, d * 0.1)), metal);
  plate.position.set(0, y0 + h / 2, -d / 2 + Math.max(1, d * 0.1) / 2);
  group.add(plate);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(w * 0.08, w * 0.08, d * 0.45), metal);
  arm.position.set(0, y0 + h * 0.4, -d * 0.2);
  group.add(arm);
  const shadeMat = createMaterial(color, 0.5, 0.1);
  shadeMat.side = THREE.DoubleSide;
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.42, w * 0.22, h * 0.45, 20, 1, true), shadeMat);
  shade.position.set(0, y0 + h * 0.62, d * 0.1);
  shade.scale.z = Math.min(1, (d * 0.9) / w);
  group.add(shade);
  const light = new THREE.PointLight(0xfff5e0, 0.3, 200);
  light.position.set(0, y0 + h * 0.6, 0);
  group.add(light);
}

function createPendantLight(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  // Wire
  const wireMat = createMaterial('#333', 0.3, 0.8);
  const wireGeo = new THREE.CylinderGeometry(0.5, 0.5, 60, 4);
  const wire = new THREE.Mesh(wireGeo, wireMat);
  wire.position.y = 260 - 30;
  group.add(wire);
  // Shade
  const mat = createMaterial(color, 0.5, 0.2);
  const r = Math.min(w, d) / 2;
  const shadeGeo = new THREE.CylinderGeometry(r * 0.3, r, h, 16, 1, true);
  const shade = new THREE.Mesh(shadeGeo, mat);
  shade.position.y = 260 - 60 - h / 2;
  group.add(shade);
  const light = new THREE.PointLight(0xfff5e0, 0.6, 400);
  light.position.y = 260 - 60 - h;
  light.castShadow = true;
  group.add(light);
}

// ============ Outdoor Furniture ============

const WOOD_BROWN = '#8B6914';
const WOOD_DARK = '#5C4033';
const METAL_GRAY = '#707070';
const METAL_DARK = '#404040';
const FABRIC_RED = '#C0392B';
const PLANTER_BROWN = '#6B4226';

function createBenchOutdoor(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const wood = createMaterial(color || WOOD_BROWN, 0.8, 0.05);
  const seatH = 3; const seatY = h * 0.45;
  // Seat
  const seat = new THREE.Mesh(new THREE.BoxGeometry(w, seatH, d * 0.6), wood);
  seat.position.set(0, seatY, -d * 0.1);
  group.add(seat);
  // Back rest
  const back = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.45, 2), wood);
  back.position.set(0, seatY + h * 0.25, -d * 0.35);
  group.add(back);
  // Two side supports
  const supportMat = createMaterial(WOOD_DARK, 0.8, 0.05);
  for (const side of [-1, 1]) {
    const support = new THREE.Mesh(new THREE.BoxGeometry(3, seatY, d * 0.7), supportMat);
    support.position.set(side * (w / 2 - 3), seatY / 2, -d * 0.05);
    group.add(support);
  }
}

function createPicnicTable(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const wood = createMaterial(color || WOOD_BROWN, 0.8, 0.05);
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(w, 3, d * 0.4), wood);
  tableTop.position.set(0, h, 0);
  group.add(tableTop);
  // Bench seats
  for (const side of [-1, 1]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(w, 2, d * 0.2), wood);
    bench.position.set(0, h * 0.55, side * d * 0.35);
    group.add(bench);
  }
  // A-frame legs
  const legMat = createMaterial(WOOD_DARK, 0.8, 0.05);
  for (const xSide of [-1, 1]) {
    for (const zSide of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(3, h * 1.1, 3), legMat);
      leg.position.set(xSide * (w * 0.35), h * 0.5, zSide * d * 0.25);
      leg.rotation.z = xSide * zSide * 0.15;
      group.add(leg);
    }
  }
}

function createPatioTable(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const mat = createMaterial(color || METAL_GRAY, 0.4, 0.6);
  const r = Math.min(w, d) / 2;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 3, 16), mat);
  top.position.y = h;
  group.add(top);
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(3, 4, h, 8), mat);
  leg.position.y = h / 2;
  group.add(leg);
}

function createPatioChair(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const mat = createMaterial(color || METAL_GRAY, 0.4, 0.5);
  const seatY = h * 0.45; const seatH = 2;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, seatH, d * 0.8), mat);
  seat.position.set(0, seatY, d * 0.05);
  group.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, h * 0.5, 2), mat);
  back.position.set(0, seatY + h * 0.28, -d * 0.35);
  group.add(back);
  const legR = 1.5;
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(legR, legR, seatY, 6), mat);
      leg.position.set(x * (w * 0.35), seatY / 2, z * (d * 0.3));
      group.add(leg);
    }
  }
}

function createUmbrella(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const poleMat = createMaterial(METAL_GRAY, 0.3, 0.7);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, h, 8), poleMat);
  pole.position.y = h / 2;
  group.add(pole);
  const canopyMat = createMaterial(color || FABRIC_RED, 0.9, 0.0);
  const r = Math.min(w, d) / 2;
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(r, h * 0.2, 8, 1, true), canopyMat);
  canopy.position.y = h * 0.92;
  group.add(canopy);
}

function createBBQGrill(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const bodyMat = createMaterial(color || METAL_DARK, 0.4, 0.6);
  const bodyH = h * 0.4;
  const bodyY = h * 0.55;
  const body = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, bodyH, d * 0.7), bodyMat);
  body.position.set(0, bodyY, 0);
  group.add(body);
  // Lid
  const lid = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, 3, d * 0.7), bodyMat);
  lid.position.set(0, bodyY + bodyH / 2 + 1.5, 0);
  group.add(lid);
  // 4 legs
  const legMat = createMaterial(METAL_GRAY, 0.3, 0.7);
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, bodyY - bodyH / 2, 6), legMat);
      leg.position.set(x * (w * 0.35), (bodyY - bodyH / 2) / 2, z * (d * 0.25));
      group.add(leg);
    }
  }
}

function createPergola(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const wood = createMaterial(color || WOOD_BROWN, 0.8, 0.05);
  const postW = Math.max(5, w * 0.04);
  // 4 posts
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(postW, h, postW), wood);
      post.position.set(x * (w / 2 - postW), h / 2, z * (d / 2 - postW));
      group.add(post);
    }
  }
  // Cross beams along width
  const beamH = Math.max(3, h * 0.05);
  const numBeams = Math.max(3, Math.round(d / 30));
  for (let i = 0; i < numBeams; i++) {
    const zPos = -d / 2 + postW + (i / (numBeams - 1)) * (d - 2 * postW);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(w, beamH, postW * 0.6), wood);
    beam.position.set(0, h - beamH / 2, zPos);
    group.add(beam);
  }
  // Side beams
  for (const x of [-1, 1]) {
    const sideBeam = new THREE.Mesh(new THREE.BoxGeometry(postW * 0.6, beamH, d), wood);
    sideBeam.position.set(x * (w / 2 - postW), h - beamH / 2, 0);
    group.add(sideBeam);
  }
}

function createGazebo(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const wood = createMaterial(color || WOOD_BROWN, 0.8, 0.05);
  const r = Math.min(w, d) / 2;
  const postW = Math.max(4, r * 0.08);
  const numPosts = 6;
  // Posts in circle
  for (let i = 0; i < numPosts; i++) {
    const angle = (i / numPosts) * Math.PI * 2;
    const post = new THREE.Mesh(new THREE.BoxGeometry(postW, h * 0.8, postW), wood);
    post.position.set(Math.cos(angle) * (r - postW), h * 0.4, Math.sin(angle) * (r - postW));
    group.add(post);
  }
  // Cone roof
  const roofMat = createMaterial('#8B4513', 0.8, 0.05);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(r * 1.1, h * 0.3, numPosts), roofMat);
  roof.position.y = h * 0.8 + h * 0.15;
  group.add(roof);
}

function createPicketFence(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const wood = createMaterial(color || '#F5F5DC', 0.8, 0.05);
  const picketW = 3; const picketGap = 5; const railH = 3;
  // Rails
  for (const yFrac of [0.3, 0.75]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w, railH, d), wood);
    rail.position.set(0, h * yFrac, 0);
    group.add(rail);
  }
  // Pickets
  const numPickets = Math.max(2, Math.floor(w / (picketW + picketGap)));
  const totalSpan = (numPickets - 1) * (picketW + picketGap);
  for (let i = 0; i < numPickets; i++) {
    const xPos = -totalSpan / 2 + i * (picketW + picketGap);
    const picket = new THREE.Mesh(new THREE.BoxGeometry(picketW, h, d), wood);
    picket.position.set(xPos, h / 2, 0);
    group.add(picket);
  }
}

function createMetalFence(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const metal = createMaterial(color || METAL_DARK, 0.3, 0.7);
  const barR = 1; const barGap = 8;
  // Top and bottom rails
  for (const yFrac of [0.05, 0.95]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 2, d), metal);
    rail.position.set(0, h * yFrac, 0);
    group.add(rail);
  }
  // Vertical bars
  const numBars = Math.max(2, Math.floor(w / barGap));
  const totalSpan = (numBars - 1) * barGap;
  for (let i = 0; i < numBars; i++) {
    const xPos = -totalSpan / 2 + i * barGap;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(barR, barR, h, 6), metal);
    bar.position.set(xPos, h / 2, 0);
    group.add(bar);
  }
}

/** Sectional garage door in its frame: horizontal panels with a slight gap and a handle. */
function createGarageDoor(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const frameMat = createMaterial(METAL_DARK, 0.5, 0.4), panel = createMaterial(color, 0.5, 0.3), groove = createMaterial('#' + adjustColor(color, 0.7).toString(16).padStart(6, '0'), 0.6, 0.2);
  const f = Math.min(10, w * 0.04);
  for (const x of [-(w - f) / 2, (w - f) / 2]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(f, h, d), frameMat); jamb.position.set(x, h / 2, 0); group.add(jamb);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(w, f, d), frameMat); lintel.position.set(0, h - f / 2, 0); group.add(lintel);
  const inner = w - 2 * f, rows = 4, ph = (h - f) / rows;
  for (let i = 0; i < rows; i++) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(inner, ph - 1, d * 0.5), panel); p.position.set(0, i * ph + ph / 2, 0); group.add(p);
    const g = new THREE.Mesh(new THREE.BoxGeometry(inner, 0.8, d * 0.52), groove); g.position.set(0, i * ph + ph * 0.5, 0); group.add(g);
  }
  const handle = new THREE.Mesh(new THREE.BoxGeometry(18, 3, 3), frameMat); handle.position.set(0, ph * 0.6, d * 0.3); group.add(handle);
}

/** Workbench: thick wooden top, steel legs, a low shelf and a pegboard along the back. */
function createWorkbench(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const wood = createMaterial(WOOD_BROWN, 0.8, 0), steel = createMaterial(color, 0.5, 0.4), board = createMaterial('#c9b38a', 0.9, 0);
  const topY = Math.min(h, 90) - 4;
  const top = new THREE.Mesh(new THREE.BoxGeometry(w, 4, d - 6), wood); top.position.set(0, topY + 2, 3); group.add(top);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(w - 10, 2, d - 14), wood); shelf.position.set(0, 18, 3); group.add(shelf);
  for (const x of [-(w / 2 - 4), w / 2 - 4]) for (const z of [-d / 2 + 10, d / 2 - 4]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(5, topY, 5), steel); leg.position.set(x, topY / 2, z); group.add(leg);
  }
  if (h > topY + 20) {
    const back = new THREE.Mesh(new THREE.BoxGeometry(w, h - topY - 4, 2), board); back.position.set(0, topY + 4 + (h - topY - 4) / 2, -d / 2 + 1); group.add(back);
    for (let i = 0; i < 5; i++) {
      const tool = new THREE.Mesh(new THREE.BoxGeometry(3, 18, 2), steel); tool.position.set(-w * 0.35 + i * w * 0.17, topY + (h - topY) * 0.55, -d / 2 + 3); group.add(tool);
    }
  }
  const vice = new THREE.Mesh(new THREE.BoxGeometry(14, 10, 12), steel); vice.position.set(w / 2 - 14, topY + 9, d / 2 - 8); group.add(vice);
}

/** Rolling tool cabinet: a body of drawers with handles, on castors. */
function createToolCabinet(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const body = createMaterial(color, 0.4, 0.3), dark = createMaterial(METAL_DARK, 0.5, 0.4), handle = createMaterial('#d4d8dc', 0.3, 0.45);
  const wheel = 8;
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h - wheel, d), body); box.position.set(0, wheel + (h - wheel) / 2, 0); group.add(box);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(w + 1, 2, d + 1), dark); lid.position.set(0, h - 1, 0); group.add(lid);
  const drawers = 7, dh = (h - wheel - 6) / drawers;
  for (let i = 0; i < drawers; i++) {
    const y = wheel + 3 + i * dh;
    const gap = new THREE.Mesh(new THREE.BoxGeometry(w - 4, 0.8, 1), dark); gap.position.set(0, y, d / 2 + 0.3); group.add(gap);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 1.5, 2), handle); bar.position.set(0, y + dh * 0.7, d / 2 + 1); group.add(bar);
  }
  for (const x of [-(w / 2 - 6), w / 2 - 6]) for (const z of [-(d / 2 - 6), d / 2 - 6]) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(wheel / 2, wheel / 2, 3, 12), dark); c.rotation.z = Math.PI / 2; c.position.set(x, wheel / 2, z); group.add(c);
  }
}

// ---- Garden, pool and outdoor lighting (were plain boxes) ----

/** Deterministic pseudo-random numbers so a model looks the same every time. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

function glowMaterial(color = '#fff2c0', intensity = 0.8): THREE.MeshStandardMaterial {
  const m = createMaterial(color, 0.2, 0);
  m.emissive = new THREE.Color(color); m.emissiveIntensity = intensity;
  return m;
}

function addBox(group: THREE.Group, mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); group.add(m); return m;
}

/** Glass floor plate in front of a stove: straight back edge, rounded front corners. */
function createHearthPlate(group: THREE.Group, w: number, d: number, h: number): void {
  const r = Math.min(w / 2, d * 0.6), shape = new THREE.Shape();
  shape.moveTo(-w / 2, -d / 2); shape.lineTo(w / 2, -d / 2); shape.lineTo(w / 2, d / 2 - r);
  shape.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2); shape.lineTo(-w / 2 + r, d / 2);
  shape.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r); shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.6, h), bevelEnabled: false });
  geo.rotateX(Math.PI / 2); geo.translate(0, Math.max(0.6, h), 0);
  const glass = new THREE.MeshStandardMaterial({ color: '#cfe3ea', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.45 });
  group.add(new THREE.Mesh(geo, glass));
}

function createHedge(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const leaf = createMaterial(color, 0.9, 0), dark = createMaterial('#' + adjustColor(color, 0.75).toString(16).padStart(6, '0'), 0.9, 0);
  addBox(group, dark, w * 0.96, h * 0.75, d * 0.9, 0, 0, 0);
  const rnd = seeded(7), n = Math.max(3, Math.round(w / (d * 0.8)));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + d * 0.45 + (i / Math.max(1, n - 1)) * (w - d * 0.9);
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), i % 2 ? leaf : dark);
    ball.scale.set(d * 0.5, h * 0.3, d * 0.5); ball.position.set(x, h * 0.7 + rnd() * h * 0.02, (rnd() - 0.5) * d * 0.05); group.add(ball);
  }
}

function createFlowerBed(group: THREE.Group, w: number, d: number, h: number): void {
  const soil = createMaterial('#5a3d2b', 1, 0), edge = createMaterial('#9a9690', 0.9, 0), stem = createMaterial('#3f7a3a', 0.9, 0);
  addBox(group, edge, w, h * 0.6, d, 0, 0, 0);
  addBox(group, soil, w - 4, h * 0.62, d - 4, 0, 0, 0);
  const colors = ['#e84a6f', '#f4c430', '#9b59d0', '#ffffff', '#ff8c42'].map(c => createMaterial(c, 0.7, 0));
  const rnd = seeded(11), n = Math.round((w * d) / 250);
  for (let i = 0; i < n; i++) {
    const x = (rnd() - 0.5) * (w - 10), z = (rnd() - 0.5) * (d - 10), sh = h * 0.3 + rnd() * h * 0.4;
    addBox(group, stem, 1, sh, 1, x, h * 0.6, z);
    const bloom = new THREE.Mesh(new THREE.IcosahedronGeometry(2.2 + rnd() * 1.5, 0), colors[i % colors.length]);
    bloom.position.set(x, h * 0.6 + sh, z); group.add(bloom);
  }
}

function createBoulder(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const geo = new THREE.DodecahedronGeometry(1, 1), pos = geo.attributes.position, rnd = seeded(3), bumps = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    // Shared corners move together so the faces stay closed
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map(v => v.toFixed(3)).join();
    if (!bumps.has(key)) bumps.set(key, 0.85 + rnd() * 0.3);
    const f = bumps.get(key)!; pos.setXYZ(i, pos.getX(i) * f, pos.getY(i) * f, pos.getZ(i) * f);
  }
  geo.computeVertexNormals();
  const rock = new THREE.Mesh(geo, createMaterial(color, 0.95, 0));
  rock.material.flatShading = true;
  rock.scale.set(w / 2, h / 1.6, d / 2); rock.position.y = h / 1.6 - h * 0.25; group.add(rock);
}

function createPlankFrameBed(group: THREE.Group, w: number, d: number, h: number, color: string, plants: boolean): void {
  const wood = createMaterial(color, 0.85, 0), soil = createMaterial('#4a3426', 1, 0), leaf = createMaterial('#4c9a45', 0.9, 0);
  const t = 4, boards = Math.max(1, Math.round(h / 14)), bh = h / boards;
  for (let b = 0; b < boards; b++) {
    const y = b * bh;
    addBox(group, wood, w, bh - 0.6, t, 0, y, -d / 2 + t / 2);
    addBox(group, wood, w, bh - 0.6, t, 0, y, d / 2 - t / 2);
    addBox(group, wood, t, bh - 0.6, d - 2 * t, -w / 2 + t / 2, y, 0);
    addBox(group, wood, t, bh - 0.6, d - 2 * t, w / 2 - t / 2, y, 0);
  }
  for (const x of [-w / 2 + t, w / 2 - t]) for (const z of [-d / 2 + t, d / 2 - t]) addBox(group, wood, 5, h + 2, 5, x, 0, z);
  addBox(group, plants ? soil : createMaterial('#e8d29a', 1, 0), w - 2 * t, h * 0.85, d - 2 * t, 0, 0, 0);
  if (!plants) {
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(6, 5, 10, 12), createMaterial('#e74c3c', 0.6, 0));
    bucket.position.set(w * 0.2, h * 0.85 + 5, d * 0.15); group.add(bucket);
    return;
  }
  const rnd = seeded(5), rows = Math.max(2, Math.round(d / 25)), cols = Math.max(2, Math.round(w / 25));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const p = new THREE.Mesh(new THREE.IcosahedronGeometry(5 + rnd() * 3, 0), leaf);
    p.scale.y = 0.7; p.position.set(-w / 2 + t + (c + 0.5) * (w - 2 * t) / cols, h * 0.85 + 3, -d / 2 + t + (r + 0.5) * (d - 2 * t) / rows); group.add(p);
  }
}

function createPoolLadder(group: THREE.Group, w: number, d: number, h: number): void {
  const steel = createMaterial('#d4d8dc', 0.25, 0.5), step = createMaterial('#e8eaec', 0.5, 0.1);
  for (const x of [-w / 2 + 3, w / 2 - 3]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, 0, d / 2 - 4), new THREE.Vector3(x, h * 0.75, d / 2 - 4), new THREE.Vector3(x, h, d * 0.1),
      new THREE.Vector3(x, h * 0.9, -d / 2 + 4), new THREE.Vector3(x, h * 0.6, -d / 2 + 3),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 1.8, 8, false), steel));
  }
  for (let i = 0; i < 3; i++) addBox(group, step, w - 8, 2, 10, 0, h * 0.12 + i * h * 0.2, d / 2 - 8);
}

function createPoolLounger(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const frame = createMaterial('#f2f2f0', 0.4, 0.1), pad = createMaterial(color, 0.8, 0);
  const seatY = h * 0.55;
  addBox(group, frame, w, 3, d * 0.68, 0, seatY - 3, d * 0.16);
  addBox(group, pad, w - 4, 5, d * 0.66, 0, seatY, d * 0.16);
  const back = addBox(group, pad, w - 4, 5, d * 0.33, 0, 0, 0);
  back.position.set(0, seatY + d * 0.07, -d * 0.33); back.rotation.x = 0.5;
  for (const x of [-w / 2 + 3, w / 2 - 3]) for (const z of [-d * 0.32, d * 0.12, d / 2 - 4]) addBox(group, frame, 3, seatY - 3, 3, x, 0, z);
}

function createCompostBin(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const wood = createMaterial(color, 0.9, 0), soil = createMaterial('#3b2a1e', 1, 0);
  const slat = 9, gap = 3;
  for (let y = 0; y + slat <= h; y += slat + gap) {
    addBox(group, wood, w, slat, 2.5, 0, y, -d / 2 + 1.25); addBox(group, wood, w, slat, 2.5, 0, y, d / 2 - 1.25);
    addBox(group, wood, 2.5, slat, d - 5, -w / 2 + 1.25, y, 0); addBox(group, wood, 2.5, slat, d - 5, w / 2 - 1.25, y, 0);
  }
  for (const x of [-w / 2 + 3, w / 2 - 3]) for (const z of [-d / 2 + 3, d / 2 - 3]) addBox(group, wood, 6, h, 6, x, 0, z);
  addBox(group, soil, w - 6, h * 0.7, d - 6, 0, 0, 0);
}

function createRainBarrel(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const body = createMaterial(color, 0.6, 0.1), dark = createMaterial('#' + adjustColor(color, 0.6).toString(16).padStart(6, '0'), 0.6, 0.1), brass = createMaterial('#b08d3c', 0.3, 0.6);
  const r = Math.min(w, d) / 2;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r * 0.85, h - 3, 24), body); barrel.position.y = (h - 3) / 2; group.add(barrel);
  for (const y of [h * 0.25, h * 0.7]) { const band = new THREE.Mesh(new THREE.TorusGeometry(r * 0.9, 1.2, 6, 28), dark); band.rotation.x = Math.PI / 2; band.position.y = y; group.add(band); }
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.95, r * 0.95, 3, 24), dark); lid.position.y = h - 1.5; group.add(lid);
  addBox(group, brass, 3, 3, r * 0.3, 0, h * 0.12, r * 0.85);
}

/** A downpipe (#242): a round pipe from the gutter down, with a short shoe turned out at the foot. */
function createDownpipe(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const metal = createMaterial(color, 0.4, 0.6), r = Math.min(w, d) / 2;
  const shoe = Math.min(25, h / 4);
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h - shoe, 16), metal); pipe.position.y = shoe + (h - shoe) / 2; group.add(pipe);
  const bend = new THREE.Mesh(new THREE.CylinderGeometry(r, r, shoe * 1.2, 16), metal);
  bend.rotation.x = Math.PI / 4; bend.position.set(0, shoe / 2, shoe * 0.35); group.add(bend);
  for (const y of [h * 0.3, h * 0.75]) addBox(group, metal, r * 2.4, 2, r * 2.4, 0, y, 0);
}

function createBirdBath(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const stone = createMaterial(color, 0.9, 0), water = createMaterial('#7fb8d8', 0.1, 0.1);
  const r = Math.min(w, d) / 2;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.55, 6, 20), stone); base.position.y = 3; group.add(base);
  const column = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.16, r * 0.24, h - 20, 16), stone); column.position.y = 6 + (h - 20) / 2; group.add(column);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.4, 14, 28), stone); bowl.position.y = h - 7; group.add(bowl);
  const surface = new THREE.Mesh(new THREE.CircleGeometry(r * 0.88, 28), water); surface.rotation.x = -Math.PI / 2; surface.position.y = h + 0.1; group.add(surface);
}

function createStatue(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const stone = createMaterial(color, 0.9, 0);
  const plinth = h * 0.3, s = Math.min(w, d);
  addBox(group, stone, s, plinth, s, 0, 0, 0);
  addBox(group, stone, s * 1.08, 3, s * 1.08, 0, plinth - 3, 0);
  const fh = h - plinth;
  const robe = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.2, s * 0.34, fh * 0.72, 16), stone); robe.position.y = plinth + fh * 0.36; group.add(robe);
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(s * 0.22, 16, 10), stone); shoulders.scale.set(1.2, 0.55, 0.8); shoulders.position.y = plinth + fh * 0.74; group.add(shoulders);
  const head = new THREE.Mesh(new THREE.SphereGeometry(s * 0.12, 16, 12), stone); head.scale.y = 1.2; head.position.y = plinth + fh * 0.88; group.add(head);
}

function createMailbox(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const post = createMaterial(METAL_DARK, 0.5, 0.4), box = createMaterial(color, 0.4, 0.3), flag = createMaterial('#d62828', 0.5, 0);
  const boxH = Math.min(h * 0.3, 32);
  addBox(group, post, 6, h - boxH, 6, 0, 0, 0);
  addBox(group, box, w, boxH * 0.6, d, 0, h - boxH, 0);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, d, 20, 1, false, 0, Math.PI), box);
  roof.rotation.x = Math.PI / 2; roof.rotation.z = -Math.PI / 2; roof.scale.x = (boxH * 0.4) / (w / 2); roof.position.set(0, h - boxH * 0.4, 0); group.add(roof);
  addBox(group, post, w * 0.5, 1, 1, 0, h - boxH * 0.55, d / 2 + 0.5); // slot
  addBox(group, flag, 1.5, 12, 1.5, w / 2 + 1, h - boxH, 0);
  addBox(group, flag, 1.5, 5, 8, w / 2 + 1, h - boxH + 8, 4);
}

function createOutdoorWallLantern(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const metal = createMaterial(color, 0.4, 0.5), glass = glowMaterial('#ffe9a8', 0.6);
  addBox(group, metal, w * 0.35, h * 0.55, 2, 0, h * 0.1, -d / 2 + 1);
  addBox(group, metal, 2, 2, d * 0.5, 0, h * 0.55, -d * 0.2);
  addBox(group, metal, w * 0.62, 2, w * 0.62, 0, h * 0.1, d * 0.1);
  addBox(group, glass, w * 0.5, h * 0.48, w * 0.5, 0, h * 0.13, d * 0.1);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.5, h * 0.25, 4), metal); roof.rotation.y = Math.PI / 4; roof.position.set(0, h * 0.74, d * 0.1); group.add(roof);
  const light = new THREE.PointLight(0xffe0a0, 0.3, 300); light.position.set(0, h * 0.4, d * 0.1); group.add(light);
}

function createGroundSpot(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const metal = createMaterial(color, 0.4, 0.5), lens = glowMaterial('#fff6d8', 0.9);
  addBox(group, metal, 1.5, h * 0.45, 1.5, 0, 0, 0);
  const head = new THREE.Group(); head.position.set(0, h * 0.5, 0); head.rotation.x = -0.6; group.add(head);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.32, w * 0.28, h * 0.45, 16), metal); body.position.y = h * 0.2; head.add(body);
  const face = new THREE.Mesh(new THREE.CircleGeometry(w * 0.28, 16), lens); face.rotation.x = -Math.PI / 2; face.position.y = h * 0.43; face.rotation.x = Math.PI * 1.5; head.add(face);
}

function createSolarPathLight(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const metal = createMaterial(color, 0.4, 0.5), glass = glowMaterial('#fff2c0', 0.7), panel = createMaterial('#1d2a44', 0.2, 0.4);
  const r = Math.min(w, d) / 2;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.25, r * 0.25, h * 0.7, 10), metal); post.position.y = h * 0.35; group.add(post);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r * 0.8, h * 0.18, 16), glass); lamp.position.y = h * 0.79; group.add(lamp);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h * 0.06, 16), metal); cap.position.y = h * 0.91; group.add(cap);
  const cell = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r * 0.8, h * 0.06, 16), panel); cell.position.y = h * 0.97; group.add(cell);
}

function createFloodLight(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const metal = createMaterial(color, 0.4, 0.5), lens = glowMaterial('#fffbe8', 0.9);
  addBox(group, metal, w * 0.3, h * 0.3, 2, 0, h * 0.6, -d / 2 + 1);
  addBox(group, metal, 2, 2, d * 0.35, 0, h * 0.7, -d * 0.25);
  const head = new THREE.Group(); head.position.set(0, h * 0.55, d * 0.1); head.rotation.x = 0.5; group.add(head);
  const housing = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.55, d * 0.4), metal); head.add(housing);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.85, h * 0.45), lens); glass.position.z = d * 0.2 + 0.1; head.add(glass);
  for (let i = -2; i <= 2; i++) { const fin = new THREE.Mesh(new THREE.BoxGeometry(0.8, h * 0.5, d * 0.15), metal); fin.position.set(i * w * 0.2, 0, -d * 0.25); head.add(fin); }
}

function createStringLights(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const wood = createMaterial('#6b4a2f', 0.9, 0), wire = createMaterial('#222222', 0.6, 0), bulb = glowMaterial(color, 0.9);
  for (const x of [-w / 2 + 3, w / 2 - 3]) addBox(group, wood, 6, h, 6, x, 0, 0);
  const top = h - 6, sag = Math.min(40, w * 0.12), points: THREE.Vector3[] = [];
  for (let i = 0; i <= 24; i++) { const t = i / 24, x = -w / 2 + 3 + t * (w - 6); points.push(new THREE.Vector3(x, top - sag * 4 * t * (1 - t), 0)); }
  group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 48, 0.4, 4, false), wire));
  for (let i = 1; i < 24; i += 2) {
    const p = points[i], b = new THREE.Mesh(new THREE.SphereGeometry(3, 10, 8), bulb); b.scale.y = 1.3; b.position.set(p.x, p.y - 5, 0); group.add(b);
    addBox(group, wire, 0.4, 3, 0.4, p.x, p.y - 3, 0);
  }
}

/** A cylinder from point a to point b. */
function tubeBetween(group: THREE.Group, a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material, segments = 8): void {
  const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
  if (len === 0) return;
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, segments), mat);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  group.add(mesh);
}

/** A spoked wheel standing in the Y–Z plane: tyre, rim, hub and spokes. */
function addWheel(group: THREE.Group, z: number, r: number, tyre: number, width: number, rubber: THREE.Material, metal: THREE.Material, spokes: number): void {
  const t = new THREE.Mesh(new THREE.TorusGeometry(r - tyre, tyre, 10, 32), rubber);
  t.rotation.y = Math.PI / 2; t.scale.z = width / (2 * tyre); t.position.set(0, r, z);
  group.add(t);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r - 2 * tyre, Math.max(0.6, tyre * 0.25), 6, 32), metal);
  rim.rotation.y = Math.PI / 2; rim.position.set(0, r, z);
  group.add(rim);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.08, r * 0.08, width * 1.2, 12), metal);
  hub.rotation.z = Math.PI / 2; hub.position.set(0, r, z);
  group.add(hub);
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2, rr = r - 2 * tyre, side = (i % 2 ? 1 : -1) * width * 0.3;
    tubeBetween(group, new THREE.Vector3(side, r, z), new THREE.Vector3(0, r + Math.sin(a) * rr, z + Math.cos(a) * rr), 0.3, metal, 4);
  }
}

/** A city bicycle along Z, front wheel at +Z. */
function createBicycle(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const frame = createMaterial(color, 0.4, 0.5), metal = createMaterial('#b8bcc0', 0.3, 0.45), rubber = createMaterial('#1a1a1a', 0.9, 0);
  const r = Math.min(d * 0.2, h * 0.32), zf = d / 2 - r, zr = -d / 2 + r;
  addWheel(group, zf, r, 2, 4, rubber, metal, 16);
  addWheel(group, zr, r, 2, 4, rubber, metal, 16);
  const V = (y: number, z: number, x = 0) => new THREE.Vector3(x, y, z);
  const bb = V(r * 0.9, zr + (zf - zr) * 0.42), seatTop = V(h * 0.78, zr + (zf - zr) * 0.3), head = V(h * 0.8, zf - r * 0.35);
  tubeBetween(group, bb, seatTop, 1.6, frame);                 // seat tube
  tubeBetween(group, bb, head.clone().setY(head.y - 12), 1.8, frame); // down tube
  tubeBetween(group, seatTop.clone().setY(seatTop.y - 6), head, 1.5, frame); // top tube
  for (const x of [-2, 2]) {
    tubeBetween(group, V(r, zr, x), bb.clone().setX(x), 1, frame);            // chain stays
    tubeBetween(group, V(r, zr, x), seatTop.clone().setX(x).setY(seatTop.y - 6), 1, frame); // seat stays
    tubeBetween(group, V(r, zf, x), head.clone().setY(head.y - 12).setX(x), 1.1, metal);     // fork
  }
  tubeBetween(group, head.clone().setY(head.y - 12), V(h * 0.93, head.z - 4), 1.3, metal); // stem
  tubeBetween(group, V(h * 0.93, head.z - 6, -w / 2 + 2), V(h * 0.93, head.z - 6, w / 2 - 2), 1.1, metal); // handlebar
  for (const x of [-w / 2 + 5, w / 2 - 5]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 9, 8), rubber);
    grip.rotation.z = Math.PI / 2; grip.position.set(x, h * 0.93, head.z - 6); group.add(grip);
  }
  tubeBetween(group, seatTop, V(h * 0.86, seatTop.z - 1), 1.2, metal); // seat post
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(14, 4, 24), rubber);
  saddle.position.set(0, h * 0.88, seatTop.z + 2); group.add(saddle);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(9, 1, 6, 20), metal);
  ring.rotation.y = Math.PI / 2; ring.position.copy(bb).setX(4); group.add(ring);
  for (const s of [-1, 1]) {
    tubeBetween(group, bb.clone().setX(s * 5), V(bb.y + s * 15, bb.z + s * 4, s * 6), 1, metal); // cranks
    const pedal = new THREE.Mesh(new THREE.BoxGeometry(9, 1.5, 5), rubber);
    pedal.position.set(s * 10, bb.y + s * 15, bb.z + s * 4); group.add(pedal);
  }
}

/** A generic low cruiser motorcycle along Z, front at +Z, with a flat twin engine across the frame. */
function createCruiser(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const paint = createMaterial(color, 0.25, 0.4), chrome = createMaterial('#d4d8dc', 0.3, 0.45), black = createMaterial('#202020', 0.6, 0.3);
  const rubber = createMaterial('#151515', 0.9, 0), seatMat = createMaterial('#3b2a20', 0.8, 0);
  const V = (y: number, z: number, x = 0) => new THREE.Vector3(x, y, z);
  const r = Math.min(h * 0.31, d * 0.16), zf = d / 2 - r, zr = -d / 2 + r;
  addWheel(group, zf, r, 5, 12, rubber, chrome, 24);
  addWheel(group, zr, r, 5.5, 14, rubber, chrome, 24);
  // flat twin: two finned cylinders sticking out left and right, crankcase in the middle
  const ez = zr + (zf - zr) * 0.55, ey = h * 0.36;
  const crank = new THREE.Mesh(new THREE.BoxGeometry(24, 26, 34), chrome);
  crank.position.set(0, ey, ez - 6); group.add(crank);
  for (const s of [-1, 1]) {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, w * 0.36, 16), chrome);
    cyl.rotation.z = Math.PI / 2; cyl.position.set(s * (12 + w * 0.18), ey + 4, ez); group.add(cyl);
    for (let f = 0; f < 4; f++) {
      const fin = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 1.2, 16), black);
      fin.rotation.z = Math.PI / 2; fin.position.set(s * (16 + f * 4.5), ey + 4, ez); group.add(fin);
    }
    const headCover = new THREE.Mesh(new THREE.BoxGeometry(6, 16, 20), chrome);
    headCover.position.set(s * (w / 2 - 3), ey + 4, ez); group.add(headCover);
    // exhaust: down from the cylinder, then back along the side
    tubeBetween(group, V(ey - 2, ez + 6, s * 18), V(h * 0.16, ez - 4, s * 16), 3, chrome);
    tubeBetween(group, V(h * 0.16, ez - 4, s * 16), V(h * 0.2, zr - r * 0.6, s * 17), 3.5, chrome);
  }
  // frame and fork
  const head = V(h * 0.78, zf - r * 0.75), seat = V(h * 0.6, zr + r * 0.9);
  tubeBetween(group, head, V(ey + 10, ez + 16), 2.5, black);
  tubeBetween(group, V(ey - 10, ez - 20), V(r, zr), 2.5, black);
  tubeBetween(group, seat, V(r, zr), 2.2, black);
  for (const x of [-7, 7]) tubeBetween(group, V(r, zf, x), head.clone().setX(x * 0.8).setY(head.y + 4), 2.6, chrome);
  // teardrop tank, low seat, rear fender
  const tank = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), paint);
  tank.scale.set(15, 11, 30); tank.position.set(0, h * 0.7, ez + 8); group.add(tank);
  const seatPad = new THREE.Mesh(new THREE.BoxGeometry(30, 8, 46), seatMat);
  seatPad.position.set(0, h * 0.6, ez - 34); group.add(seatPad);
  const fender = new THREE.Mesh(new THREE.CylinderGeometry(r + 4, r + 4, 18, 20, 1, true, Math.PI * 0.05, Math.PI * 0.75), paint);
  fender.material.side = THREE.DoubleSide;
  fender.rotation.z = Math.PI / 2; fender.position.set(0, r, zr); group.add(fender);
  // handlebar, round headlight
  const barY = h * 0.94, barZ = head.z - 8;
  tubeBetween(group, head.clone().setY(head.y + 4), V(barY - 4, barZ + 2), 2, chrome);
  tubeBetween(group, V(barY, barZ, -w / 2 + 3), V(barY, barZ, w / 2 - 3), 1.4, chrome);
  for (const x of [-w / 2 + 6, w / 2 - 6]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 11, 8), rubber);
    grip.rotation.z = Math.PI / 2; grip.position.set(x, barY, barZ); group.add(grip);
  }
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(10, 9, 8, 24), chrome);
  lamp.rotation.x = Math.PI / 2; lamp.position.set(0, head.y + 2, head.z + 12); group.add(lamp);
  const glassMat = createMaterial('#fff8d8', 0.1, 0); glassMat.emissive = new THREE.Color(0xfff2c0); glassMat.emissiveIntensity = 0.3;
  const lens = new THREE.Mesh(new THREE.CircleGeometry(8.5, 24), glassMat);
  lens.position.set(0, head.y + 2, head.z + 16.1); group.add(lens);
}

/** Bar stool with an upholstered shell: round foot plate, gas-lift column, footrest ring at the front. */
function createBarStoolWithBack(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const metal = createMaterial(METAL_DARK, 0.35, 0.6);
  const fabric = createMaterial(color, 0.9, 0);
  const r = Math.min(w, d) / 2, seatY = h * 0.66;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.88, r * 0.92, 2.5, 32), metal);
  foot.position.y = 1.25;
  group.add(foot);
  const column = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, seatY - 2.5, 12), metal);
  column.position.y = 2.5 + (seatY - 2.5) / 2;
  group.add(column);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.62, 0.9, 6, 24, Math.PI), metal);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, seatY * 0.42, 0);
  group.add(ring);
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(r * 0.62, 1.4, 1.4), metal);
    strut.position.set(side * r * 0.31, seatY * 0.42, 0);
    group.add(strut);
  }
  // Rounded seat and a curved back, like a padded shell
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.46, 7, 24), fabric);
  seat.scale.set(w * 0.95, 1, d * 0.8);
  seat.position.set(0, seatY + 3.5, d * 0.08);
  group.add(seat);
  const backH = h - seatY - 4;
  const back = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.47, w * 0.42, backH, 24, 1, true, -Math.PI * 0.42, Math.PI * 0.84), fabric);
  back.material.side = THREE.DoubleSide;
  back.scale.z = 0.55;
  back.rotation.y = Math.PI;
  back.position.set(0, seatY + 4 + backH / 2, d * 0.05);
  group.add(back);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 10), metal);
  lever.position.set(w * 0.25, seatY - 3, -d * 0.05);
  lever.rotation.y = 0.6;
  group.add(lever);
}

/** A gate for the metal fence: two posts and one leaf (pedestrian) or two leaves (driveway), same bars. */
function createMetalGate(group: THREE.Group, w: number, d: number, h: number, color: string, leaves: number): void {
  const metal = createMaterial(color || METAL_DARK, 0.3, 0.7);
  const post = Math.min(8, w * 0.08), gap = 2, barGap = 8;
  for (const side of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(post, h, Math.min(d, post)), metal);
    p.position.set(side * (w - post) / 2, h / 2, 0);
    group.add(p);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(post * 0.45, 10, 8), metal);
    cap.position.set(side * (w - post) / 2, h - post * 0.45, 0);
    group.add(cap);
  }
  const inner = w - 2 * post - (leaves + 1) * gap, leaf = inner / leaves, leafH = h * 0.92 - post;
  for (let l = 0; l < leaves; l++) {
    // Each leaf turns about its post: userData.hinge is +1 hinged on the left, -1 on the right.
    // The 3D view turns it when a live sensor reports the gate open.
    const hinge = l === 0 ? 1 : -1;
    const leafGroup = new THREE.Group();
    leafGroup.position.x = hinge === 1 ? -w / 2 + post + gap : w / 2 - post - gap;
    leafGroup.userData.hinge = hinge;
    group.add(leafGroup);
    const add = (mesh: THREE.Mesh) => { mesh.position.x -= leafGroup.position.x; leafGroup.add(mesh); };
    const cx = -w / 2 + post + gap + leaf / 2 + l * (leaf + gap);
    for (const y of [h * 0.05, h * 0.05 + leafH]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(leaf, 3, 3), metal);
      rail.position.set(cx, y, 0);
      add(rail);
    }
    for (const x of [-leaf / 2 + 1.5, leaf / 2 - 1.5]) {
      const stile = new THREE.Mesh(new THREE.BoxGeometry(3, leafH, 3), metal);
      stile.position.set(cx + x, h * 0.05 + leafH / 2, 0);
      add(stile);
    }
    const bars = Math.max(1, Math.floor(leaf / barGap) - 1), step = leaf / (bars + 1);
    for (let i = 1; i <= bars; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, leafH, 6), metal);
      bar.position.set(cx - leaf / 2 + i * step, h * 0.05 + leafH / 2, 0);
      add(bar);
    }
    // Handle on the closing edge
    const handle = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 8), metal);
    const edge = leaves === 1 ? leaf / 2 - 6 : (l === 0 ? leaf / 2 - 6 : -leaf / 2 + 6);
    handle.position.set(cx + edge, h * 0.05 + leafH * 0.55, 0);
    add(handle);
  }
}

function createLounger(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const mat = createMaterial(color || WOOD_BROWN, 0.6, 0.2);
  // Flat seat
  const seatLen = d * 0.65;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(w, 3, seatLen), mat);
  seat.position.set(0, h * 0.35, d * 0.1);
  group.add(seat);
  // Angled back
  const backLen = d * 0.35;
  const back = new THREE.Mesh(new THREE.BoxGeometry(w, 3, backLen), mat);
  back.position.set(0, h * 0.55, -d * 0.3);
  back.rotation.x = -0.5;
  group.add(back);
  // Frame legs
  const legMat = createMaterial(METAL_GRAY, 0.3, 0.7);
  for (const x of [-1, 1]) {
    for (const z of [-0.3, 0.35]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, h * 0.35, 6), legMat);
      leg.position.set(x * (w * 0.4), h * 0.175, z * d);
      group.add(leg);
    }
  }
}

/**
 * A log-plank garden house: gable towards the front (+Z) with the roof overhanging
 * there and at the sides, a double door with a four-pane window in each leaf, and
 * the log ends showing at the corners. `color` is the wood.
 */
function createGardenShed(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const wood = createMaterial(color || '#5a3b26', 0.85, 0.02);
  const dark = createMaterial(new THREE.Color(color || '#5a3b26').multiplyScalar(0.55).getStyle(), 0.9, 0.0);
  const roofMat = createMaterial('#7c8388', 0.7, 0.2);
  const glassMat = createMaterial('#c9d6dc', 0.2, 0.0);
  (glassMat as THREE.MeshStandardMaterial).transparent = true;
  (glassMat as THREE.MeshStandardMaterial).opacity = 0.6;
  const box = (mat: THREE.Material, sx: number, sy: number, sz: number, x: number, y: number, z: number, rz = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    m.position.set(x, y, z);
    m.rotation.z = rz;
    group.add(m);
    return m;
  };

  // the walls stand inside the footprint; the roof covers all of it
  const ovSide = Math.min(25, w * 0.1);
  const ovFront = Math.min(45, d * 0.18);
  const ovBack = Math.min(15, d * 0.06);
  const bw = w - 2 * ovSide;
  const bd = d - ovFront - ovBack;
  const bz = (ovBack - ovFront) / 2; // centre of the walls along Z
  const front = bz + bd / 2;
  const back = bz - bd / 2;
  const roofT = 4;
  const ridge = h - roofT;
  const wallH = Math.max(h * 0.6, ridge - (bw / 2) * Math.tan((25 * Math.PI) / 180)); // a gentle 25° roof
  const pitch = Math.atan2(ridge - wallH, bw / 2);
  const eaveY = wallH - ovSide * Math.tan(pitch);

  box(dark, bw + 2, 5, bd + 2, 0, 2.5, bz); // sill
  box(wood, bw, wallH - 5, bd, 0, 5 + (wallH - 5) / 2, bz); // log walls

  // gables front and back
  const tri = new THREE.Shape();
  tri.moveTo(-bw / 2, 0);
  tri.lineTo(bw / 2, 0);
  tri.lineTo(0, ridge - wallH);
  tri.closePath();
  for (const z of [front - 3, back]) {
    const gable = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 3, bevelEnabled: false }), wood);
    gable.position.set(0, wallH, z);
    group.add(gable);
  }

  // grooves between the logs, and the log ends crossing at the corners
  const course = 12;
  for (let y = 5 + course; y < wallH - 2; y += course) {
    box(dark, bw + 0.6, 0.8, 0.4, 0, y, front + 0.1);
    box(dark, bw + 0.6, 0.8, 0.4, 0, y, back - 0.1);
    box(dark, 0.4, 0.8, bd + 0.6, -bw / 2 - 0.1, y, bz);
    box(dark, 0.4, 0.8, bd + 0.6, bw / 2 + 0.1, y, bz);
  }
  const stub = Math.min(8, ovSide * 0.6);
  for (let y = 5 + course / 2; y < wallH - course; y += course) {
    for (const sx of [-1, 1]) {
      for (const z of [front, back]) {
        box(wood, stub, course - 1.5, 9, sx * (bw / 2 + stub / 2), y, z - Math.sign(z - bz) * 4.5);
      }
    }
  }

  // roof: two sloping panels over the whole footprint, wooden fascia boards on the gables
  const run = w / 2;
  const fall = ridge - eaveY;
  const len = Math.hypot(run, fall) + 2;
  for (const sx of [-1, 1]) {
    box(roofMat, len, roofT, d, (sx * run) / 2, eaveY + fall / 2 + roofT / 2, 0, -sx * pitch);
    for (const z of [d / 2 - 1.5, -d / 2 + 1.5]) box(dark, len, 12, 3, (sx * run) / 2, eaveY + fall / 2 - 6, z, -sx * pitch);
  }
  box(dark, 4, 6, d, 0, ridge + 1, 0); // ridge cap

  // double door with a four-pane window in the upper part of each leaf
  const dw = Math.min(bw * 0.62, 140);
  const dh = Math.min(wallH - 8, 190);
  const leaf = dw / 2 - 1;
  const dz = front + 1.6;
  box(dark, dw + 8, 4, 3, 0, 5 + dh + 2, front + 1); // lintel
  for (const sx of [-1, 1]) {
    const x = sx * (dw / 4);
    box(wood, leaf, dh, 3, x, 5 + dh / 2, dz);
    for (let k = 1; k < 5; k++) box(dark, 0.6, dh * 0.5, 0.4, x - leaf / 2 + (leaf / 5) * k, 5 + dh * 0.25, dz + 1.6); // boards
    const wy = 5 + dh * 0.72;
    const ww = leaf * 0.7;
    const wh = dh * 0.36;
    box(dark, ww + 6, wh + 6, 1, x, wy, dz + 1.8); // window frame
    box(glassMat, ww, wh, 0.6, x, wy, dz + 2.4);
    box(dark, ww, 1.5, 1, x, wy, dz + 2.6); // glazing bars
    box(dark, 1.5, wh, 1, x, wy, dz + 2.6);
  }
  box(createMaterial('#9ca3af', 0.4, 0.6), 6, 3, 1.5, dw / 4 - leaf / 2 + 4, 5 + dh * 0.48, dz + 2.3); // latch
}

function createPlanterBox(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const mat = createMaterial(color || PLANTER_BROWN, 0.85, 0.05);
  const thick = 2;
  // 4 walls, no top
  const front = new THREE.Mesh(new THREE.BoxGeometry(w, h, thick), mat);
  front.position.set(0, h / 2, d / 2);
  group.add(front);
  const backW = new THREE.Mesh(new THREE.BoxGeometry(w, h, thick), mat);
  backW.position.set(0, h / 2, -d / 2);
  group.add(backW);
  const left = new THREE.Mesh(new THREE.BoxGeometry(thick, h, d), mat);
  left.position.set(-w / 2, h / 2, 0);
  group.add(left);
  const right = new THREE.Mesh(new THREE.BoxGeometry(thick, h, d), mat);
  right.position.set(w / 2, h / 2, 0);
  group.add(right);
  // Bottom
  const bottom = new THREE.Mesh(new THREE.BoxGeometry(w, thick, d), mat);
  bottom.position.set(0, thick / 2, 0);
  group.add(bottom);
  // Soil fill
  const soil = new THREE.Mesh(new THREE.BoxGeometry(w - 2 * thick, h * 0.6, d - 2 * thick), createMaterial('#3E2723', 0.95, 0.0));
  soil.position.set(0, h * 0.3, 0);
  group.add(soil);
}

function createRaisedBed(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  // Same as planter but uses the provided (wider/lower) dimensions
  createPlanterBox(group, w, d, h, color || '#7B5B3A');
}

// --- Pool & Spa ---
function createPool(group: THREE.Group, w: number, d: number, h: number, color: string, type: string): void {
  const waterMat = createMaterial(color || '#0ea5e9', 0.3, 0.1);
  (waterMat as THREE.MeshStandardMaterial).transparent = true;
  (waterMat as THREE.MeshStandardMaterial).opacity = 0.7;
  const rimMat = createMaterial('#d6d3d1', 0.9, 0.0);
  const rimH = 8;
  if (type === 'pool_round' || type === 'pool_kidney') {
    const rx = w / 2, rz = d / 2;
    const water = new THREE.Mesh(new THREE.CylinderGeometry(rx, rx, h, 32), waterMat);
    water.position.y = h / 2;
    group.add(water);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(rx, rimH / 2, 8, 32), rimMat);
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = h;
    group.add(rim);
  } else {
    const water = new THREE.Mesh(new THREE.BoxGeometry(w - 16, h, d - 16), waterMat);
    water.position.y = h / 2;
    group.add(water);
    // Rim (4 edges)
    const addRim = (rx: number, rz: number, rw: number, rd: number) => {
      const r = new THREE.Mesh(new THREE.BoxGeometry(rw, rimH, rd), rimMat);
      r.position.set(rx, h + rimH / 2, rz);
      group.add(r);
    };
    addRim(0, -d / 2, w, rimH); addRim(0, d / 2, w, rimH);
    addRim(-w / 2, 0, rimH, d); addRim(w / 2, 0, rimH, d);
  }
}

function createHotTub(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const mat = createMaterial(color || '#0284c7', 0.4, 0.1);
  (mat as THREE.MeshStandardMaterial).transparent = true;
  (mat as THREE.MeshStandardMaterial).opacity = 0.7;
  const wallMat = createMaterial('#78716c', 0.9, 0.0);
  const r = w / 2;
  // Outer shell
  const outer = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24), wallMat);
  outer.position.y = h / 2;
  group.add(outer);
  // Water inside
  const water = new THREE.Mesh(new THREE.CylinderGeometry(r - 5, r - 5, h - 5, 24), mat);
  water.position.y = h / 2 + 2.5;
  group.add(water);
}

function createDivingBoard(group: THREE.Group, w: number, d: number, h: number): void {
  const baseMat = createMaterial('#94a3b8', 0.7, 0.2);
  const boardMat = createMaterial('#e2e8f0', 0.6, 0.1);
  // Support base
  const base = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.7, 30), baseMat);
  base.position.set(0, h * 0.35, -d / 2 + 15);
  group.add(base);
  // Board
  const board = new THREE.Mesh(new THREE.BoxGeometry(w * 0.8, 3, d), boardMat);
  board.position.set(0, h * 0.7, 0);
  group.add(board);
}

// --- Garage ---
function createCar(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const bodyMat = createMaterial(color || '#475569', 0.4, 0.5);
  const glassMat = createMaterial('#bfdbfe', 0.2, 0.6);
  (glassMat as THREE.MeshStandardMaterial).transparent = true;
  (glassMat as THREE.MeshStandardMaterial).opacity = 0.5;
  const wheelMat = createMaterial('#1e1e1e', 0.9, 0.0);
  // Body
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.4, d * 0.8), bodyMat);
  body.position.set(0, h * 0.2, 0);
  group.add(body);
  // Cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, h * 0.35, d * 0.45), glassMat);
  cabin.position.set(0, h * 0.575, -d * 0.05);
  group.add(cabin);
  // Wheels (4)
  const wheelR = h * 0.15;
  const positions = [
    [-w / 2, wheelR, -d * 0.3], [w / 2, wheelR, -d * 0.3],
    [-w / 2, wheelR, d * 0.3], [w / 2, wheelR, d * 0.3]
  ];
  for (const [x, y, z] of positions) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, 8, 12), wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, y, z);
    group.add(wheel);
  }
}

// --- Paths & Lawns ---
function createLawn(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const mat = createMaterial(color || '#22c55e', 0.95, 0.0);
  const lawn = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  lawn.position.y = h / 2;
  group.add(lawn);
}

function createPath(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const mat = createMaterial(color || '#a8a29e', 0.85, 0.0);
  const path = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  path.position.y = h / 2;
  group.add(path);
}

function createFlatSurface(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const mat = createMaterial(color || '#d6d3d1', 0.9, 0.0);
  const surface = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  surface.position.y = h / 2;
  group.add(surface);
}

// --- Outdoor Lighting ---
function createLampPost(group: THREE.Group, w: number, d: number, h: number, color: string, isDouble: boolean): void {
  const poleMat = createMaterial(color || '#1e293b', 0.7, 0.3);
  const lightMat = createMaterial('#fbbf24', 0.3, 0.1);
  // Pole
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(3, 4, h * 0.85, 8), poleMat);
  pole.position.y = h * 0.425;
  group.add(pole);
  // Lamp head(s)
  const addLamp = (offsetX: number) => {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 25, 6), poleMat);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(offsetX / 2, h * 0.85, 0);
    group.add(arm);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(8, 12, 8), lightMat);
    lamp.position.set(offsetX, h * 0.9, 0);
    group.add(lamp);
  };
  if (isDouble) { addLamp(-15); addLamp(15); } else { addLamp(0); }
}

function createBollardLight(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const mat = createMaterial(color || '#374151', 0.7, 0.3);
  const lightMat = createMaterial('#fbbf24', 0.3, 0.1);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(w / 3, w / 2.5, h * 0.8, 8), mat);
  post.position.y = h * 0.4;
  group.add(post);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 3, h * 0.2, 8), lightMat);
  top.position.y = h * 0.9;
  group.add(top);
}

// --- Garden Structures ---
function createGreenhouse(group: THREE.Group, w: number, d: number, h: number): void {
  const frameMat = createMaterial('#374151', 0.7, 0.3);
  const glassMat = createMaterial('#86efac', 0.2, 0.2);
  (glassMat as THREE.MeshStandardMaterial).transparent = true;
  (glassMat as THREE.MeshStandardMaterial).opacity = 0.35;
  // Frame posts (4 corners)
  const postW = 4;
  for (const [x, z] of [[-w/2, -d/2], [w/2, -d/2], [-w/2, d/2], [w/2, d/2]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(postW, h, postW), frameMat);
    post.position.set(x, h / 2, z);
    group.add(post);
  }
  // Glass walls (4 sides)
  const addWall = (x: number, z: number, ww: number, wd: number) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, h * 0.85, wd), glassMat);
    wall.position.set(x, h * 0.425, z);
    group.add(wall);
  };
  addWall(0, -d/2, w, 2); addWall(0, d/2, w, 2);
  addWall(-w/2, 0, 2, d); addWall(w/2, 0, 2, d);
  // Pitched roof
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-w / 2, 0);
  roofShape.lineTo(0, h * 0.25);
  roofShape.lineTo(w / 2, 0);
  roofShape.lineTo(-w / 2, 0);
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: d, bevelEnabled: false });
  const roof = new THREE.Mesh(roofGeo, glassMat);
  roof.position.set(0, h, -d / 2);
  group.add(roof);
}

function createFountain(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const mat = createMaterial(color || '#94a3b8', 0.7, 0.1);
  const waterMat = createMaterial('#60a5fa', 0.3, 0.1);
  // Base basin
  const base = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2.2, h * 0.25, 24), mat);
  base.position.y = h * 0.125;
  group.add(base);
  // Middle tier
  const mid = new THREE.Mesh(new THREE.CylinderGeometry(w / 4, w / 3.5, h * 0.3, 16), mat);
  mid.position.y = h * 0.4;
  group.add(mid);
  // Top
  const top = new THREE.Mesh(new THREE.CylinderGeometry(w / 8, w / 6, h * 0.2, 12), mat);
  top.position.y = h * 0.7;
  group.add(top);
  // Water
  const water = new THREE.Mesh(new THREE.CylinderGeometry(w / 2.3, w / 2.3, h * 0.08, 24), waterMat);
  water.position.y = h * 0.2;
  group.add(water);
}

function createArbor(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const mat = createMaterial(color || '#92400e', 0.85, 0.0);
  const postW = 6;
  // 4 posts
  for (const [x, z] of [[-w/2, -d/2], [w/2, -d/2], [-w/2, d/2], [w/2, d/2]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(postW, h, postW), mat);
    post.position.set(x, h / 2, z);
    group.add(post);
  }
  // Cross beams on top
  for (let i = 0; i < 4; i++) {
    const z = -d / 2 + (d / 3) * i;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(w + 20, 4, 4), mat);
    beam.position.set(0, h, z);
    group.add(beam);
  }
}

function createDeckPatio(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const mat = createMaterial(color || WOOD_BROWN, 0.8, 0.05);
  const plankW = 8; const gap = 1;
  const numPlanks = Math.max(1, Math.floor(w / (plankW + gap)));
  const totalW = numPlanks * plankW + (numPlanks - 1) * gap;
  for (let i = 0; i < numPlanks; i++) {
    const xPos = -totalW / 2 + plankW / 2 + i * (plankW + gap);
    const plank = new THREE.Mesh(new THREE.BoxGeometry(plankW, h, d), mat);
    plank.position.set(xPos, h / 2, 0);
    group.add(plank);
  }
}

/**
 * A bullet security camera on a wall bracket: the plate at the back (-Z), the
 * housing looking forward (+Z) and a little down, with a sun shield and a dark lens.
 * Turn the object to aim it; its elevation sets the mounting height.
 */
function createSecurityCamera(group: THREE.Group, w: number, d: number, h: number, color: string): void {
  const body = createMaterial(color || '#e5e7eb', 0.4, 0.1);
  const dark = createMaterial('#111827', 0.2, 0.3);
  const lens = createMaterial('#1e3a5f', 0.05, 0.6);
  addBox(group, body, w * 0.8, h * 0.9, 1.5, 0, h * 0.05, -d / 2 + 0.75); // wall plate
  addBox(group, body, w * 0.25, w * 0.25, d * 0.3, 0, h * 0.45, -d / 2 + 1.5 + d * 0.15); // arm
  const head = new THREE.Group();
  head.position.set(0, h * 0.55, -d / 2 + 1.5 + d * 0.3);
  head.rotation.x = 0.3; // looks slightly down
  group.add(head);
  const r = Math.min(w, h) * 0.38, len = d * 0.62;
  const housing = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 20), body);
  housing.rotation.x = Math.PI / 2; housing.position.z = len / 2; head.add(housing);
  const shield = new THREE.Mesh(new THREE.BoxGeometry(r * 2.3, 0.8, len * 1.08), body);
  shield.position.set(0, r + 0.6, len * 0.55); head.add(shield);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r * 0.92, 0.8, 20), dark);
  ring.rotation.x = Math.PI / 2; ring.position.z = len + 0.2; head.add(ring);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(r * 0.55, 20), lens);
  glass.position.z = len + 0.65; head.add(glass);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), glowMaterial('#ef4444', 0.8));
  led.position.set(r * 0.62, -r * 0.45, len + 0.6); head.add(led);
}
