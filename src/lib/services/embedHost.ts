import { get } from 'svelte/store';
import type { Annotation, Point, Project, TextAnnotation } from '$lib/models/types';
import { getRoomPolygon } from '$lib/utils/roomDetection';
import { roomInteriorPoint } from '$lib/utils/roomNesting';
import { getFurnitureSize } from '$lib/utils/furnitureCatalog';
import { locale, setHostWords } from '$lib/i18n';
import { isLocale } from '$lib/i18n/languages';
import { themePreference } from '$lib/stores/theme';
import { projectSettings } from '$lib/stores/settings';
import { currentProject, loadProject, setActiveFloor } from '$lib/stores/project';
import { hostView, type HostView } from '$lib/stores/hostView';
import { activeBuildingFloors } from '$lib/utils/buildings';
import { adoptKeptHistory, keepUndoHistory, readUndoHistory } from '$lib/services/undoPersistence';
import { lastSavedAt, autoSave } from '$lib/stores/saveStatus';
import { readProject } from '$lib/utils/projectValidation';
import { localStore } from '$lib/services/datastore';
import { createProjectFromRoomPlan, isRoomPlanJson } from '$lib/utils/roomplanImport';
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
import { saveSnapshot, setSnapshotLimit, snapshotAfterSave } from '$lib/stores/versionHistory';
import { normalizeNorthAngle } from '$lib/utils/northArrow';
import { applyHostLook, readHostLook } from '$lib/services/hostLook';
import { embedTemplateOffer, isEmbedView } from '$lib/services/embedMode';
import { setHostTopics } from '$lib/stores/topics'; import { radioForHost } from '$lib/stores/barControls';

/**
 * Embed mode (`/editor?embed=1`): another app shows the editor in an iframe, hands it a plan and
 * receives every save, so its users never download a file to upload it again. See docs/embedding.md.
 *
 * Messages are plain objects `{ type: 'openplan3d', version: 1, kind, ... }`:
 *   editor → host: `ready`, `changed` { project, rooms, furniture } after each completed autosave, `done` (the same),
 *                  `control` { id: 'wifi', value: 'off' | '2.4' | '5' | 'dect' } (a topic's bar choice, #271)
 *   host → editor: `load` { project | roomPlan, id?, name?, language?, theme?, look?, start?, wallMeasure?, done?, outlines?, north?, catalog?, catalogTitle?, connections?, topics? },
 *                  `states` { openings, lights?, shutters?, sun?, alerts? }, `marks` { marks, focus? } (drawn over the plan, never saved),
 *                  `overlay` { rooms?, grids?, arrows?, labels? } (drawn over the house in 3D, never saved),
 *                  `view` { floor: level | 'all' } (which floor the view mode shows, framed anew; never saved),
 *                  `links` { links: [{ element, id, label }] } (buttons in an element's properties; a tap is sent back as
 *                  `open` { id, element }), `show` { id } (switch to the element's floor, select it, centre on it)
 */
export const EMBED_PROTOCOL = 1;

/** Versions kept per plan when embedded: one a minute at most while drawing, so an hour back. */
export const EMBED_SNAPSHOTS = 60;

export type EmbedTheme = 'light' | 'dark' | 'system';

