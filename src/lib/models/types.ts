import type { Plant } from '$lib/utils/plants';
import type { Roof } from '$lib/utils/roof';
import type { Building, Site } from '$lib/utils/buildings';
export interface Point { x: number; y: number; }

/** Shared item metadata. Null explicitly clears a retained native value. */
export interface ItemDetails {
  note?: string | null;
  price?: number | null;
  photos?: string[];
  material?: string | null;
  roomType?: string | null;
  ceilingHeight?: number | null; // centimetres; on a room, the walls around it follow it
}
export type DetailKind = 'walls' | 'doors' | 'windows' | 'furniture' | 'rooms';
export type DetailTarget = { floorId: string; kind: DetailKind; id: string };
export type PackageMapping = { id: string; kind: string; webId: string; floorId?: string }[];
export interface ProjectPackageState {
  version: 1;
  furnitureCategoriesVersion?: 1;
  native: Record<string, any>;
  mapping: PackageMapping;
  assets: Record<string, string>; // assets/<filename> → base64 bytes, one copy per file
}

/** What a wall is built of; it matters for radio, heat and sound, not for drawing (#238). */
export const WALL_MATERIALS = ['drywall', 'wood', 'glass', 'aerated_concrete', 'brick', 'sand_lime', 'concrete', 'metal'] as const;
export type WallMaterial = (typeof WALL_MATERIALS)[number];

/** What the slab under a floor is built of (#238). */
export const SLAB_MATERIALS = ['concrete', 'wood'] as const;
export type SlabMaterial = (typeof SLAB_MATERIALS)[number];

/** What an insulation layer in a floor or ceiling is made of. */
export const INSULATION_MATERIALS = ['eps', 'xps', 'mineral_wool', 'wood_fibre', 'pur', 'cellulose', 'impact_sound'] as const;
export type InsulationMaterial = (typeof INSULATION_MATERIALS)[number];

/** An insulation layer of a whole floor: what it is made of and how thick it is (cm). Either may be unknown. */
export interface Insulation {
  material?: InsulationMaterial;
  thickness?: number;
}

/** What a layer in a floor's build-up is made of (#354), from the floor finish down to the ceiling below. */
export const BUILD_UP_MATERIALS = [
  'finish', 'cement_screed', 'heating_screed', 'anhydrite_screed', 'dry_screed', 'separating_layer',
  'impact_sound', 'eps', 'xps', 'mineral_wool', 'wood_fibre', 'pur', 'cellulose',
  'concrete', 'timber_joists', 'boards', 'plaster', 'gypsum_board', 'blinding',
  'damp_proofing', 'vapour_barrier', 'levelling_fill', 'pugging', 'battens',
] as const;
export type BuildUpMaterial = (typeof BUILD_UP_MATERIALS)[number];

/**
 * One layer between a floor's surface and the ceiling of the room below (#354): what it is made of, how
 * thick it is (cm) and whether it belongs to the floor build-up of this floor or to the ceiling under it.
 */
export interface BuildUpLayer {
  material: BuildUpMaterial;
  thickness: number;
  part: 'floor' | 'ceiling';
}

export interface Wall {
  details?: ItemDetails;
  id: string;
  start: Point;
  end: Point;
  thickness: number;
  height: number;
  /** Endpoint heights in centimetres. Missing values use the legacy height. */
  startHeight?: number;
  endHeight?: number;
  color: string;
  /** Optional quadratic bezier control point for curved walls */
  curvePoint?: Point;
  texture?: string;
  /** Interior-specific overrides (if different from exterior) */
  interiorColor?: string;
  interiorTexture?: string;
  /** Exterior-specific overrides */
  exteriorColor?: string;
  exteriorTexture?: string;
  /** Web editor only: the wall cannot be moved, resized, reshaped or deleted. Absent = unlocked. */
  locked?: boolean;
  /** What it is built of; not set unless someone said. */
  material?: WallMaterial;
  /** The height was set for this wall alone; absent, it follows its room's and floor's room height. */
  ownHeight?: true;
  /**
   * The free edge of a balcony, roof terrace or terrace (#337) instead of a wall: a railing of
   * bars, glass or metal, a solid parapet, a fence, or open. Absent: an ordinary wall.
   */
  edge?: WallEdge;
}

export const WALL_EDGES = ['bars', 'glass', 'metal', 'parapet', 'fence', 'open'] as const;
export type WallEdge = (typeof WALL_EDGES)[number];

