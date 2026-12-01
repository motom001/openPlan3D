import { get } from 'svelte/store';
import type { Project } from '$lib/models/types';
import { locale } from '$lib/i18n';
import { isLocale } from '$lib/i18n/languages';
import { themePreference } from '$lib/stores/theme';
import { currentProject, loadProject } from '$lib/stores/project';
import { lastSavedAt, autoSave } from '$lib/stores/saveStatus';
import { readProject } from '$lib/utils/projectValidation';
import { localStore } from '$lib/services/datastore';
import { createProjectFromRoomPlan, isRoomPlanJson } from '$lib/utils/roomplanImport';
import { hostCatalog, readHostCatalog } from './hostCatalog';

/**
 * Embed mode (`/editor?embed=1`): another app shows the editor in an iframe, hands it a plan and
 * receives every save, so its users never download a file to upload it again. See docs/embedding.md.
 *
 * Messages are plain objects `{ type: 'openplan3d', version: 1, kind, ... }`:
 *   editor → host: `ready`, `changed` { project } after each completed autosave, `done` { project }
 *   host → editor: `load` { project | roomPlan, name?, language?, theme?, catalog?, catalogTitle? }
 */
export const EMBED_PROTOCOL = 1;

export type EmbedTheme = 'light' | 'dark' | 'system';

export type HostMessage = {
  type: 'openplan3d';
  version: number;
  kind: 'load';
  /** An openPlan3D project, as its JSON export writes it. */
  project?: unknown;
  /** A plan in the handoff format (RoomPlan JSON with additions, docs/handoff-format-v1.md). */
  roomPlan?: unknown;
  name?: string;
  language?: string;
  theme?: EmbedTheme;
  /** Objects the host offers beside the built-in catalog (hostCatalog.ts); checked entry by entry. */
  catalog?: unknown;
  /** The heading for those objects, in the host's language. */
  catalogTitle?: string;
  /** false: no Done button; the host has its own way back (the plan is reported on every save anyway). */
  done?: boolean;
};

export type EditorMessage =
  | { type: 'openplan3d'; version: number; kind: 'ready' }
  | { type: 'openplan3d'; version: number; kind: 'changed' | 'done'; project: unknown };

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

/** A host message this editor understands, or null. */
export function readHostMessage(data: unknown): HostMessage | null {
  if (!data || typeof data !== 'object') return null;
  const message = data as Partial<HostMessage>;
  if (message.type !== 'openplan3d' || message.version !== EMBED_PROTOCOL || message.kind !== 'load') return null;
  if (message.project === undefined && message.roomPlan === undefined) return null;
  return message as HostMessage;
}

/** The project a `load` message describes. Throws when it is not a valid plan. */
export function projectFromHost(message: HostMessage): Project {
  if (message.project !== undefined) {
    const project = readProject(message.project);
    if (message.name) project.name = message.name;
    return project;
  }
  if (!isRoomPlanJson(message.roomPlan)) throw new Error('The plan is neither an openPlan3D project nor a handoff plan.');
  return createProjectFromRoomPlan(message.roomPlan, message.name || 'Floor plan');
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
  onOptions: (options: { done: boolean }) => void = () => {},
): { done: () => Promise<void>; stop: () => void } | null {
  if (typeof window === 'undefined' || window.parent === window) return null;
  const origins = allowedOrigins(window.location.origin, configuredOrigins);
  let hostOrigin: string | null = null;
  let loaded = false;

  const send = (message: EditorMessage) => {
    for (const origin of hostOrigin ? [hostOrigin] : origins) window.parent.postMessage(message, origin);
  };
  const report = (kind: 'changed' | 'done') => {
    const project = get(currentProject);
    if (project) send({ type: 'openplan3d', version: EMBED_PROTOCOL, kind, project: plainProject(project) });
  };

  const onMessage = async (event: MessageEvent) => {
    if (event.source !== window.parent || !origins.includes(event.origin)) return;
    const message = readHostMessage(event.data);
    if (!message) return;
    hostOrigin = event.origin;
    if (message.language && isLocale(message.language)) void locale.set(message.language);
    if (message.theme) themePreference.set(message.theme);
    if (message.catalog !== undefined) hostCatalog.set(readHostCatalog(message.catalog, window.location.href, origins, message.catalogTitle));
    onOptions({ done: message.done !== false });
    try {
      const project = projectFromHost(message);
      // The host's plan is the one that counts. A copy of the same project in this browser,
      // from an earlier visit, is read first so saving over it is not taken for another
      // tab's change ("changed in another tab").
      await localStore.load(project.id).catch(() => null);
      loadProject(project);
      loaded = true;
      onLoaded(project);
      // Kept in this browser too, so nothing is lost if the host cannot be reached for a moment.
      void autoSave();
    } catch (error) {
      console.warn('[openPlan3D embed] The host sent a plan that could not be read.', error);
    }
  };
  const listener = (event: MessageEvent) => { void onMessage(event); };
  window.addEventListener('message', listener);

  // lastSavedAt changes only when a save completed for the open project and its latest edits.
  const stopSaves = lastSavedAt.subscribe(at => { if (at && loaded) report('changed'); });

  send({ type: 'openplan3d', version: EMBED_PROTOCOL, kind: 'ready' });

  return {
    async done() {
      await autoSave();
      report('done');
    },
    stop() {
      window.removeEventListener('message', listener);
      stopSaves();
    },
  };
}
