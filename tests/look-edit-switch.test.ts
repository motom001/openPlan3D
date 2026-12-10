import { mockStorage } from './fixtures/indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { viewMode, viewerEditMode } from '$lib/stores/project';
import { setEditorMode, viewOnly } from '$lib/stores/viewOnly';
import { chooseEditing, lookEditEditing } from '$lib/stores/lookEdit';

// The fork's Look / Edit switch (#129) on top of upstream's Look (#174, taken in #311).
describe('the fork Look / Edit switch', () => {
  beforeEach(() => {
    mockStorage();
    setEditorMode('edit');
    viewerEditMode.set(false);
    viewMode.set('2d');
  });

  it('is upstream Look in 2D', () => {
    chooseEditing(false);
    expect(get(viewOnly)).toBe(true);
    expect(get(lookEditEditing)).toBe(false);
    chooseEditing(true);
    expect(get(viewOnly)).toBe(false);
    expect(get(lookEditEditing)).toBe(true);
  });

  it('is the viewer edit mode in 3D, so Look there keeps Undo', () => {
    viewMode.set('3d');
    expect(get(lookEditEditing)).toBe(false);
    chooseEditing(true);
    expect(get(viewerEditMode)).toBe(true);
    expect(get(lookEditEditing)).toBe(true);
    chooseEditing(false);
    expect(get(viewerEditMode)).toBe(false);
    expect(get(viewOnly)).toBe(false);
  });

  it('leaves Look when Edit is chosen in 3D', () => {
    setEditorMode('look');
    viewMode.set('3d');
    chooseEditing(true);
    expect(get(viewOnly)).toBe(false);
    expect(get(viewerEditMode)).toBe(true);
  });
});
