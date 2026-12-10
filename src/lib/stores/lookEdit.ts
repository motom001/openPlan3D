import { derived, get } from 'svelte/store';
import { viewMode, viewerEditMode } from './project';
import { setEditorMode, viewOnly } from './viewOnly';

/**
 * The fork's Look / Edit switch (#129, #187) on top of upstream's view-only mode (stores/viewOnly.ts, laanlabs
 * #174). One switch for 2D and 3D. In 2D, Look is upstream's Look, where nothing in the plan can change. In 3D the
 * switch is the viewer's own edit mode, as before: Look there only turns and zooms, and Undo still works.
 */
export const lookEditEditing = derived([viewOnly, viewMode, viewerEditMode], ([$look, $mode, $edit3d]) =>
  !$look && ($mode !== '3d' || $edit3d));

/** The user chose Look (`false`) or Edit (`true`) on the switch. */
export function chooseEditing(editing: boolean) {
  if (get(viewMode) !== '3d') return setEditorMode(editing ? 'edit' : 'look');
  viewerEditMode.set(editing);
  if (editing && get(viewOnly)) setEditorMode('edit');
}