export function validWallHeight(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function getWallStartHeight(wall: Wall): number {
  return validWallHeight(wall.startHeight) ? wall.startHeight : validWallHeight(wall.height) ? wall.height : 280;
}

export function getWallEndHeight(wall: Wall): number {
  return validWallHeight(wall.endHeight) ? wall.endHeight : validWallHeight(wall.height) ? wall.height : 280;
}

export function getWallHeightAt(wall: Wall, t: number): number {
  const s = getWallStartHeight(wall);
  const e = getWallEndHeight(wall);
  const clampedT = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0));
  return s + (e - s) * clampedT;
}


export type RoomCategory = 'indoor' | 'outdoor' | 'garage' | 'utility';

export type FloorFinishMaterial = 'wood' | 'laminate' | 'vinyl' | 'tile' | 'stone' | 'carpet' | 'concrete';
export type FloorFinishPattern = 'plain' | 'planks' | 'herringbone' | 'grid' | 'checkerboard' | 'running-bond';
/** A floor described by what it is made of, how it is laid and its colours. Takes the place of `floorTexture` when set. */
export interface FloorFinish {
  material: FloorFinishMaterial;
  pattern: FloorFinishPattern;
  /** First colour, then the second one for two-colour patterns (other checkerboard tiles, joints). Hex `#rrggbb`. */
  colors: string[];
}

export interface Room {
  /** Enclosed opening through this floor's slab; excluded from usable floor area. */
  floorOpening?: boolean;
  details?: ItemDetails;
  id: string;
  name: string;
  walls: string[];
  floorTexture: string;
  /** Material, pattern and colours of the floor; when set it is drawn instead of `floorTexture`. */
  floor?: FloorFinish;
  area: number;
  color?: string;
  roomType?: RoomCategory;
  /** Colour of every wall side facing this room, unless that side has its own colour (#26). */
  wallColor?: string;
  /** Custom label position offset from centroid (in world units) */
  labelOffset?: Point;
}

export interface Door {
  details?: ItemDetails;
  id: string;
  wallId: string;
  position: number; // 0-1 along wall
  width: number;
  height: number;
  type: 'single' | 'double' | 'sliding' | 'french' | 'pocket' | 'bifold' | 'opening' | 'garage';
  swingDirection: 'left' | 'right';
  flipSide: boolean; // flip which side of wall the door opens to (vertical flip)
  /** Hex colour for the door frame and, on glazed doors, the leaf frames. Defaults per type. */
  frameColor?: string;
  /** Leaf design for single and double doors. Defaults to 'slab'. */
  leafStyle?: 'slab' | 'shaker' | 'glazedShaker' | 'victorian' | 'glazedVictorian' | 'glazed';
}

export interface Window {
  details?: ItemDetails;
  id: string;
  wallId: string;
  position: number; // 0-1 along wall
  width: number;
  height: number;
  sillHeight: number;
  type: 'standard' | 'fixed' | 'casement' | 'sliding' | 'bay';
}

export interface FurnitureItem {
  /** Project-owned model; catalogId remains a portable procedural fallback. */
  customModelId?: string;
  details?: ItemDetails;
  id: string;
  catalogId: string;
  /** The person's own name for this piece, e.g. "Fuse box cellar"; shown instead of the catalogue name. */
  name?: string;
  /** Original unsupported import category, used only by the imported_object preview. */
  sourceCategory?: string;
  /** The host's id of the object this piece was placed from in embed mode (docs/embedding.md), e.g. a
   *  package element; kept so the host knows the piece again when the plan comes back. */
  hostId?: string;
  position: Point;
  rotation: number;
  scale: { x: number; y: number; z: number };
  // Per-item overrides (optional — falls back to catalog defaults)
  color?: string;
  width?: number;   // cm
  depth?: number;   // cm
  height?: number;  // cm
  /** Height of the item's bottom above its floor in cm (wall-mounted TV, plant on a table).
   *  Omitted means the catalog default: 0, except wall/ceiling decor and lights (furnitureElevation.ts). */
  elevation?: number;
  /** Tilt in degrees (0 = as modelled, up to 90): a turn about the item's width axis at its lower front
   *  edge, raising its back edge, e.g. a solar module on a stand. */
  tilt?: number;
  material?: string; // material name/id
  /** Colour per named part of a custom model (its colorSlots), material name → "#rrggbb". */
  slotColors?: Record<string, string>;
  /** Optional parts of a custom model (its optionalParts) switched against their default, node name → shown. */
  parts?: Record<string, boolean>;
  locked?: boolean;
  /** Trees, bushes, beds and other plants: species, year planted, water and sun (#241). */
  plant?: Plant;
  /** A downpipe: the item on the same floor it empties into, e.g. a rain barrel (#242); unset: the ground. */
  drainsTo?: string;
  /** A sink, toilet, washing machine …: height of its drain outlet above the floor in cm; unset: the usual one. */
  drainHeight?: number;
}

