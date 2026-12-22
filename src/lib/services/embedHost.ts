import { get } from 'svelte/store';
import type { Annotation, Point, Project, TextAnnotation } from '$lib/models/types';
import { getRoomPolygon } from '$lib/utils/roomDetection';
import { roomInteriorPoint } from '$lib/utils/roomNesting';
import { getFurnitureSize } from '$lib/utils/furnitureCatalog';
import { setHostWords } from '$lib/i18n';
import { isLocale } from '$lib/i18n/languages';
import { currentProject, setActiveFloor } from '$lib/stores/project';
import { hostView, type HostView } from '$lib/stores/hostView';
import { activeBuildingFloors } from '$lib/utils/buildings';
import { adoptKeptHistory, keepUndoHistory, readUndoHistory } from '$lib/services/undoPersistence';
import { lastSavedAt } from '$lib/stores/saveStatus';
import { hostCatalog, readHostCatalog } from './hostCatalog';
import { hostConnections, readHostConnections } from '$lib/stores/hostConnections';
import { liveOpenings, readLiveOpenings } from '$lib/stores/liveOpenings';
import { liveLights, readLiveLights } from '$lib/stores/liveLights';
import { liveShutters, readLiveShutters } from '$lib/stores/liveShutters';
import { viewTap, type ViewTap } from '$lib/stores/viewTap';
import { liveSun, readLiveSun } from '$lib/stores/liveSun';
import { liveAlerts, readLiveAlerts } from '$lib/stores/liveAlerts';
import { hostMarks, readHostMarks, type HostMark } from '$lib/stores/hostMarks';
import { hostOverlay, readHostOverlay, type HostOverlay } from '$lib/stores/hostOverlay';
import { hostLinkOpened, hostLinks, readHostLinks, readShowId, showElement } from '$lib/stores/hostLinks';
import { setSnapshotLimit, snapshotAfterSave } from '$lib/stores/versionHistory';
import { normalizeNorthAngle } from '$lib/utils/northArrow';
import { applyHostLook, readHostLook } from '$lib/services/hostLook';
import { embedHostChoices, embedTemplateOffer, isEmbedView } from '$lib/services/embedMode';
import { setHostTopics } from '$lib/stores/topics'; import { radioForHost } from '$lib/stores/barControls';

/**
 * The fork's extensions of embed mode, on top of laanlabs' version 1 (docs/embedding-v1.md, `src/lib/embed/`).
 * Version 1 carries the plan: `ready`, `load`, `loaded`, `changed`, `done`, `error`. DomusVox needs more, and v1
 * ignores fields it does not know, so the fork adds them here (docs/embedding.md), each with the prefix
 * `x-domusvox-` (FORK_PREFIX) that v1 leaves to forks:
 *   host → editor, beside v1's `load` fields: `look`, `start`, `address`, `words`, `topics`, `catalog`, `catalogTitle`,
 *                  `connections`, `ai`, and with `plan` also `outlines` and `north`;
 *   host → editor, kinds of their own: `states`, `marks`, `overlay`, `view`, `links`, `show` (shown only, never saved);
 *   editor → host: `rooms` and `furniture` beside `project` in `changed` and `done`, `project` in `loaded` after a
 *                  `plan`, and the kinds `tapped` (view mode), `open` (a host link) and `control` (a topic's bar choice).
 * The older spelling of `load` (language, theme and wallMeasure at the top, `roomPlan` for `plan`) is still read.
 */
export const EMBED_PROTOCOL = 1;

/**
 * The fork's names under v1's extension point (docs/embedding-v1.md, "Extensions"): every kind and field the fork
 * adds is spelled with this prefix, so it can never collide with a name laanlabs adds later. The editor sends only
 * these names. It still reads the plain names earlier hosts sent (`states`, `look`, …); where a message carries
 * both, the prefixed one wins.
 */
export const FORK_PREFIX = 'x-domusvox-';
export const forkName = <N extends string>(name: N) => `${FORK_PREFIX}${name}` as `x-domusvox-${N}`;
/** The fork's own kinds a host sends. */
export const FORK_HOST_KINDS = ['states', 'marks', 'overlay', 'view', 'links', 'show'] as const;
/** The fork's fields beside v1's in `load`. */
export const FORK_LOAD_FIELDS = ['look', 'start', 'address', 'words', 'topics', 'catalog', 'catalogTitle', 'connections', 'ai', 'outlines', 'north'] as const;