export type HostMessage = {
  type: 'openplan3d';
  version: number;
  kind: 'load';
  /** An openPlan3D project, as its JSON export writes it. */
  project?: unknown;
  /** A plan in the handoff format (RoomPlan JSON with additions, docs/handoff-format-v1.md). */
  roomPlan?: unknown;
  /**
   * The id to keep the plan under (letters, digits, - and _). The same id every time keeps the
   * version history (the clock) across visits, even when the host hands over a new plan.
   */
  id?: string;
  name?: string;
  language?: string;
  theme?: EmbedTheme;
  /** The host's colours (#208), so the editor looks like part of the host; see hostLook.ts. */
  look?: unknown;
  /** `templates`: offer the floor plan templates once the plan is loaded (#213). */
  start?: unknown;
  /** `informal`: German says "du" instead of "Sie" (#225). */
  address?: unknown;
  /** The host's own terms over the editor's, key → text in the host's language (#225). */
  words?: unknown;
  /** Topics the host's person switched on (DomusVox #502): name, line kinds, catalog headings; see stores/topics.ts. */
  topics?: unknown;
  /** Objects the host offers beside the built-in catalog (hostCatalog.ts); checked entry by entry. */
  catalog?: unknown;
  /** The heading for those objects, in the host's language. */
  catalogTitle?: string;
  /** Connections a service line can carry: `[{ id, label, kind }]` (hostConnections.ts, #236). */
  connections?: unknown;
  /**
   * How walls, doors and windows are measured: `edge` (clear span, face to face, as measured
   * inside a room) or `centerline` (axis to axis). Set when the plan loads; the person can still
   * change it in the settings until the next load.
   */
  wallMeasure?: 'centerline' | 'edge';
  /** false: no Done button; the host has its own way back (the plan is reported on every save anyway). */
  done?: boolean;
  /**
   * true: offer AI images (settings tab and camera panel). They send views of the plan to an outside
   * provider, so an embedded editor hides them unless the host allows them.
   */
  ai?: boolean;
  /**
   * Outlines around the plan that are not part of the building, such as the boundary of the lot,
   * drawn on the ground floor as dimension lines with a label. Points are metres on the plan
   * (handoff x and z). Only with `roomPlan`: a `project` already holds its own.
   */
  outlines?: EmbedOutline[];
  /**
   * Where north is on the plan, in degrees clockwise from up (0: north is up), for a plan the
   * host laid straight. Drawn on the ground floor as an arrow marked N. Only with `roomPlan`.
   */
  north?: number;
};

export type EmbedOutline = { label?: string; points: [number, number][] };

/** What the host chose on load: a Done button, AI images, and whether it set language and theme. */
export type EmbedOptions = { done: boolean; ai: boolean; language: boolean; theme: boolean; name: boolean };

export type EditorMessage =
  | { type: 'openplan3d'; version: number; kind: 'ready' }
  /** The plan the host sent cannot be opened; `reason` says why, in English (docs/embedding.md). */
  | { type: 'openplan3d'; version: number; kind: 'refused'; reason: string }
  /** View mode: what someone tapped (docs/embedding.md). */
  | ({ type: 'openplan3d'; version: number; kind: 'tapped' } & ViewTap)
  /** A topic's bar choice (#271), e.g. the radio band whose coverage the host draws. */
  | { type: 'openplan3d'; version: number; kind: 'control'; id: 'wifi'; value: string }
  /** The person tapped one of the host's links in an element's properties. */
  | { type: 'openplan3d'; version: number; kind: 'open'; id: string; element: string }
  | {
      type: 'openplan3d'; version: number; kind: 'changed' | 'done'; project: unknown;
      /** Each room's outline and a point inside it, in cm, as the editor sees them (issue #19). */
      rooms: EmbedRoom[];
      /** Each piece of furniture's size in cm, catalog defaults and scale applied. */
      furniture: EmbedFurnitureSize[];
    };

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

export { isEmbedded } from './embedMode';

/**
 * Origins whose messages are taken and which receive the plan. The editor's own origin always;
 * others only when the instance names them in PUBLIC_EMBED_ALLOWED_ORIGINS (comma-separated).
 */
export function allowedOrigins(own: string, configured: string | undefined): string[] {
  const extra = (configured ?? '')
    .split(',')
    .map(origin => origin.trim())
    .filter(origin => /^https?:\/\/[^/\s]+$/.test(origin));
  return [own, ...extra];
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

/** A host message this editor understands, or null. */
export function readHostMessage(data: unknown): HostMessage | null {
  if (!data || typeof data !== 'object') return null;
  const message = data as Partial<HostMessage>;
  if (message.type !== 'openplan3d' || message.version !== EMBED_PROTOCOL || message.kind !== 'load') return null;
  if (message.project === undefined && message.roomPlan === undefined) return null;
  return message as HostMessage;
}

/** A project id the host may choose: short, plain characters only. */
export function readProjectId(value: unknown): string | undefined {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value) ? value : undefined;
}

