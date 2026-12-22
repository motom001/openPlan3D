import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * The look of the embedded 3D view: an architect's model on a calm stage instead of a house on
 * endless planks. The walls in front are cut low so every room is open to the eye, lamps that are
 * on light their rooms at night, and a still view keeps refining its light: each frame adds one more
 * direction of the sky and of the sun's disc, which gives soft shadows and shaded corners without
 * any cost while the camera moves.
 *
 * Only the picture changes. Cut parts keep their identity, so taps and markers work as before.
 */

/** How high the walls in front stand above their floor, in cm. */
export const CUT_HEIGHT = 120;
/** Furniture hanging higher than this is ceiling light: it would float once the ceiling is gone. */
const HANGING = 200;
/** An outer wall lies this close to the edge of the house, in cm. */
const EDGE = 25;
/** The first frame counts as this many samples, so the light settles instead of jumping. */
const FIRST_WEIGHT = 2;
/** The layer on which the signs over the picture are drawn on their own. */
const SIGN_LAYER = 7;
/** Lamps that light their room; those beyond the first few throw no shadows (each is six more views). */
const MAX_LAMPS = 8;
const LAMP_SHADOWS = 4;
/** Height of a ceiling lamp above its floor, in cm. */
const LAMP_HEIGHT = 205;

/** The viewer's stock colours and what they become here; a colour the user chose is not touched. */
const PALETTE: Record<string, string> = {
  d4cfc9: '#f3eee6', e8e0d4: '#f6f2ea', '6b4423': '#e9e4da', '8b6914': '#f1ede4', e0e0e0: '#fbfaf7',
  f3cca8: '#d2a878', d7b495: '#a87c50', a1bef0: '#5f7f9c', '76eac8': '#7fa88a',
  dfeaec: '#f4f2ee', f8fdfa: '#f7f5f1', fcffff: '#f7f5f1', '96a7a7': '#8d9290', a3b6b6: '#9ba09e',
  d4a574: '#d9b183', b8956a: '#f1ede4',
};

export type DayPart = 'day' | 'evening' | 'night';
interface Mood { stage: string; sun: string; sunPower: number; sky: string; skyPower: number; around: number; exposure: number }
const MOODS: Record<DayPart, Mood> = {
  day: { stage: '#f2eee7', sun: '#ffd9a8', sunPower: 4.6, sky: '#dfeaff', skyPower: 2.4, around: 0.42, exposure: 0.8 },
  evening: { stage: '#a9a4a8', sun: '#ffab6b', sunPower: 3.4, sky: '#c3c8e6', skyPower: 1.5, around: 0.26, exposure: 0.85 },
  night: { stage: '#2a2f3b', sun: '#aebfe6', sunPower: 0.55, sky: '#93a3c8', skyPower: 0.7, around: 0.06, exposure: 1.2 },
};

/** The stage by day in a dark page: the lit house stays, only the bright sheet around it goes. */
const DARK_STAGE = '#262c37';

export interface CutPart { object: THREE.Object3D; min: number; max: number; centre: { x: number; z: number }; thin: 'x' | 'z' | null }
export interface Footprint { minX: number; maxX: number; minZ: number; maxZ: number }

/** True for an outer wall on the far side of the house, seen from `side` (the signs of the camera's x and z). */
export function staysTall(part: Pick<CutPart, 'centre' | 'thin'>, house: Footprint, side: { x: number; z: number }): boolean {
  const farX = side.x > 0 ? house.minX : house.maxX, farZ = side.z > 0 ? house.minZ : house.maxZ;
  return (part.thin !== 'z' && Math.abs(part.centre.x - farX) < EDGE) || (part.thin !== 'x' && Math.abs(part.centre.z - farZ) < EDGE);
}

/** The i-th number of the Halton sequence in `base`: evenly spread, the same every time. */
export function halton(i: number, base: number): number {
  let fraction = 1, result = 0;
  while (i > 0) { fraction /= base; result += fraction * (i % base); i = Math.floor(i / base); }
  return result;
}