export interface ElementGroup {
  id: string;
  elementIds: string[];
}

export type StairType = 'straight' | 'l-shaped' | 'u-shaped' | 'spiral' | 'winder';

export interface Stair {
  id: string;
  position: Point;
  rotation: number;
  width: number;   // default 100cm
  depth: number;   // default 300cm
  riserCount: number; // default 14
  direction: 'up' | 'down';
  stairType: StairType; // default 'straight'
  /** Total rise in cm. Unset: automatic, to the neighbouring floor (260 without one). */
  height?: number;
  /** Mirrored left to right: an L turns the other way, a U returns on the other side, a spiral winds the other way. */
  flipped?: boolean;
  /** Keeps the floor it reaches closed, e.g. a loft ladder under a hatch: no opening is cut over it. */
  closedAbove?: boolean;
  /** Winder stair: the steps that turn in the corner (2 to 6). Unset: 3. */
  winders?: number;
}

export interface Column {
  id: string;
  position: Point;
  rotation: number;
  shape: 'round' | 'square';
  diameter: number;  // cm (for round) or side length (for square)
  height: number;    // cm
  color: string;
}

export interface Measurement {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Annotation {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label?: string;
  offset: number; // perpendicular offset for dimension line (default 40)
}

export interface TextAnnotation {
  id: string;
  x: number;
  y: number;
  text: string;
  fontSize: number;
  color: string;
  rotation: number;
}

export interface GuideLine {
  id: string;
  orientation: 'horizontal' | 'vertical';
  position: number; // world coordinate (x for vertical, y for horizontal)
}

export interface BackgroundImage {
  dataUrl: string;
  position: Point;
  scale: number;
  opacity: number;
  rotation: number;
  locked: boolean;
}

/** A placed 2D entourage symbol (person, car, tree, …) for presentation plans */
export interface EntourageItem {
  id: string;
  defId: string; // id of a built-in EntourageDef or a project CustomEntourageDef
  position: Point; // center, world cm
  width: number; // real-world width in cm
  rotation: number; // degrees
  opacity?: number; // 0–1, default 1
  locked?: boolean;
}

/** User-uploaded PNG entourage symbol, stored on the project */
export interface CustomEntourageDef {
  id: string;
  name: string;
  dataUrl: string; // PNG as data URL
  aspect: number; // height / width
}

/** What a service line carries (#83). */
export type ServiceLineKind = 'electrical' | 'water' | 'heating' | 'gas' | 'air' | 'ventilation' | 'conduit' | 'network' | 'phone' | 'other';
/** Where it runs: in a wall, under the floor, in the ceiling, in the ground outside, or on the surface. */
/** `eave`: along the eave of a roof, on top of the walls, as a gutter does (#343). */
export type ServiceLineRun = 'wall' | 'floor' | 'ceiling' | 'ground' | 'surface' | 'eave';
/** What a water line carries (#340): drinking water cold or hot, or waste water. */
/** `rain`: rainwater, in gutters, downpipe connections and pipes to a cistern (#343). */
export type ServiceLineMedium = 'cold' | 'hot' | 'waste' | 'rain';

/** A pipe, cable or conduit drawn from point to point, on a layer of its kind. */
export interface ServiceLine {
  id: string;
  kind: ServiceLineKind;
  /** Only with kind `water` (#340); unset is water in general. */
  medium?: ServiceLineMedium;
  /**
   * In a wall, the face it is chased into (#341), left or right of the direction it was drawn in,
   * or both faces; unset is the middle of the wall.
   */
  side?: 'left' | 'right' | 'both';
  /** Plan points in cm, at least two. */
  points: Point[];
  /** Height above the floor surface in cm; below zero under the floor or in the ground. */
  height: number;
  run?: ServiceLineRun;
  /** Outer diameter in cm; omitted means the usual size of the kind. */
  diameter?: number;
  /** What runs through it, e.g. "speaker cable" in a conduit, or "empty". */
  content?: string;
  note?: string;
  /** Indices of points marked as a junction box. */
  junctions?: number[];
  /** Indices of points where the line is interrupted or blocked. */
  breaks?: number[];
  /** The host's id of the connection this line carries, e.g. a circuit to a light (#236). */
  connection?: string;
  /** Suggested by the editor and not yet confirmed (#240): a first guess, drawn lighter. */
  suggested?: boolean;
  /** The end the water runs to (#343), shown as an arrow: a gutter's or a drain's fall. */
  fall?: 'start' | 'end';
  /** Rainwater gutters only (#343): half-round or box section; the nominal size is `diameter`. */
  profile?: 'halfRound' | 'box';
}

/**
 * A riser (#340): a line that runs straight up through floors of one building, at one plan point.
 * Kept on its lowest floor and shown on every floor up to `toFloorId`.
 */
export interface ServiceRiser {
  id: string;
  kind: ServiceLineKind;
  /** Only with kind `water`, as on a line. */
  medium?: ServiceLineMedium;
  position: Point;
  /** The highest floor it reaches, in the same building; this floor is the lowest. */
  toFloorId: string;
  /** Outer diameter in cm; omitted means the usual size of the kind. */
  diameter?: number;
  /** Where it comes out of the wall or floor: height above that floor's surface in cm, by floor id. */
  outlets?: Record<string, number>;
  note?: string;
}

export interface Floor {
  id: string;
  name: string;
  level: number;
  /** Floor surface above ground in cm; omitted in legacy projects (level × 300). */
  elevation?: number;
  /** Room slab depth below the floor surface in cm; defaults to 5. */
  slabThickness?: number;
  /** What that slab is built of; not set unless someone said. */
  slabMaterial?: SlabMaterial;
  /** Insulation in the floor build-up of this floor (under the screed), for the whole floor. */
  floorInsulation?: Insulation;
  /** Insulation of this floor's ceiling (towards the floor above or the roof), for the whole floor. */
  ceilingInsulation?: Insulation;
  /**
   * The layers from this floor's surface down to the ceiling of the room below, top first (#354). When set,
   * they give `slabThickness` (their sum), `slabMaterial` and `floorInsulation`.
   */
  buildUp?: BuildUpLayer[];
  /** Room height in cm: every wall without its own height follows it; defaults to 280 (#27). */
  wallHeight?: number;
  walls: Wall[];
  rooms: Room[];
  doors: Door[];
  windows: Window[];
  furniture: FurnitureItem[];
  stairs: Stair[];
  columns: Column[];
  backgroundImage?: BackgroundImage;
  guides: GuideLine[];
  measurements: Measurement[];
  annotations: Annotation[];
  textAnnotations: TextAnnotation[];
  groups: ElementGroup[];
  entourage?: EntourageItem[];
  /** Pipes, cables and conduits (#83); omitted when the floor has none. */
  serviceLines?: ServiceLine[];
  /** Risers starting on this floor (#340). */
  risers?: ServiceRiser[];
  /** The building this floor belongs to (#203); only set when the project lists `buildings`. */
  buildingId?: string;
  /** The roof on top of this floor's walls (#230). */
  roof?: Roof;
  /**
   * Part roofs (#342) over parts of this floor with nothing of the floor above on them, by room id:
   * a roof changed from the flat default, or null where the part has none. Omitted: all flat.
   */
  partRoofs?: Record<string, Roof | null>;
}

export interface CustomModelDef {
  id: string;
  name: string;
  assetName: string; // filename within projectPackage.assets, without assets/
  sourceFilename: string;
  sha256: string; // digest of original GLB bytes, checked again before loading
  byteLength: number;
  width: number; // cm
  depth: number; // cm
  height: number; // cm
  attribution?: string;
  license?: string;
  sourceUrl?: string;
  /** Parts whose colour people choose, e.g. body and fronts; `slot` names a material in the GLB. */
  colorSlots?: CustomModelColorSlot[];
  /** Parts people switch on or off, e.g. a stool's backrest; `node` names a node in the GLB. */
  optionalParts?: CustomModelOptionalPart[];
  /** One look of an object that comes in several (closed, mirror or glass fronts); models sharing `group` are its looks. */
  variant?: CustomModelVariant;
  /** Doors across its front, so the plan shows how much room they need when open (a cupboard's swing). */
  doors?: CustomModelDoors;
}

/**
 * Doors across the front of a model (+Z in the GLB, the lower edge of its plan symbol), of equal width,
 * left to right as seen from the front: `swing` gives the hinge side of each leaf, `slide` the number of
 * sliding panels. The plan draws a leaf's swing, or the panels' tracks.
 */
export interface CustomModelDoors {
  swing?: ('left' | 'right')[];
  slide?: number;
}

export interface CustomModelOptionalPart {
  node: string;
  name: string;
  /** Shown when placed. */
  on: boolean;
}

export interface CustomModelVariant {
  /** The object the looks belong to, e.g. a host catalog id. */
  group: string;
  key: string;
  name: string;
}

export interface CustomModelColorSlot {
  slot: string;
  name: string;
  /** The first option is the model's default. */
  options: { name: string; color: string }[];
}

/** Sibling planner blocks retained through import and export. Apple capture keys never qualify. */
export const INTERCHANGE_BLOCK_KEYS = ['openkitchen3d', 'openlandscape3d', 'opencatio3d'] as const;
export type InterchangeBlockKey = typeof INTERCHANGE_BLOCK_KEYS[number];

/** Prepared-RoomPlan data the web model cannot hold; utils/interchange.ts re-emits it verbatim. */
export interface InterchangeState {
  version: 1;
  /** Top-level sibling blocks exactly as imported, keyed by INTERCHANGE_BLOCK_KEYS. */
  blocks: Record<string, unknown>;
  /** Object identifier → that object's `attributes` (openkitchen3dRole, sku, plantId, opencatio3dKind, …). */
  attributes?: Record<string, Record<string, unknown>>;
  /** The file's top-level `defaults` object. */
  defaults?: Record<string, unknown>;
  /** The file's top-level `planNotes`. */
  planNotes?: string;
}

/**
 * Web editor only: the project's north direction and its arrow on the 2D plan. One for the whole
 * project, whatever the floor. Absent = north is not set and nothing is drawn.
 */
export interface NorthSetting {
  /** Degrees clockwise from the plan's up direction (−y: the top of the screen and of an exported sheet) to north; 0 ≤ angle < 360. 90 = north points right. */
  angle: number;
  /** False keeps the direction but draws no arrow. Absent = the arrow is shown. */
  showArrow?: boolean;
  /** Centre of the arrow in plan centimetres, the same on every floor. Absent = automatic: beside the top right corner of each floor's plan. */
  position?: Point;
}

/**
 * Web editor only: a named viewpoint of the 3D view that the user can jump back to. Coordinates are
 * plan centimetres like every other element: `x` and `y` as on the 2D plan, `z` the height above the
 * surface of the view's floor (so a view stays right when floor heights change).
 */
export interface SavedView {
  /** Never changes after the view is created, whatever is renamed or updated; unique in the project. */
  id: string;
  /** Shown in the list; the user can change it. */
  name: string;
  /** The floor the view was saved on. A view is removed with its floor. */
  floorId: string;
  /** 'walk' = standing inside at eye height (Walkthrough Mode); 'orbit' = the model seen from outside. */
  mode: 'walk' | 'orbit';
  /** Where the camera is. */
  position: { x: number; y: number; z: number };
  /** The point it looks at; in 'orbit' also the point the view turns around. Never equal to `position`. */
  target: { x: number; y: number; z: number };
  /** Vertical field of view in degrees, 10–120. */
  fov: number;
  /** True = every floor is shown stacked. Absent = the view's floor alone. */
  allFloors?: boolean;
  /** How the other floors are drawn while stacked. Absent = 'translucent'. */
  otherFloors?: 'translucent' | 'solid';
  /** True = walls are drawn see-through. Absent = solid walls. */
  seeThroughWalls?: boolean;
}

export interface Project {
  /** Web editor only; see NorthSetting. Not part of the interchange format or the native plan.json. */
  north?: NorthSetting;
  customModels?: CustomModelDef[];
  attachmentNames?: Record<string, string>;
  projectPackage?: ProjectPackageState;
  interchange?: InterchangeState;
  id: string;
  name: string;
  description?: string;
  floors: Floor[];
  activeFloorId: string;
  createdAt: Date;
  updatedAt: Date;
  customEntourage?: CustomEntourageDef[];
  /** Web editor only; see SavedView. Absent = none. Not part of the interchange format or the native plan.json. */
  savedViews?: SavedView[];
  /** The buildings on the plot (#203); unset: the project is one building. See utils/buildings.ts. */
  buildings?: Building[];
  /** The building being edited; follows the active floor. */
  activeBuildingId?: string;
  /** The plot: its boundary on the plan, in cm (#203). */
  site?: Site;
}