/** The project a `load` message describes. Throws when it is not a valid plan. */
export function projectFromHost(message: HostMessage): Project {
  const id = readProjectId(message.id);
  if (message.project !== undefined) {
    const project = readProject(message.project);
    if (message.name) project.name = message.name;
    if (id) project.id = id;
    return project;
  }
  if (!isRoomPlanJson(message.roomPlan)) throw new Error('The plan is neither an openPlan3D project nor a handoff plan.');
  const project = createProjectFromRoomPlan(message.roomPlan, message.name || 'Floor plan');
  if (id) project.id = id;
  addOutlines(project, message.outlines);
  addNorth(project, message.north);
  return project;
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

/**
 * Starts talking to the host page. Resolves with the first plan the host sends; afterwards every
 * completed autosave is reported as `changed`. Returns null outside an iframe.
 */
export function startEmbedHost(
  onLoaded: (project: Project) => void,
  configuredOrigins?: string,
  onOptions: (options: EmbedOptions) => void = () => {},
  onRefused: (reason: string) => void = () => {},
): { done: () => Promise<void>; stop: () => void } | null {
  if (typeof window === 'undefined' || window.parent === window) return null;
  const origins = allowedOrigins(window.location.origin, configuredOrigins);
  let hostOrigin: string | null = null;
  let loaded = false;
  // A plan being opened: an element to show waits for it, so it is looked for in the new plan.
  let loading = false;
  let pendingShow: string | null = null;

  const send = (message: EditorMessage) => {
    for (const origin of hostOrigin ? [hostOrigin] : origins) window.parent.postMessage(message, origin);
  };
  const report = (kind: 'changed' | 'done') => {
    const project = get(currentProject);
    if (project) send({ type: 'openplan3d', version: EMBED_PROTOCOL, kind, project: plainProject(project), ...hostExtras(project) });
  };

  /** Informal German and the host's terms (#225); the terms are in the host's language. */
  const applyHostWords = async (message: HostMessage) => {
    const language = message.language && isLocale(message.language) ? message.language : get(locale);
    const informal = message.address === 'informal'
      ? (await import('$lib/i18n/locales/de-informal').catch(() => null))?.deInformal ?? {}
      : {};
    const words = message.words && typeof message.words === 'object' && !Array.isArray(message.words)
      ? message.words as Record<string, unknown>
      : {};
    const next: Parameters<typeof setHostWords>[0] = { de: { ...informal } };
    next[language] = { ...next[language], ...words };
    setHostWords(next);
  };

  const onMessage = async (event: MessageEvent) => {
    if (event.source !== window.parent || !origins.includes(event.origin)) return;
    // Live states only change what the 3D view shows; they are never saved with the plan.
    const states = readStatesMessage(event.data);
    if (states) {
      liveOpenings.set(states);
      liveLights.set(readLiveLights((event.data as { lights?: unknown }).lights));
      liveShutters.set(readLiveShutters((event.data as { shutters?: unknown }).shutters));
      liveSun.set(readLiveSun((event.data as { sun?: unknown }).sun));
      liveAlerts.set(readLiveAlerts((event.data as { alerts?: unknown }).alerts));
      return;
    }
    // Marks point at something in the plan; like live states they are only drawn.
    const marks = readMarksMessage(event.data);
    if (marks) {
      hostMarks.update(current => ({ ...marks, seq: current.seq + 1 }));
      return;
    }
    const overlay = readOverlayMessage(event.data);
    if (overlay) {
      hostOverlay.set(overlay);
      return;
    }
    // Which floor to show; kept until the plan arrives when it comes first.
    const view = readViewMessage(event.data);
    if (view) {
      applyHostView(view);
      return;
    }
    const links = readLinksMessage(event.data);
    if (links) {
      hostLinks.set(links);
      return;
    }
    const show = readShowMessage(event.data);
    if (show) {
      // The view mode only looks; it has no plan to show an element on.
      if (isEmbedView()) return;
      if (loaded && !loading) showElement(show);
      else pendingShow = show;
      return;
    }
    const message = readHostMessage(event.data);
    if (!message) return;
    loading = true;
    hostOrigin = event.origin;
    if (message.language && isLocale(message.language)) void locale.set(message.language);
    if (message.theme) themePreference.set(message.theme);
    if (message.look !== undefined) applyHostLook(readHostLook(message.look));
    if (message.address !== undefined || message.words !== undefined) await applyHostWords(message);
    if (message.wallMeasure === 'edge' || message.wallMeasure === 'centerline') {
      const mode = message.wallMeasure;
      projectSettings.update(settings => ({ ...settings, wallMeasureMode: mode }));
    }
    if (message.topics !== undefined) setHostTopics(message.topics);
    if (message.catalog !== undefined) hostCatalog.set(readHostCatalog(message.catalog, window.location.href, origins, message.catalogTitle));
    if (message.connections !== undefined) hostConnections.set(readHostConnections(message.connections));
    onOptions({
      done: message.done !== false,
      ai: message.ai === true,
      language: !!message.language && isLocale(message.language),
      theme: !!message.theme,
      name: typeof message.name === 'string' && message.name.trim() !== '',
    });
    try {
      const project = projectFromHost(message);
      // The host's plan is the one that counts. A copy of the same project in this browser,
      // from an earlier visit, is read first so saving over it is not taken for another
      // tab's change ("changed in another tab").
      const previous = await localStore.load(project.id).catch(() => null);
      // The state before this visit stays in the version history, whatever happens next.
      setSnapshotLimit(EMBED_SNAPSHOTS);
      if (previous) await saveSnapshot(previous, 'Before opening', true);
      // The host closes the editor when the person looks at something else. Its own project again
      // brings back the Undo steps from before; a plan converted afresh starts without any.
      const kept = message.project !== undefined ? await readUndoHistory(project.id) : null;
      loadProject(project);
      adoptKeptHistory(kept);
      // A floor the host asked for before the plan was read.
      applyHostView(get(hostView));
      loaded = true;
      loading = false;
      if (pendingShow) showElement(pendingShow);
      pendingShow = null;
      embedTemplateOffer.set(message.start === 'templates');
      onLoaded(project);
      radioSent = null;
      sendRadio(get(radioForHost));
      // Kept in this browser too, so nothing is lost if the host cannot be reached for a moment.
      void autoSave();
    } catch (error) {
      console.warn('[openPlan3D embed] The host sent a plan that could not be read.', error);
      // Never a silent "Loading …": the page says why, and the host hears it too.
      loading = false;
      pendingShow = null;
      const reason = error instanceof Error ? error.message : String(error);
      if (!loaded) onRefused(reason);
      send({ type: 'openplan3d', version: EMBED_PROTOCOL, kind: 'refused', reason });
    }
  };
  const listener = (event: MessageEvent) => { void onMessage(event); };
  window.addEventListener('message', listener);
  const stopKeeping = keepUndoHistory();

  // lastSavedAt changes only when a save completed for the open project and its latest edits.
  // Every save also keeps a version now and then, so the host's user can go back minutes later.
  const stopSaves = lastSavedAt.subscribe(at => {
    if (!at || !loaded) return;
    report('changed');
    const project = get(currentProject);
    if (project) void snapshotAfterSave(project);
  });

  const stopTaps = viewTap.subscribe(tap => {
    if (tap && loaded) send({ type: 'openplan3d', version: EMBED_PROTOCOL, kind: 'tapped', ...tap });
  });

  const openedBefore = get(hostLinkOpened)?.seq;
  const stopLinks = hostLinkOpened.subscribe(opened => {
    if (opened && loaded && opened.seq !== openedBefore) send({ type: 'openplan3d', version: EMBED_PROTOCOL, kind: 'open', id: opened.link.id, element: opened.link.element });
  });

  // The topic's radio choice (#271): sent when it changes and once the plan is loaded.
  let radioSent: string | null = null;
  const sendRadio = (value: string) => {
    if (!loaded || value === radioSent) return;
    radioSent = value;
    send({ type: 'openplan3d', version: EMBED_PROTOCOL, kind: 'control', id: 'wifi', value });
  };
  const stopRadio = radioForHost.subscribe(sendRadio);

  send({ type: 'openplan3d', version: EMBED_PROTOCOL, kind: 'ready' });

  return {
    async done() {
      await autoSave();
      report('done');
    },
    stop() {
      window.removeEventListener('message', listener);
      stopSaves();
      stopTaps();
      stopRadio();
      stopLinks();
      stopKeeping();
    },
  };
}