/** Versions kept per plan when embedded: one a minute at most while drawing, so an hour back. */
export const EMBED_SNAPSHOTS = 60;

export type EmbedOutline = { label?: string; points: [number, number][] };

/** What the fork sends beside v1's messages (docs/embedding.md). */
export type ExtensionMessage =
  /** View mode: what someone tapped. */
  | ({ type: 'openplan3d'; version: number; kind: 'x-domusvox-tapped' } & ViewTap)
  /** A topic's bar choice (#271), e.g. the radio band whose coverage the host draws. */
  | { type: 'openplan3d'; version: number; kind: 'x-domusvox-control'; id: 'wifi'; value: string }
  /** The person tapped one of the host's links in an element's properties. */
  | { type: 'openplan3d'; version: number; kind: 'x-domusvox-open'; id: string; element: string };

export type EmbedRoom = { id: string; floorId: string; inside: Point; outline: Point[] };
export type EmbedFurnitureSize = { id: string; width: number; depth: number; height: number };

/** What the host cannot easily work out from the project alone: room outlines and furniture sizes. */
export function hostExtras(project: Project): { rooms: EmbedRoom[]; furniture: EmbedFurnitureSize[] } {
  const rooms: EmbedRoom[] = [];
  const furniture: EmbedFurnitureSize[] = [];
  for (const floor of project.floors) {
    for (const room of floor.rooms) {
      const outline = getRoomPolygon(room, floor.walls);
      if (outline.length < 3) continue;
      rooms.push({ id: room.id, floorId: floor.id, inside: roomInteriorPoint(outline), outline });
    }
    for (const item of floor.furniture) furniture.push({ id: item.id, ...getFurnitureSize(item) });
  }
  return { rooms, furniture };
}

/** Live states of doors, windows and gates (`kind: 'states'`), or null for any other message. */
export function readStatesMessage(data: unknown): ReturnType<typeof readLiveOpenings> | null {
  if (!data || typeof data !== 'object') return null;
  const message = data as { type?: unknown; version?: unknown; kind?: unknown; openings?: unknown };
  if (message.type !== 'openplan3d' || message.version !== EMBED_PROTOCOL || message.kind !== 'states') return null;
  return readLiveOpenings(message.openings);
}

/** Marks to draw over the plan (`kind: 'marks'`), or null for any other message. */
export function readMarksMessage(data: unknown): { marks: HostMark[]; focus: string | null } | null {
  if (!data || typeof data !== 'object') return null;
  const message = data as { type?: unknown; version?: unknown; kind?: unknown; marks?: unknown; focus?: unknown };
  if (message.type !== 'openplan3d' || message.version !== EMBED_PROTOCOL || message.kind !== 'marks') return null;
  const marks = readHostMarks(message.marks);
  const focus = typeof message.focus === 'string' && marks.some(m => m.id === message.focus) ? message.focus : null;
  return { marks, focus };
}

/** The floor the host wants shown (`kind: 'view'`), or null for any other message. */
export function readViewMessage(data: unknown): HostView | null {
  if (!data || typeof data !== 'object') return null;
  const message = data as { type?: unknown; version?: unknown; kind?: unknown; floor?: unknown };
  if (message.type !== 'openplan3d' || message.version !== EMBED_PROTOCOL || message.kind !== 'view') return null;
  if (message.floor === 'all') return { floor: 'all' };
  return typeof message.floor === 'number' && Number.isInteger(message.floor) ? { floor: message.floor } : null;
}

/**
 * Shows the floor the host asked for: the floor of that level in the building that is open
 * (the house, not a garage or the plot's own level). Nothing changes when there is none.
 */
export function applyHostView(view: HostView | null) {
  hostView.set(view);
  const project = get(currentProject);
  if (!view || view.floor === 'all' || !project) return;
  const floor = activeBuildingFloors(project).find(f => f.level === view.floor);
  if (floor) setActiveFloor(floor.id);
}

/** The host's overlay for the 3D view (`kind: 'overlay'`), or null for any other message. */
export function readOverlayMessage(data: unknown): HostOverlay | null {
  if (!data || typeof data !== 'object') return null;
  const message = data as { type?: unknown; version?: unknown; kind?: unknown };
  if (message.type !== 'openplan3d' || message.version !== EMBED_PROTOCOL || message.kind !== 'overlay') return null;
  return readHostOverlay(data);
}

