import type { Project, Floor, Wall, Door, Window, FurnitureItem, Point } from '$lib/models/types';
import { get } from 'svelte/store';
import { t } from '$lib/i18n';
import { templateLabels } from '$lib/i18n/templateLabels';
import { defaultFloorName } from './floors';

function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

export interface HouseTemplate {
  name: string;
  description: string;
  icon: string;
  area: string;
  tags: string[];
  create: () => Project;
}

/** Template plans are named in the interface language of the moment they are created (#29). */
function makeProject(name: string, floor: Floor): Project {
  const label = templateLabels[name];
  return {
    id: uid(),
    name: label ? get(t)(label.name) : name,
    floors: [floor],
    activeFloorId: floor.id,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

function makeFloor(walls: Wall[], doors: Door[], windows: Window[], furniture: FurnitureItem[] = []): Floor {
  const id = uid();
  return {
    id,
    name: defaultFloorName(0),
    level: 0,
    walls,
    rooms: [],
    doors,
    windows,
    furniture,
    stairs: [],
    columns: [],
    guides: [],
    measurements: [],
    annotations: [],
    textAnnotations: [],
    groups: [],
  };
}

// Helper: create a rectangular room from walls, returning wall IDs for door/window placement
// All coordinates in cm. Origin top-left.
function rectWalls(x: number, y: number, w: number, h: number, thickness = 15, height = 280): Wall[] {
  const tl = { x, y };
  const tr = { x: x + w, y };
  const br = { x: x + w, y: y + h };
  const bl = { x, y: y + h };
  return [
    { id: uid(), start: tl, end: tr, thickness, height, startHeight: height, endHeight: height, color: '#444444' }, // top
    { id: uid(), start: tr, end: br, thickness, height, startHeight: height, endHeight: height, color: '#444444' }, // right
    { id: uid(), start: br, end: bl, thickness, height, startHeight: height, endHeight: height, color: '#444444' }, // bottom
    { id: uid(), start: bl, end: tl, thickness, height, startHeight: height, endHeight: height, color: '#444444' }, // left
  ];
}

function wall(x1: number, y1: number, x2: number, y2: number, thickness = 15, height = 280): Wall {
  return { id: uid(), start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness, height, startHeight: height, endHeight: height, color: '#444444' };
}

type Side = 'up' | 'down' | 'left' | 'right';
const SIDE: Record<Side, Point> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const OUTER = 30; // outer walls, cm
const INNER = 12; // inner walls, cm

/** Where along `w` the point `at` lies: `at` is an x on a horizontal wall and a y on a vertical one. */
function along(w: Wall, at: number): number {
  const horizontal = Math.abs(w.end.x - w.start.x) > Math.abs(w.end.y - w.start.y);
  const length = Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y);
  return Math.abs(at - (horizontal ? w.start.x : w.start.y)) / length;
}

/** A door centred at `at`, whose leaf opens into the room on side `opens`, hinged on side `hinge`. */
function door(w: Wall, at: number, width: number, opens: Side, hinge: Side, type: Door['type'] = 'single'): Door {
  const dx = w.end.x - w.start.x, dy = w.end.y - w.start.y;
  const o = SIDE[opens], h = SIDE[hinge];
  return {
    id: uid(), wallId: w.id, position: along(w, at), width, height: type === 'garage' ? 225 : 210, type,
    // The leaf opens toward the wall's left-hand normal (-dy, dx) unless flipped; 'left' hinges at the wall's end side.
    swingDirection: dx * h.x + dy * h.y > 0 ? 'left' : 'right',
    flipSide: -dy * o.x + dx * o.y < 0,
  };
}

function win(w: Wall, at: number, width = 120, type: Window['type'] = 'standard'): Window {
  return { id: uid(), wallId: w.id, position: along(w, at), width, height: 130, sillHeight: 90, type };
}

/** A piece of furniture centred at (x, y) whose front faces `facing`: a sofa faces where you look from it. */
function furniture(catalogId: string, x: number, y: number, facing: Side = 'down'): FurnitureItem {
  const rotation = { down: 0, left: 90, up: 180, right: 270 }[facing];
  return { id: uid(), catalogId, position: { x, y }, rotation, scale: { x: 1, y: 1, z: 1 } };
}

// The templates follow common German floor plans: a hallway of at least 1.2 m, bathrooms of
// 5–10 m², bedrooms of 12–18 m², doors that open into the room and never into each other, and
// furniture outside every door swing with at least 60 cm to walk to it
// (tests/house-template-openings.test.ts checks this for every template).

// ─── Template 1: Studio Apartment (~38 m²) ───
function createStudioApartment(): Project {
  const outer = rectWalls(0, 0, 800, 560, OUTER);
  const split = wall(260, 0, 260, 560, INNER);   // hallway and bathroom | main room
  const bathBottom = wall(0, 240, 260, 240, INNER);
  const walls = [...outer, split, bathBottom];

  const doors: Door[] = [
    door(outer[2], 130, 90, 'up', 'left'),        // front door into the hallway
    door(bathBottom, 130, 80, 'up', 'right'),     // bathroom
    door(split, 400, 90, 'right', 'down'),        // main room
  ];
  const windows: Window[] = [
    win(outer[0], 130, 60),                       // bathroom
    win(outer[0], 480, 120),                      // living
    win(outer[1], 330, 120),                      // sleeping
    win(outer[2], 680, 120),                      // dining
  ];
  const fur: FurnitureItem[] = [
    furniture('storage', 40, 380, 'right'),       // hallway
    furniture('toilet', 47.5, 70, 'right'),
    furniture('sink_b', 37.5, 160, 'right'),
    furniture('shower', 209, 60, 'down'),
    furniture('wardrobe', 340, 45),
    furniture('loveseat', 308.5, 250, 'right'),
    furniture('bed_queen', 685, 120, 'left'),
    furniture('dining_table', 470, 320),
    furniture('dining_chair', 440, 382.5, 'up'),
    furniture('dining_chair', 500, 382.5, 'up'),
    furniture('counter', 340, 515, 'up'),
    furniture('stove', 430, 515, 'up'),
    furniture('sink_k', 490, 522.5, 'up'),
    furniture('fridge', 555, 510, 'up'),
  ];
  return makeProject('Studio Apartment', makeFloor(walls, doors, windows, fur));
}

// ─── Template 2: 1-Bedroom Apartment (~62 m²) ───
function createOneBedroom(): Project {
  const outer = rectWalls(0, 0, 1000, 700, OUTER);
  const mid = wall(0, 420, 1000, 420, INNER);        // bedroom and living | bathroom, hallway, kitchen
  const bedRight = wall(420, 0, 420, 420, INNER);
  const bathRight = wall(280, 420, 280, 700, INNER);
  const kitchenLeft = wall(560, 420, 560, 700, INNER);
  const walls = [...outer, mid, bedRight, bathRight, kitchenLeft];

  const doors: Door[] = [
    door(outer[2], 420, 90, 'up', 'left'),         // front door into the hallway
    door(mid, 345, 80, 'up', 'left'),              // bedroom
    door(mid, 490, 90, 'up', 'right'),             // living room
    door(kitchenLeft, 520, 80, 'right', 'up'),     // kitchen
    door(bathRight, 520, 80, 'left', 'up'),        // bathroom
  ];
  const windows: Window[] = [
    win(outer[0], 215, 140),                       // bedroom
    win(outer[0], 700, 160),                       // living room
    win(outer[1], 520, 100),                       // kitchen
    win(outer[2], 140, 60),                        // bathroom
  ];
  const fur: FurnitureItem[] = [
    furniture('bed_queen', 215, 115),
    furniture('nightstand', 110, 35),
    furniture('nightstand', 320, 35),
    furniture('wardrobe', 45, 310, 'right'),
    furniture('sofa', 940, 215, 'left'),
    furniture('coffee_table', 820, 215, 'left'),
    furniture('tv_stand', 448.5, 215, 'right'),
    furniture('counter', 735, 655, 'up'),
    furniture('sink_k', 825, 662.5, 'up'),
    furniture('stove', 885, 655, 'up'),
    furniture('fridge', 950, 650, 'up'),
    furniture('dining_table', 760, 500),
    furniture('dining_chair', 677.5, 500, 'right'),
    furniture('dining_chair', 842.5, 500, 'left'),
    furniture('bathtub', 100, 647.5, 'up'),
    furniture('washer', 230, 655, 'up'),
    furniture('toilet', 47.5, 460, 'right'),
    furniture('sink_b', 37.5, 545, 'right'),
  ];
  return makeProject('1-Bedroom Apartment', makeFloor(walls, doors, windows, fur));
}

// ─── Template 3: 2-Bedroom House (~100 m², bungalow) ───
function createTwoBedroom(): Project {
  const outer = rectWalls(0, 0, 1200, 900, OUTER);
  const hallTop = wall(0, 400, 1200, 400, INNER);    // bedrooms and bathroom | hallway
  const hallBottom = wall(0, 540, 1200, 540, INNER); // hallway | kitchen and living room
  const bed1Right = wall(440, 0, 440, 400, INNER);
  const bathRight = wall(680, 0, 680, 400, INNER);
  const kitchenRight = wall(400, 540, 400, 900, INNER);
  const walls = [...outer, hallTop, hallBottom, bed1Right, bathRight, kitchenRight];

  const doors: Door[] = [
    door(outer[3], 470, 90, 'right', 'down'),       // front door into the hallway
    door(hallTop, 300, 90, 'up', 'left'),           // bedroom 1
    door(hallTop, 560, 80, 'up', 'right'),          // bathroom
    door(hallTop, 800, 90, 'up', 'left'),           // bedroom 2
    door(hallBottom, 250, 90, 'down', 'left'),      // kitchen
    door(hallBottom, 600, 90, 'down', 'left'),      // living room
  ];
  const windows: Window[] = [
    win(outer[0], 200, 150),                        // bedroom 1
    win(outer[0], 560, 80),                         // bathroom
    win(outer[0], 935, 150),                        // bedroom 2
    win(outer[1], 200, 120),                        // bedroom 2
    win(outer[1], 720, 150),                        // living room
    win(outer[2], 1000, 200),                       // living room
    win(outer[3], 720, 120),                        // kitchen
  ];
  const fur: FurnitureItem[] = [
    furniture('bed_queen', 200, 115),
    furniture('nightstand', 95, 35),
    furniture('nightstand', 305, 35),
    furniture('wardrobe', 404, 120, 'left'),
    furniture('wardrobe', 404, 240, 'left'),
    furniture('bathtub', 531, 52.5),
    furniture('toilet', 641.5, 220, 'left'),
    furniture('sink_b', 468.5, 190, 'right'),
    furniture('bed_queen', 935, 115),
    furniture('nightstand', 830, 35),
    furniture('nightstand', 1040, 35),
    furniture('desk', 721, 200, 'right'),
    furniture('wardrobe', 1060, 364, 'up'),
    furniture('counter', 75, 855, 'up'),
    furniture('sink_k', 165, 862.5, 'up'),
    furniture('stove', 225, 855, 'up'),
    furniture('dishwasher', 285, 855, 'up'),
    furniture('fridge', 350, 850, 'up'),
    furniture('dining_table', 150, 680),
    furniture('dining_chair', 67.5, 680, 'right'),
    furniture('dining_chair', 232.5, 680, 'left'),
    furniture('sofa', 800, 840, 'up'),
    furniture('coffee_table', 800, 730),
    furniture('tv_stand', 800, 568.5),
    furniture('chair', 1050, 740, 'left'),
  ];
  return makeProject('2-Bedroom House', makeFloor(walls, doors, windows, fur));
}

// ─── Template 4: Open Concept Home (~120 m²) ───
function createOpenConcept(): Project {
  const outer = rectWalls(0, 0, 1300, 1000, OUTER);
  const livingBottom = wall(0, 650, 800, 650, INNER);  // living, kitchen, dining | hall, bathroom 2, utility
  const livingRight = wall(800, 0, 800, 1000, INNER);  // | hallway
  const roomsLeft = wall(940, 0, 940, 1000, INNER);    // hallway | bedrooms and bathroom 1
  const bed1Bottom = wall(940, 450, 1300, 450, INNER);
  const bed2Top = wall(940, 650, 1300, 650, INNER);
  const hallRight = wall(400, 650, 400, 1000, INNER);
  const utilityLeft = wall(640, 650, 640, 1000, INNER);
  const walls = [...outer, livingBottom, livingRight, roomsLeft, bed1Bottom, bed2Top, hallRight, utilityLeft];

  const doors: Door[] = [
    door(outer[2], 150, 90, 'up', 'left'),          // front door into the hall
    door(livingBottom, 300, 90, 'up', 'right'),     // hall to living
    door(hallRight, 820, 80, 'right', 'up'),        // bathroom 2
    door(livingBottom, 720, 80, 'down', 'left'),    // utility room
    door(livingRight, 200, 90, 'right', 'up'),      // living to hallway
    door(roomsLeft, 380, 90, 'right', 'down'),      // bedroom 1
    door(roomsLeft, 550, 80, 'right', 'up'),        // bathroom 1
    door(roomsLeft, 720, 90, 'right', 'up'),        // bedroom 2
  ];
  const windows: Window[] = [
    win(outer[0], 650, 200),                        // living
    win(outer[0], 870, 80),                         // hallway
    win(outer[3], 380, 200),                        // dining
    win(outer[1], 120, 100),                        // bedroom 1
    win(outer[1], 550, 60),                         // bathroom 1
    win(outer[1], 900, 100),                        // bedroom 2
    win(outer[2], 520, 60),                         // bathroom 2
  ];
  const fur: FurnitureItem[] = [
    furniture('fridge', 50, 50),
    furniture('counter', 145, 45),
    furniture('sink_k', 235, 37.5),
    furniture('dishwasher', 295, 45),
    furniture('stove', 355, 45),
    furniture('counter', 445, 45),
    furniture('dining_table', 300, 380),
    furniture('dining_chair', 270, 317.5),
    furniture('dining_chair', 330, 317.5),
    furniture('dining_chair', 270, 442.5, 'up'),
    furniture('dining_chair', 330, 442.5, 'up'),
    furniture('sofa', 525, 450, 'right'),
    furniture('coffee_table', 640, 460, 'right'),
    furniture('tv_stand', 771.5, 460, 'left'),
    furniture('wardrobe', 45, 760, 'right'),
    furniture('shower', 589, 701, 'left'),
    furniture('toilet', 601.5, 810, 'left'),
    furniture('sink_b', 550, 962.5, 'up'),
    furniture('washer', 764, 820, 'left'),
    furniture('dryer', 764, 880, 'left'),
    furniture('bed_queen', 1115, 115),
    furniture('nightstand', 1010, 35),
    furniture('nightstand', 1220, 35),
    furniture('wardrobe', 1255, 310, 'left'),
    furniture('bathtub', 1247.5, 550, 'left'),
    furniture('toilet', 1100, 488.5),
    furniture('sink_b', 1150, 621.5, 'up'),
    furniture('bed_queen', 1115, 885, 'up'),
    furniture('wardrobe', 1255, 740, 'left'),
  ];
  return makeProject('Open Concept Home', makeFloor(walls, doors, windows, fur));
}

// ─── Template 5: L-Shaped House (~140 m² and a garage) ───
function createLShaped(): Project {
  const top = wall(0, 0, 1400, 0, OUTER);
  const right = wall(1400, 0, 1400, 950, OUTER);
  const bottom = wall(1400, 950, 600, 950, OUTER);
  const wingRight = wall(600, 950, 600, 1500, OUTER);
  const wingBottom = wall(600, 1500, 0, 1500, OUTER);
  const left = wall(0, 1500, 0, 0, OUTER);
  const hallTop = wall(0, 420, 1400, 420, INNER);       // bedrooms and bathroom | hallway
  const hallBottom = wall(0, 560, 1400, 560, INNER);    // hallway | living and entrance
  const child1Right = wall(360, 0, 360, 420, INNER);
  const child2Right = wall(720, 0, 720, 420, INNER);
  const bathRight = wall(980, 0, 980, 420, INNER);
  const entranceLeft = wall(1000, 560, 1000, 950, INNER);
  const showerLeft = wall(1230, 560, 1230, 950, INNER);
  const wingTop = wall(0, 950, 600, 950, INNER);        // living | garage and utility
  const garageRight = wall(380, 950, 380, 1500, INNER);
  const walls = [top, right, bottom, wingRight, wingBottom, left, hallTop, hallBottom, child1Right, child2Right,
    bathRight, entranceLeft, showerLeft, wingTop, garageRight];

  const doors: Door[] = [
    door(bottom, 1125, 90, 'up', 'left'),            // front door into the entrance
    door(hallBottom, 1125, 90, 'up', 'right'),       // entrance to hallway
    door(showerLeft, 700, 80, 'right', 'up'),        // shower room
    door(entranceLeft, 750, 90, 'left', 'up'),       // entrance to living
    door(hallBottom, 300, 90, 'down', 'left'),       // hallway to living
    door(hallTop, 260, 90, 'up', 'right'),           // child 1
    door(hallTop, 460, 90, 'up', 'left'),            // child 2
    door(hallTop, 850, 80, 'up', 'right'),           // bathroom
    door(hallTop, 1060, 90, 'up', 'left'),           // parents
    door(wingTop, 490, 80, 'down', 'right'),         // utility room
    door(garageRight, 1300, 90, 'left', 'down'),     // utility to garage
    door(wingBottom, 190, 250, 'up', 'left', 'garage'), // garage door
  ];
  const windows: Window[] = [
    win(top, 180, 120),                              // child 1
    win(top, 540, 120),                              // child 2
    win(top, 850, 80),                               // bathroom
    win(top, 1185, 150),                             // parents
    win(right, 120, 100),                            // parents
    win(right, 760, 60),                             // shower room
    win(bottom, 750, 200),                           // living
    win(left, 720, 100),                             // kitchen
    win(left, 1200, 100),                            // garage
    win(wingRight, 1300, 60),                        // utility
  ];
  const fur: FurnitureItem[] = [
    furniture('bed_twin', 65, 115),
    furniture('desk', 319, 130, 'left'),
    furniture('wardrobe', 90, 384, 'up'),
    furniture('bed_twin', 664, 115),
    furniture('desk', 401, 130, 'right'),
    furniture('wardrobe', 620, 384, 'up'),
    furniture('bathtub', 811, 52.5),
    furniture('toilet', 941.5, 220, 'left'),
    furniture('sink_b', 748.5, 200, 'right'),
    furniture('bed_queen', 1185, 115),
    furniture('nightstand', 1080, 35),
    furniture('nightstand', 1290, 35),
    furniture('wardrobe', 1355, 270, 'left'),
    furniture('fridge', 50, 625, 'right'),
    furniture('counter', 45, 720, 'right'),
    furniture('sink_k', 37.5, 810, 'right'),
    furniture('stove', 45, 870, 'right'),
    furniture('dining_table', 300, 760),
    furniture('dining_chair', 270, 697.5),
    furniture('dining_chair', 330, 697.5),
    furniture('dining_chair', 270, 822.5, 'up'),
    furniture('dining_chair', 330, 822.5, 'up'),
    furniture('sofa', 750, 890, 'up'),
    furniture('coffee_table', 750, 770),
    furniture('tv_stand', 750, 588.5),
    furniture('wardrobe', 1036, 875, 'right'),
    furniture('toilet', 1352.5, 620, 'left'),
    furniture('sink_b', 1362.5, 700, 'left'),
    furniture('shower', 1281, 890, 'up'),
    furniture('washer', 555, 1100, 'left'),
    furniture('dryer', 555, 1160, 'left'),
    furniture('car_sedan', 180, 1220),
  ];
  return makeProject('L-Shaped House', makeFloor(walls, doors, windows, fur));
}

export const houseTemplates: HouseTemplate[] = [
  {
    name: 'Studio Apartment',
    description: 'Open plan living/kitchen, bathroom, closet',
    icon: '🏢',
    area: '~38m²',
    tags: ['apartment', 'small', 'open-plan'],
    create: createStudioApartment,
  },
  {
    name: '1-Bedroom Apartment',
    description: 'Bedroom, living room, kitchen, bathroom',
    icon: '🏠',
    area: '~62m²',
    tags: ['apartment', 'medium'],
    create: createOneBedroom,
  },
  {
    name: '2-Bedroom House',
    description: '2 bedrooms, living room, kitchen, bathroom, hallway',
    icon: '🏡',
    area: '~100m²',
    tags: ['house', 'family'],
    create: createTwoBedroom,
  },
  {
    name: 'Open Concept Home',
    description: 'Large open living/kitchen/dining, 2 bedrooms, 2 bathrooms',
    icon: '✨',
    area: '~120m²',
    tags: ['house', 'modern', 'open-plan'],
    create: createOpenConcept,
  },
  {
    name: 'L-Shaped House',
    description: 'L-shaped layout with garage, 3 bedrooms, 2 bathrooms',
    icon: '🏘️',
    area: '~140m²',
    tags: ['house', 'large', 'garage'],
    create: createLShaped,
  },
];
