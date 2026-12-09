import { beforeEach, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { addFloor, currentProject, historyStacks, loadProject, redo, undo, undoHistoryStore, updateFloorElevation } from '$lib/stores/project';
import { adoptKeptHistory, forgetWrittenSteps, keepUndoHistory, readUndoHistory, writeUndoHistory } from '$lib/services/undoPersistence';
import { IDBKeyRange } from 'fake-indexeddb';
import { roomProject } from './fixtures/project';

const state = () => JSON.stringify(get(currentProject));
const keep = () => { const stacks = historyStacks(); return writeUndoHistory(get(currentProject)!.id, stacks.undo, stacks.redo); };

/** The editor's frame closed and opened again: a new page with the project as the host hands it back. */
async function reopen() {
  forgetWrittenSteps();
  const project = JSON.parse(state());
  const kept = await readUndoHistory(project.id);
  loadProject(project);
  adoptKeptHistory(kept);
}

beforeEach(() => {
  vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  forgetWrittenSteps();
  loadProject(roomProject());
});

function edits() {
  const states = [state()];
  addFloor(undefined, 'empty');
  states.push(state());
  updateFloorElevation(get(currentProject)!.activeFloorId, 410);
  states.push(state());
  return states;
}

it('brings the Undo steps back when the editor opens the same project again', async () => {
  const states = edits();
  const entries = get(undoHistoryStore).entries;
  await keep();
  await reopen();
  expect(get(undoHistoryStore).entries).toEqual(entries);
  undo();
  expect(state()).toBe(states[1]);
  undo();
  expect(state()).toBe(states[0]);
  redo();
  expect(state()).toBe(states[1]);
});

it('keeps Redo steps too', async () => {
  const states = edits();
  undo();
  await keep();
  await reopen();
  redo();
  expect(state()).toBe(states[2]);
});

it('starts without steps when the project was loaded afresh in between', async () => {
  edits();
  await keep();
  loadProject(JSON.parse(state()));
  await keep();
  await reopen();
  expect(get(undoHistoryStore).entries).toEqual([]);
});

it('does not mix steps of another project in', async () => {
  edits();
  await keep();
  const other = roomProject();
  other.id = 'another-home';
  expect(await readUndoHistory(other.id)).toBeNull();
});

it('leaves steps alone that were taken before the kept ones arrived', async () => {
  edits();
  await keep();
  const kept = await readUndoHistory(get(currentProject)!.id);
  loadProject(JSON.parse(state()));
  addFloor(undefined, 'empty');
  adoptKeptHistory(kept);
  expect(get(undoHistoryStore).entries).toHaveLength(1);
});

it('writes only new steps and removes the ones no longer used', async () => {
  edits();
  await keep();
  undo();
  undo();
  addFloor(undefined, 'empty'); // clears Redo
  await keep();
  await reopen();
  expect(historyStacks().undo).toHaveLength(1);
  expect(historyStacks().redo).toHaveLength(0);
});

it('forgets steps nobody opened for a month', async () => {
  edits();
  const id = get(currentProject)!.id;
  vi.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 0, 1));
  await keep();
  vi.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 1, 15));
  forgetWrittenSteps();
  expect(await readUndoHistory(id)).toBeNull();
});

it('keeps the steps a moment after each change while the editor is embedded', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('window', new EventTarget());
  try {
    const stop = keepUndoHistory();
    edits();
    await vi.advanceTimersByTimeAsync(300);
    stop();
    vi.useRealTimers();
    // Let the write finish before the new page reads.
    await readUndoHistory('settle');
    await reopen();
    expect(historyStacks().undo).toHaveLength(2);
  } finally {
    vi.useRealTimers();
  }
});