/** The host's links (`kind: 'links'`), or null for any other message. */
export function readLinksMessage(data: unknown): ReturnType<typeof readHostLinks> | null {
  if (!data || typeof data !== 'object') return null;
  const message = data as { type?: unknown; version?: unknown; kind?: unknown; links?: unknown };
  if (message.type !== 'openplan3d' || message.version !== EMBED_PROTOCOL || message.kind !== 'links') return null;
  return readHostLinks(message.links);
}

/** The id of the element to show (`kind: 'show'`), or null for any other message or a bad id. */
export function readShowMessage(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const message = data as { type?: unknown; version?: unknown; kind?: unknown; id?: unknown };
  if (message.type !== 'openplan3d' || message.version !== EMBED_PROTOCOL || message.kind !== 'show') return null;
  return readShowId(message.id);
}

/** Valid outlines from a host message: at least three finite points each. */
export function readOutlines(value: unknown): EmbedOutline[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap(item => {
    const points = Array.isArray(item?.points)
      ? item.points.filter((p: unknown) => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]))
        .map((p: number[]) => [p[0], p[1]] as [number, number])
      : [];
    if (points.length < 3) return [];
    const label = typeof item.label === 'string' ? item.label.slice(0, 80) : undefined;
    return [label ? { label, points } : { points }];
  });
}

/** Draws the outlines on the ground floor: each side as a dimension line on it, the label inside. */
export function addOutlines(project: Project, value: unknown) {
  const outlines = readOutlines(value);
  const floor = project.floors.find(f => f.level === 0) ?? project.floors[0];
  if (!floor || outlines.length === 0) return;
  outlines.forEach((outline, i) => {
    const points = outline.points.map(([x, y]) => ({ x: x * 100, y: y * 100 }));
    const sides: Annotation[] = points.map((a, j) => {
      const b = points[(j + 1) % points.length];
      return { id: `outline-${i + 1}-${j + 1}`, x1: a.x, y1: a.y, x2: b.x, y2: b.y, offset: 0 };
    }).filter(a => Math.hypot(a.x2 - a.x1, a.y2 - a.y1) >= 1);
    floor.annotations.push(...sides);
    const longest = sides.reduce<Annotation | undefined>((best, a) =>
      !best || Math.hypot(a.x2 - a.x1, a.y2 - a.y1) > Math.hypot(best.x2 - best.x1, best.y2 - best.y1) ? a : best, undefined);
    if (outline.label && longest) {
      // Inside the outline along its longest side, where the building seldom stands.
      const middle = { x: (longest.x1 + longest.x2) / 2, y: (longest.y1 + longest.y2) / 2 };
      const centre = { x: points.reduce((sum, p) => sum + p.x, 0) / points.length, y: points.reduce((sum, p) => sum + p.y, 0) / points.length };
      const towards = Math.hypot(centre.x - middle.x, centre.y - middle.y) || 1;
      const inset = Math.min(80, towards / 2);
      const label: TextAnnotation = {
        id: `outline-${i + 1}-label`,
        x: middle.x + (centre.x - middle.x) / towards * inset,
        y: middle.y + (centre.y - middle.y) / towards * inset,
        text: outline.label,
        fontSize: 14,
        color: '#6366f1',
        rotation: 0,
      };
      floor.textAnnotations.push(label);
    }
  });
}

/** Where north is, from the host (degrees clockwise from up). The plan draws its north arrow (#80);
 *  the text "↑ N" earlier versions placed for it is removed. */
export function addNorth(project: Project, degrees: unknown) {
  if (typeof degrees !== 'number' || !Number.isFinite(degrees)) return;
  // The host sends a bare number of degrees; an arrow the user already placed keeps its place.
  project.north = { ...project.north, angle: normalizeNorthAngle(degrees) };
  for (const floor of project.floors) floor.textAnnotations = (floor.textAnnotations ?? []).filter(note => note.id !== 'north-arrow');
}

/** The project as plain JSON (dates as strings), exactly as the JSON export writes it. */
export function plainProject(project: Project): unknown {
  return JSON.parse(JSON.stringify(project));
}