export interface DollhouseScene {
  root: THREE.Object3D;
  walls: Iterable<THREE.Object3D>;
  /** Height of the shown floor, in cm. */
  floorY: number;
  /** False with every floor stacked or while walking: the walls stand in full height. */
  cut: boolean;
  /** Lamps that are on, in plan coordinates. */
  lit: { at: { x: number; y: number }; glow: number }[];
}

type Changed = { object: THREE.Object3D; scaleY: number; y: number; visible: boolean };

export class Dollhouse {
  private stage: THREE.Mesh<THREE.CircleGeometry, THREE.ShadowMaterial>;
  private background = new THREE.Color();
  private hemi = new THREE.HemisphereLight(0xffffff, 0xb9ab98, 1);
  private skyLight = new THREE.DirectionalLight(0xffffff, 0);
  private lamps: THREE.PointLight[] = [];
  private environment: THREE.WebGLRenderTarget | null = null;
  private parts: CutPart[] = [];
  private changed: Changed[] = [];
  private recoloured = new WeakSet<THREE.Material>();
  private house: Footprint = { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
  private side = { x: 0, z: 0 };
  private current: DollhouseScene | null = null;
  private part: DayPart = 'day';
  private dark = false;
  private centre = new THREE.Vector3();
  private radius = 800;
  private frame: THREE.WebGLRenderTarget | null = null;
  private sum: THREE.WebGLRenderTarget | null = null;
  private add: FullScreenQuad;
  private output = new OutputPass();
  private sample = 0;
  private readonly offscreen: boolean;

  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer, private sun: THREE.DirectionalLight,
    /** Samples a still view collects; 0 keeps the plain frame. */
    private samples: number) {
    this.stage = new THREE.Mesh(new THREE.CircleGeometry(20000, 48), new THREE.ShadowMaterial({ color: '#4b5468', opacity: 0.45 }));
    this.stage.rotation.x = -Math.PI / 2;
    // Only sun and sky throw shadows on the stage: a lamp indoors would darken all of it.
    this.stage.material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <shadowmask_pars_fragment>',
        THREE.ShaderChunk.shadowmask_pars_fragment.replaceAll('NUM_POINT_LIGHT_SHADOWS', '0'));
    };
    this.stage.receiveShadow = true;
    this.skyLight.castShadow = true;
    this.skyLight.shadow.mapSize.set(1024, 1024);
    this.skyLight.shadow.autoUpdate = false;
    // Without its first shadow map the shaders would read an empty slot and draw nothing.
    this.skyLight.shadow.needsUpdate = true;
    this.skyLight.shadow.bias = -0.0004;
    scene.add(this.stage, this.hemi, this.skyLight, this.skyLight.target);
    // Light off the walls of a neutral room, so shaded sides keep some shape.
    const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
    this.environment = pmrem.fromScene(room, 0.04);
    room.dispose();
    pmrem.dispose();
    scene.environment = this.environment.texture;
    this.offscreen = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    this.add = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { frame: { value: null }, share: { value: 1 } },
      vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'uniform sampler2D frame; uniform float share; varying vec2 at; void main() { gl_FragColor = vec4(min(texture2D(frame, at).rgb, vec3(12.)), share); }',
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      // The picture stays opaque, or the page behind the canvas would shine through.
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      depthTest: false, depthWrite: false, transparent: true,
    }));
    this.setMood('day');
  }

  setSamples(samples: number): void { this.samples = samples; }

  /** The viewer's own lights follow its time presets; here the mood of the day sets them. */
  setMood(part: DayPart): void {
    this.part = part;
    const mood = MOODS[part];
    const darkStage = this.dark || part === 'night';
    this.background.set(darkStage && part !== 'night' ? DARK_STAGE : mood.stage);
    this.stage.material.color.set(darkStage ? '#05070c' : '#4b5468');
    this.scene.background = this.background;
    this.scene.environmentIntensity = mood.around;
    this.sun.color.set(mood.sun);
    this.sun.intensity = mood.sunPower;
    this.hemi.color.set(mood.sky);
    this.skyLight.color.set(mood.sky);
    // Two thirds: what the sky's sampled directions add up to on a floor in the open.
    this.hemi.intensity = mood.skyPower * 2 / 3;
    this.renderer.toneMappingExposure = mood.exposure;
    this.showLamps();
  }

  /** Follows the theme of the page around it: a bright stage would glare in a dark hallway. */
  setDark(dark: boolean): void {
    this.dark = dark;
    this.setMood(this.part);
  }

  /** The scene was built anew: calm colours, the cut and the lamps apply again. */
  rebuilt(next: DollhouseScene): void {
    this.current = next;
    this.changed = [];
    this.parts = [];
    this.side = { x: 0, z: 0 };
    next.root.updateMatrixWorld(true);
    const walls = new Set(next.walls), outline = new THREE.Box3();
    for (const wall of walls) outline.expandByObject(wall);
    if (outline.isEmpty()) outline.setFromObject(next.root);
    if (outline.isEmpty()) outline.set(new THREE.Vector3(-400, 0, -400), new THREE.Vector3(400, 250, 400));
    this.house = { minX: outline.min.x, maxX: outline.max.x, minZ: outline.min.z, maxZ: outline.max.z };
    outline.getCenter(this.centre);
    this.radius = Math.max(300, outline.getBoundingSphere(new THREE.Sphere()).radius * 1.2);
    this.stage.position.set(this.centre.x, Math.min(outline.min.y, 0) - 2, this.centre.z);
    if (next.cut) for (const object of next.root.children) this.collect(object, walls, next.floorY);
    this.placeLamps(next);
  }

  private recolour(root: THREE.Object3D): void {
    root.traverse(object => {
      // Room names lie over the furniture instead of half inside it.
      if ((object as THREE.Sprite).isSprite) { (object as THREE.Sprite).material.depthTest = false; object.renderOrder = 10; return; }
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        const standard = material as THREE.MeshStandardMaterial;
        if (this.recoloured.has(material) || !standard.color || standard.map || standard.transparent) continue;
        this.recoloured.add(material);
        const calm = PALETTE[standard.color.getHexString()];
        if (calm) standard.color.set(calm);
      }
    });
  }

  private collect(object: THREE.Object3D, walls: Set<THREE.Object3D>, floorY: number): void {
    const data = object.userData;
    if (data.stackedFloor || data.terrain || data.otherBuilding || data.plotItem) return;
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) return;
    const kind = data.pick?.kind;
    if (kind === 'furniture') {
      if (box.min.y - floorY >= HANGING) this.change(object).object.visible = false;
      return;
    }
    // Ceilings and what else covers the rooms from above.
    if (data.renderExclude && !kind && box.min.y - floorY >= HANGING) { this.change(object).object.visible = false; return; }
    if (!walls.has(object) && kind !== 'door' && kind !== 'window' && !(data.xray && !kind)) return;
    if (box.max.y - floorY <= CUT_HEIGHT) return;
    const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
    this.change(object);
    this.parts.push({ object, min: box.min.y - floorY, max: box.max.y - floorY, centre: { x: centre.x, z: centre.z },
      thin: size.x < 60 && size.z < 60 ? null : size.x < size.z ? 'x' : 'z' });
  }

  private change(object: THREE.Object3D): Changed {
    const entry = { object, scaleY: object.scale.y, y: object.position.y, visible: object.visible };
    this.changed.push(entry);
    return entry;
  }

  /** Cuts the walls for the side the camera is on. True when something moved. */
  private cutFor(camera: THREE.Camera): boolean {
    if (!this.current?.cut || !this.parts.length) return false;
    const dx = camera.position.x - this.centre.x, dz = camera.position.z - this.centre.z;
    // A little play around the corners, so the walls do not flicker there.
    const x = Math.abs(dx) > EDGE * 2 || !this.side.x ? Math.sign(dx) || 1 : this.side.x;
    const z = Math.abs(dz) > EDGE * 2 || !this.side.z ? Math.sign(dz) || 1 : this.side.z;
    if (x === this.side.x && z === this.side.z) return false;
    this.side = { x, z };
    const start = new Map(this.changed.map(entry => [entry.object, entry]));
    for (const part of this.parts) {
      const from = start.get(part.object)!;
      const tall = staysTall(part, this.house, this.side);
      part.object.visible = from.visible && (tall || part.min < CUT_HEIGHT - 1);
      const share = tall ? 1 : (CUT_HEIGHT - part.min) / (part.max - part.min);
      if (share <= 0) continue;
      part.object.scale.y = from.scaleY * share;
      // Scaled about its own origin; the lower edge stays where it was.
      const foot = part.min + this.current.floorY;
      part.object.position.y = foot - (foot - from.y) * share;
      part.object.updateMatrixWorld(true);
    }
    for (const lamp of this.lamps) lamp.shadow.needsUpdate = true;
    return true;
  }

  private placeLamps({ lit, floorY }: DollhouseScene): void {
    for (const lamp of this.lamps) { this.scene.remove(lamp); lamp.dispose(); }
    this.lamps = lit.slice(0, MAX_LAMPS).map((spot, i) => {
      const lamp = new THREE.PointLight('#ffbd78', 6500 * Math.max(0.25, spot.glow), 620, 1.5);
      lamp.userData.power = lamp.intensity;
      lamp.position.set(spot.at.x, floorY + LAMP_HEIGHT, spot.at.y);
      lamp.castShadow = i < LAMP_SHADOWS;
      lamp.shadow.mapSize.set(512, 512);
      lamp.shadow.bias = -0.002;
      lamp.shadow.normalBias = 2;
      lamp.shadow.radius = 4;
      lamp.shadow.camera.near = 8;
      // The rooms stand still: their shadows are drawn once, not with every frame.
      lamp.shadow.autoUpdate = false;
      lamp.shadow.needsUpdate = true;
      this.scene.add(lamp);
      return lamp;
    });
    this.showLamps();
  }

  /** At night the lamps light their rooms; by day the coloured floor helps to tell which are on. */
  private showLamps(): void {
    const night = this.part === 'night';
    // Against daylight a lamp needs more to be seen at all.
    for (const lamp of this.lamps) lamp.intensity = lamp.userData.power * (night ? 1 : 2.5);
    this.current?.root.traverse(object => { if (object.userData.liveGlow) object.visible = !night; });
  }

  /** Draws the scene as it is now and starts refining from it. */
  render(camera: THREE.PerspectiveCamera): void {
    // Furniture models arrive after the walls, so their colours are looked at with every plain frame.
    if (this.current) this.recolour(this.current.root);
    this.cutFor(camera);
    this.sample = 0;
    if (!this.collecting) { this.renderer.render(this.scene, camera); return; }
    const { frame, sum } = this.targets(), signs = this.signs();
    for (const sign of signs) sign.visible = false;
    this.renderer.setRenderTarget(frame);
    this.renderer.render(this.scene, camera);
    this.collectInto(sum, frame, 1);
    this.show(sum);
    this.drawSigns(signs, camera);
  }

  /** True while a still view has light left to collect. */
  get refining(): boolean { return this.collecting && this.sum !== null && this.sample < this.samples; }

  /** Whether the picture is collected off screen; a device that takes no samples draws straight to the canvas. */
  private get collecting(): boolean { return this.offscreen && this.samples > 0; }

  /** Markers and labels that stand over everything: a ringing bell, a room's name, the host's words. */
  private signs(): THREE.Sprite[] {
    const signs: THREE.Sprite[] = [];
    this.scene.traverseVisible(object => {
      if (object instanceof THREE.Sprite && !object.material.depthTest) signs.push(object);
    });
    return signs;
  }

  /** Draws the signs over the finished picture in their own colours: its tone curve would bleach a warning. */
  private drawSigns(signs: THREE.Sprite[], camera: THREE.PerspectiveCamera): void {
    if (!signs.length) return;
    // They stay on their first layer too, so taps still find them.
    for (const sign of signs) { sign.visible = true; sign.layers.enable(SIGN_LAYER); }
    const { autoClear } = this.renderer, { mask } = camera.layers, { background } = this.scene;
    this.renderer.autoClear = false;
    this.scene.background = null;
    camera.layers.set(SIGN_LAYER);
    this.renderer.render(this.scene, camera);
    camera.layers.mask = mask;
    this.scene.background = background;
    this.renderer.autoClear = autoClear;
  }

  /** Adds one more direction of sky and sun to a still view. */
  refine(camera: THREE.PerspectiveCamera): void {
    if (!this.refining) return;
    const { frame, sum } = this.targets(), signs = this.signs(), i = ++this.sample;
    for (const sign of signs) sign.visible = false;
    const turn = 2 * Math.PI * halton(i, 2), out = Math.sqrt(halton(i, 3)), far = this.radius * 3;
    const hemi = this.hemi.intensity, sunAt = this.sun.position.clone();
    this.hemi.intensity = 0;
    this.skyLight.intensity = MOODS[this.part].skyPower;
    this.skyLight.target.position.copy(this.centre);
    this.skyLight.target.updateMatrixWorld();
    this.skyLight.position.copy(this.centre).add(new THREE.Vector3(Math.cos(turn) * out, Math.sqrt(1 - out * out) + 0.08, Math.sin(turn) * out).multiplyScalar(far));
    const box = this.skyLight.shadow.camera;
    box.left = box.bottom = -this.radius; box.right = box.top = this.radius; box.near = 10; box.far = far + this.radius * 2;
    box.updateProjectionMatrix();
    this.skyLight.shadow.normalBias = 2 * this.radius / 1024;
    this.skyLight.shadow.needsUpdate = true;
    // The sun is a disc, not a point: its shadows are sharp at a wall's foot and soft further away.
    const toSun = sunAt.clone().sub(this.sun.target.position), reach = toSun.length() * 0.035 * Math.sqrt(halton(i, 7));
    const across = new THREE.Vector3(0, 1, 0).cross(toSun).normalize(), along = across.clone().cross(toSun).normalize();
    if (across.lengthSq() > 0) this.sun.position.addScaledVector(across, Math.cos(turn) * reach).addScaledVector(along, Math.sin(turn) * reach);
    const { width, height } = frame;
    camera.setViewOffset(width, height, halton(i, 2) - 0.5, halton(i, 3) - 0.5, width, height);
    this.renderer.setRenderTarget(frame);
    this.renderer.render(this.scene, camera);
    camera.clearViewOffset();
    this.sun.position.copy(sunAt);
    this.skyLight.intensity = 0;
    this.hemi.intensity = hemi;
    this.collectInto(sum, frame, 1 / (i + FIRST_WEIGHT));
    this.show(sum);
    this.drawSigns(signs, camera);
  }

  private targets() {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    if (!this.frame || !this.sum) {
      this.frame = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
      this.sum = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false });
    } else if (this.frame.width !== size.x || this.frame.height !== size.y) {
      this.frame.setSize(size.x, size.y);
      this.sum.setSize(size.x, size.y);
    }
    return { frame: this.frame, sum: this.sum };
  }

  private collectInto(sum: THREE.WebGLRenderTarget, frame: THREE.WebGLRenderTarget, share: number): void {
    const material = this.add.material as THREE.ShaderMaterial, autoClear = this.renderer.autoClear;
    material.uniforms.frame.value = frame.texture;
    material.uniforms.share.value = share;
    this.renderer.autoClear = false;
    this.renderer.setRenderTarget(sum);
    this.add.render(this.renderer);
    this.renderer.autoClear = autoClear;
  }

  private show(sum: THREE.WebGLRenderTarget): void {
    this.output.renderToScreen = true;
    this.output.render(this.renderer, sum, sum, 0, false);
    this.renderer.setRenderTarget(null);
  }

  dispose(): void {
    this.scene.environment = null;
    this.environment?.dispose();
    this.frame?.dispose();
    this.sum?.dispose();
    this.add.material.dispose();
    this.add.dispose();
    this.output.dispose();
    this.skyLight.dispose();
    for (const lamp of this.lamps) lamp.dispose();
  }
}
