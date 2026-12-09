import { get } from 'svelte/store';
import { adoptHistory, currentProject, historyStacks, undoHistoryStore, type UndoEntry } from '$lib/stores/project';

/**
 * Undo and Redo steps kept in this browser per project, so they are still there when the editor is
 * opened again: after the host page showed something else and came back, or after a reload. A host
 * that embeds the editor closes its frame when the person leaves the plan, and with it the steps,
 * which lived in memory only.
 *
 * Every step is a whole project, so steps are stored one record each and only new ones are written.
 * A list per project names its steps in order. A list not touched for STALE_DAYS goes with its steps.
 */
export const UNDO_DATABASE = 'openplan3d-undo';
const STALE_DAYS = 30;
const WRITE_DELAY_MS = 250;

type StepMeta = Omit<UndoEntry, 'state'> & { key: string };
type KeptList = { savedAt: number; undo: StepMeta[]; redo: StepMeta[] };

const stepKeys = new WeakMap<UndoEntry, string>();
/** Steps already in storage, per project. */
const written = new Map<string, Set<string>>();
let counter = 0;
/** Reads wait for writes still under way, so a quick reopen finds the latest steps. */
let queue: Promise<unknown> = Promise.resolve();

const stepRange = (projectId: string) => IDBKeyRange.bound(`${projectId}\u0000`, `${projectId}\u0001`, false, true);
const stepId = (projectId: string, key: string) => `${projectId}\u0000${key}`;

function keyOf(entry: UndoEntry): string {
  let key = stepKeys.get(entry);
  if (!key) {
    key = `${Date.now().toString(36)}-${(++counter).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    stepKeys.set(entry, key);
  }
  return key;
}

function meta(entry: UndoEntry): StepMeta {
  const { state: _state, ...rest } = entry;
  return { ...rest, key: keyOf(entry) };
}

function done<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function finished(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}

async function open(): Promise<IDBDatabase> {
  const req = indexedDB.open(UNDO_DATABASE, 1);
  req.onupgradeneeded = () => {
    req.result.createObjectStore('lists');
    req.result.createObjectStore('steps');
  };
  const db = await done(req);
  db.onversionchange = () => db.close();
  return db;
}

async function withDb<T>(run: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const db = await open();
  try { return await run(db); } finally { db.close(); }
}

function serially<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work, work);
  queue = next.catch(() => undefined);
  return next;
}

/** Store the steps as they are now for this project. Unused steps are removed. */
export function writeUndoHistory(projectId: string, undo: readonly UndoEntry[], redo: readonly UndoEntry[]): Promise<void> {
  if (typeof indexedDB === 'undefined') return Promise.resolve();
  const list: KeptList = { savedAt: Date.now(), undo: undo.map(meta), redo: redo.map(meta) };
  const states = new Map([...undo, ...redo].map(entry => [keyOf(entry), entry.state]));
  return serially(() => withDb(async db => {
    const tx = db.transaction(['lists', 'steps'], 'readwrite');
    const ended = finished(tx);
    const steps = tx.objectStore('steps');
    let known = written.get(projectId);
    if (!known) {
      // First write in this page for the project: whatever an earlier page left is replaced.
      steps.delete(stepRange(projectId));
      known = new Set();
    }
    for (const [key, state] of states) if (!known.has(key)) steps.put(state, stepId(projectId, key));
    for (const key of known) if (!states.has(key)) steps.delete(stepId(projectId, key));
    if (states.size) tx.objectStore('lists').put(list, projectId);
    else tx.objectStore('lists').delete(projectId);
    await ended;
    written.set(projectId, new Set(states.keys()));
  })).catch(error => console.warn('[openPlan3D] Could not keep the undo steps in this browser.', error));
}

/** The steps kept for this project, or null when there are none. Removes lists nobody opened for long. */
export function readUndoHistory(projectId: string): Promise<{ undo: UndoEntry[]; redo: UndoEntry[] } | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return serially(() => withDb(async db => {
    const tx = db.transaction(['lists', 'steps'], 'readwrite');
    const ended = finished(tx);
    const lists = tx.objectStore('lists');
    const steps = tx.objectStore('steps');
    const stale = Date.now() - STALE_DAYS * 24 * 60 * 60 * 1000;
    const ids = (await done(lists.getAllKeys())).map(String);
    let found: { undo: UndoEntry[]; redo: UndoEntry[] } | null = null;
    for (const id of ids) {
      const list = await done(lists.get(id)) as KeptList | undefined;
      if (!list || list.savedAt < stale) {
        lists.delete(id);
        steps.delete(stepRange(id));
        continue;
      }
      if (id !== projectId) continue;
      const revive = async (metas: StepMeta[]) => {
        const out: UndoEntry[] = [];
        for (const { key, ...rest } of metas) {
          const state = await done(steps.get(stepId(id, key))) as string | undefined;
          if (typeof state !== 'string') return null;
          const entry: UndoEntry = { ...rest, state };
          stepKeys.set(entry, key);
          out.push(entry);
        }
        return out;
      };
      const undo = await revive(list.undo ?? []);
      const redo = await revive(list.redo ?? []);
      // A list whose steps are incomplete cannot be trusted: start without one.
      if (undo && redo) {
        found = { undo, redo };
        written.set(id, new Set([...undo, ...redo].map(keyOf)));
      }
    }
    await ended;
    return found;
  })).catch(error => {
    console.warn('[openPlan3D] Could not read the undo steps kept in this browser.', error);
    return null;
  });
}

/** Take the steps kept for the project just loaded, unless something was already done in it. */
export function adoptKeptHistory(kept: { undo: UndoEntry[]; redo: UndoEntry[] } | null) {
  if (!kept) return;
  const now = historyStacks();
  if (now.undo.length || now.redo.length) return;
  adoptHistory(kept.undo, kept.redo);
}

/**
 * Keep the steps of whichever project is open, a moment after each change and when the page goes.
 * Returns a function that stops keeping them.
 */
export function keepUndoHistory(): () => void {
  if (typeof window === 'undefined') return () => {};
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    const id = get(currentProject)?.id;
    if (!id) return;
    const { undo, redo } = historyStacks();
    void writeUndoHistory(id, undo, redo);
  };
  let first = true;
  const stop = undoHistoryStore.subscribe(() => {
    // The store's current value on subscribing is not a change.
    if (first) { first = false; return; }
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, WRITE_DELAY_MS);
  });
  const onHide = () => { if (timer) flush(); };
  window.addEventListener('pagehide', onHide);
  return () => {
    stop();
    window.removeEventListener('pagehide', onHide);
    if (timer) flush();
  };
}

/** For tests: forget what this page wrote, as a new page would. */
export function forgetWrittenSteps() {
  written.clear();
}
