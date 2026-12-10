import { derived, get } from 'svelte/store';
import { viewMode, viewerEditMode } from './project';
import { setEditorMode, viewOnly } from './viewOnly';

/**
 * The fork's Look / Edit switch (#129, #187) on top of upstream's view-only mode (stores/viewOnly.ts, laanlabs
 * #174). One switch for 2D and 3D: Look is upstream's Look, where nothing in the plan can change; Edit is upstream's
 * Edit, and in 3D it also turns on the viewer's own edit mode, as the switch did before.
 */
export const lookEditEditing = derived([viewOnly, viewMode, viewerEditMode], ([$look, $mode, $edit3d]) =>
  !$look && ($mode !== '3d' || $edit3d));

/** The user chose Look (`false`) or Edit (`true`) on the switch. */
export function chooseEditing(editing: boolean) {
  setEditorMode(editing ? 'edit' : 'look');
  if (get(viewMode) === '3d') viewerEditMode.set(editing);
}