type Plain = Record<string, unknown>;
const isPlain = (value: unknown): value is Plain => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The older spelling of `load` (before laanlabs' v1): `language`, `theme` and `wallMeasure` at the top and `roomPlan`
 * for `plan`. Returns the message in v1's spelling, or the message itself when there is nothing to move.
 * The v1 fields win where both are given.
 */
export function v1Load(data: unknown): unknown {
  if (!isPlain(data) || data.type !== 'openplan3d' || data.kind !== 'load') return data;
  const moved = ['language', 'theme', 'wallMeasure'].filter(key => data[key] !== undefined);
  const roomPlan = data.roomPlan !== undefined && data.plan === undefined && data.project === undefined;
  if (!moved.length && !roomPlan) return data;
  const { roomPlan: plan, ...rest } = data;
  const settings: Plain = Object.fromEntries(moved.map(key => [key, data[key]]));
  for (const key of moved) delete rest[key];
  return {
    ...rest,
    ...(roomPlan ? { plan } : {}),
    ...(moved.length ? { settings: { ...settings, ...(isPlain(data.settings) ? data.settings : {}) } } : {}),
  };
}

/**
 * The fork's prefixed names (`x-domusvox-states`, `x-domusvox-look`, …) read as the plain names the rest of this
 * file handles. Returns the message itself when there is nothing to read.
 */
export function readForkNames(data: unknown): unknown {
  if (!isPlain(data) || data.type !== 'openplan3d') return data;
  const kind = typeof data.kind === 'string' && data.kind.startsWith(FORK_PREFIX) ? data.kind.slice(FORK_PREFIX.length) : null;
  if (kind !== null) return (FORK_HOST_KINDS as readonly string[]).includes(kind) ? { ...data, kind } : data;
  if (data.kind !== 'load') return data;
  const given = FORK_LOAD_FIELDS.filter(key => Object.hasOwn(data, forkName(key)));
  if (!given.length) return data;
  const read: Plain = { ...data };
  for (const key of given) { read[key] = data[forkName(key)]; delete read[forkName(key)]; }
  return read;
}

/** Where a plan handed over as `plan` gets the host's outlines and north (fork, docs/embedding.md). */
export function addPlanExtras(project: Project, message: Plain) {
  addOutlines(project, message.outlines);
  addNorth(project, message.north);
}

/** What the host cannot easily work out from the project as it gets it (`changed`, `done`); empty if unreadable. */
export function hostExtrasOf(project: Plain): { 'x-domusvox-rooms'?: EmbedRoom[]; 'x-domusvox-furniture'?: EmbedFurnitureSize[] } {
  try {
    const { rooms, furniture } = hostExtras(project as unknown as Project);
    return { [forkName('rooms')]: rooms, [forkName('furniture')]: furniture };
  } catch { return {}; }
}

let planOpen = false;
let opening = false;
let pendingShow: string | null = null;

/**
 * A host message of the fork's own kinds (`states`, `marks`, `overlay`, `view`, `links`, `show`). They are only
 * shown and never saved. Returns false for anything else, which then goes to v1's reader.
 */
export function handleHostExtension(data: unknown): boolean {
  // Live states only change what the 3D view shows; they are never saved with the plan.
  const states = readStatesMessage(data);
  if (states) {
    const message = data as Plain;
    liveOpenings.set(states);
    liveLights.set(readLiveLights(message.lights));
    liveShutters.set(readLiveShutters(message.shutters));
    liveSun.set(readLiveSun(message.sun));
    liveAlerts.set(readLiveAlerts(message.alerts));
    return true;
  }
  // Marks point at something in the plan; like live states they are only drawn.
  const marks = readMarksMessage(data);
  if (marks) { hostMarks.update(current => ({ ...marks, seq: current.seq + 1 })); return true; }
  const overlay = readOverlayMessage(data);
  if (overlay) { hostOverlay.set(overlay); return true; }
  // Which floor to show; kept until the plan arrives when it comes first.
  const view = readViewMessage(data);
  if (view) { applyHostView(view); return true; }
  const links = readLinksMessage(data);
  if (links) { hostLinks.set(links); return true; }
  const show = readShowMessage(data);
  if (show) {
    // The view mode only looks; it has no plan to show an element on.
    if (!isEmbedView()) {
      if (planOpen && !opening) showElement(show);
      else pendingShow = show;
    }
    return true;
  }
  return false;
}

/** Informal German and the host's terms (#225); the terms are in the host's language. */
async function applyHostWords(message: Plain, language: string | undefined) {
  const informal = message.address === 'informal'
    ? (await import('$lib/i18n/locales/de-informal').catch(() => null))?.deInformal ?? {}
    : {};
  const words = isPlain(message.words) ? message.words : {};
  const next: Parameters<typeof setHostWords>[0] = { de: { ...informal } };
  if (language && isLocale(language)) next[language] = { ...next[language], ...words };
  setHostWords(next);
}

/** A `load` is being read: an element to show waits for its plan. */
export function extensionLoadStarted() { opening = true; }

/** The `load` was refused: the plan on screen stays. */
export function extensionLoadRefused() { opening = false; pendingShow = null; }

/**
 * The Undo steps kept in this browser for a plan the host sends as its own `project` again (the host closes the
 * editor when the person looks at something else); a plan converted afresh starts without any.
 */
export async function keptUndoSteps(storageId: string, message: Plain) {
  return message.project !== undefined ? await readUndoHistory(storageId).catch(() => null) : null;
}
export { adoptKeptHistory };

/** The fields of an accepted `load` beyond v1, applied once the plan is on screen. */
export async function applyLoadExtensions(message: Plain, settings: { language?: string; theme?: string }, origins: readonly string[]) {
  setSnapshotLimit(EMBED_SNAPSHOTS);
  if (message.look !== undefined) applyHostLook(readHostLook(message.look));
  if (message.address !== undefined || message.words !== undefined) await applyHostWords(message, settings.language);
  if (message.topics !== undefined) setHostTopics(message.topics);
  if (message.catalog !== undefined) {
    hostCatalog.set(readHostCatalog(message.catalog, window.location.href, [...origins], typeof message.catalogTitle === 'string' ? message.catalogTitle : undefined));
  }
  if (message.connections !== undefined) hostConnections.set(readHostConnections(message.connections));
  // What the host decides (#31): the language and theme it handed over are not offered again, AI images stay
  // hidden unless it allows them, and a host that names the plan owns the name (#137).
  embedHostChoices.set({
    language: !!settings.language, theme: !!settings.theme, ai: message.ai === true,
    name: typeof message.name === 'string' && message.name.trim() !== '',
  });
  // A floor the host asked for before the plan was read, and an element it asked to show.
  applyHostView(get(hostView));
  planOpen = true;
  opening = false;
  if (pendingShow) showElement(pendingShow);
  pendingShow = null;
  embedTemplateOffer.set(message.start === 'templates');
  // A host that sent topics hears the radio choice once the plan is loaded; one without them only when it changes.
  radioSent = Array.isArray(message.topics) && message.topics.length > 0 ? null : 'off';
}

let radioSent: string | null = null;

/**
 * What the fork reports beyond v1 (`tapped`, `open`, `control`), and the versions kept while drawing. `post` sends
 * to the host's origin once a plan came from it. `planShown` is called after each accepted `load`.
 */
export function startExtensionReports(post: (message: ExtensionMessage) => void): { stop: () => void; planShown: () => void } {
  const stopKeeping = keepUndoHistory();
  // lastSavedAt changes only when a save completed for the open project and its latest edits: a version now and
  // then, so the host's user can go back minutes later.
  const stopSaves = lastSavedAt.subscribe(at => {
    const project = get(currentProject);
    if (at && planOpen && !opening && project) void snapshotAfterSave(project);
  });
  const stopTaps = viewTap.subscribe(tap => {
    if (tap && planOpen) post({ type: 'openplan3d', version: EMBED_PROTOCOL, kind: forkName('tapped'), ...tap });
  });
  const openedBefore = get(hostLinkOpened)?.seq;
  const stopLinks = hostLinkOpened.subscribe(opened => {
    if (opened && planOpen && opened.seq !== openedBefore) post({ type: 'openplan3d', version: EMBED_PROTOCOL, kind: forkName('open'), id: opened.link.id, element: opened.link.element });
  });
  // The topic's radio choice (#271): sent when it changes and once the plan is loaded.
  const sendRadio = (value: string) => {
    if (!planOpen || value === radioSent) return;
    radioSent = value;
    post({ type: 'openplan3d', version: EMBED_PROTOCOL, kind: forkName('control'), id: 'wifi', value });
  };
  const stopRadio = radioForHost.subscribe(sendRadio);
  return {
    stop() {
      stopKeeping(); stopSaves(); stopTaps(); stopLinks(); stopRadio();
      planOpen = false; opening = false; pendingShow = null; radioSent = null;
    },
    planShown: () => sendRadio(get(radioForHost)),
  };
}
