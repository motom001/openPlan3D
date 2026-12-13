<script module lang="ts">
  import { writable } from 'svelte/store';
  /** The scan picked from the File menu; the menu closes at once, so the always-mounted dialog part reads it. */
  const pickedScan = writable<File | null>(null);
  function pickScan() {
    const input = document.createElement('input'); input.type = 'file'; input.accept = '.json,.zip';
    input.onchange = () => { const file = input.files?.[0]; if (file) pickedScan.set(file); };
    input.click();
  }
</script>

<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import { get } from 'svelte/store';
  import { t } from '$lib/i18n';
  import { modalDialog } from '$lib/utils/modalDialog';
  import { openProject } from '$lib/services/projectOpening';
  import { isEmbedded } from '$lib/embed/session';
  import ImportError from '$lib/components/ImportError.svelte';
  import { createProjectFromRoomPlan, extractRoomJsonFromZip, importRoomPlanFloors, interchangeStateFromRoomPlan, roomPlanImportOptions, roomPlanStoryIndices, validateRoomPlan, ORTHO_VERSION } from '$lib/utils/roomplanImport';
  import { addRoomPlanFloorToFloor, addRoomPlanFloorsToProject, currentProject, selectImportedElements } from '$lib/stores/project';
  import { orderedFloors } from '$lib/utils/floors';
  import { selectableContentIds, type AddedContent } from '$lib/utils/roomplanMerge';
  import { interchangeProjectName } from '$lib/utils/interchange';
  import { roomPlanImportName } from '$lib/utils/defaultNames';

  /**
   * An iPhone RoomPlan / LiDAR scan, read in from the File menu (moved there from Build): as its own project or stitched into the open plan.
   * With `item` this renders only the menu entry; without it, the dialog that stays mounted while the menu closes.
   */
  let { item = false, onopen }: { item?: boolean; onopen?: () => void } = $props();
  onDestroy(pickedScan.subscribe(file => { if (file && !item) { pickedScan.set(null); void readScan(file); } }));

  const openingLifetime = new AbortController();
  onDestroy(() => openingLifetime.abort());
  let importError = $state<string | null>(null);
  // RoomPlan import dialog state
  let showImportDialog = $state(false);
  let importFileName = $state('');
  // Raw, not deep state: the import structured-clones parts of the scan, and a reactive proxy cannot be cloned.
  let importJsonData: any = $state.raw(null);
  let optStraighten = $state(true);
  let optOrthogonal = $state(true);
  let optMergeDistance = $state(15);
  /** 'add' stitches the scan into the open plan (issue #103); 'new' opens it as its own project. */
  let importTarget = $state<'new' | 'add'>(isEmbedded() ? 'add' : 'new'); // embedded: the host's plan is the only one
  /** Floors in the capture: a single-storey scan goes onto the floor picked here, several go onto their matching levels. */
  let importStoreyCount = $state(1);
  let importFloorId = $state('');
  /** The open plan's floors, lowest first, as the floor switcher lists them. */
  const importFloors = $derived($currentProject ? orderedFloors($currentProject.floors).map(entry => entry.floor) : []);

  async function readScan(file: File) {
    importError = null;
    try {
      let jsonData: any;
      if (/\.zip$/i.test(file.name)) {
        jsonData = await extractRoomJsonFromZip(file);
      } else {
        const text = await file.text();
        jsonData = JSON.parse(text);
      }
      validateRoomPlan(jsonData);
      const options = roomPlanImportOptions(jsonData);
      optStraighten = options.straighten ?? true;
      optOrthogonal = options.orthogonal ?? true;
      optMergeDistance = options.mergeDistance ?? 15;
      importJsonData = jsonData;
      importStoreyCount = roomPlanStoryIndices(jsonData).length;
      importFloorId = get(currentProject)?.activeFloorId ?? '';
      importFileName = file.name.replace(/\.(json|zip)$/, '');
      showImportDialog = true;
    } catch (e: any) {
      importError = e.message;
    }
  }

  async function confirmImport() {
    if (!importJsonData) return;
    const input = importJsonData;
    importError = null;
    const options = { straighten: optStraighten, orthogonal: optOrthogonal, mergeDistance: optMergeDistance };
    let added: AddedContent[] = [];
    try {
      if (importTarget === 'add') {
        // Stitch the scan into the open plan beside its current content; one Undo removes it again.
        // The file's sibling block, attributes, defaults and notes travel with the scan.
        // A single-storey scan goes onto the floor picked in the dialog, whatever level it was scanned as.
        const floors = importRoomPlanFloors(input, options), interchange = interchangeStateFromRoomPlan(input);
        const onPickedFloor = floors.length === 1 && get(currentProject)?.floors.some(f => f.id === importFloorId);
        added = (onPickedFloor ? addRoomPlanFloorToFloor(floors[0], importFloorId, undefined, interchange)
          : addRoomPlanFloorsToProject(floors, undefined, interchange)).added;
        selectAddedContent(added);
      } else {
        // Create a new project for the imported data instead of merging into current
        const projectName = interchangeProjectName(input, importFileName ? importFileName.replace(/\.(json|zip)$/i, '') : roomPlanImportName());
        await openProject(() => createProjectFromRoomPlan(input, projectName, options), 'import', openingLifetime.signal);
      }
    } catch (e: any) {
      if (importJsonData === input) importError = e.message;
    }
    if (importJsonData === input) {
      showImportDialog = false;
      importJsonData = null;
      if (added.some(entry => entry.ids.length)) await revealPlan();
    }
  }

  /** Show the stitched scan on its floor and select it, so it can be moved or rotated into place. */
  function selectAddedContent(added: AddedContent[]) {
    const first = added.find(entry => entry.ids.length), project = get(currentProject);
    if (!first || !project) return;
    const floor = project.floors.find(f => f.id === first.floorId);
    // Switches floor when needed and always leaves the select tool active with nothing being placed.
    selectImportedElements(first.floorId, floor ? selectableContentIds(floor, first.ids) : []);
  }

  /** The canvas owns its camera; its Zoom to Fit shortcut shows the plan and the new scan together once the dialog is gone. */
  async function revealPlan() {
    await tick();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f' }));
  }

  function cancelImport() {
    showImportDialog = false;
    importJsonData = null;
  }
</script>

{#if item}
<button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" data-roomplan-import onclick={() => { onopen?.(); pickScan(); }}>
  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
  {$t('buildTools.roomplan')}
</button>
{:else}
<!-- RoomPlan Import Options Dialog -->
{#if showImportDialog}
  <dialog use:modalDialog class="modal-overlay fixed inset-0 bg-black/50 z-50 flex items-center justify-center" aria-label={$t('roomPlanDialog.title')} onclick={(e) => { if (e.target === e.currentTarget) cancelImport(); }} oncancel={(e) => { e.preventDefault(); cancelImport(); }}>
    <div class="bg-white rounded-xl shadow-2xl w-80 max-w-[calc(100vw-2rem)] max-h-[85vh] overflow-auto p-5">
      <h3 class="text-sm font-bold text-gray-800 mb-1">{$t('roomPlanDialog.title')}</h3>
      <p class="text-xs text-gray-400 mb-4">{importFileName}</p>

      <div class="space-y-3">
        <fieldset class="space-y-2 pb-3 border-b border-gray-100">
          <legend class="text-xs text-gray-500 mb-1">{$t('roomPlanDialog.target')}</legend>
          <label class="flex items-start gap-2.5 cursor-pointer" hidden={isEmbedded()}>
            <input type="radio" name="roomplan-target" value="new" bind:group={importTarget} class="accent-blue-500 mt-0.5" />
            <div>
              <div class="text-sm font-medium text-gray-700">{$t('roomPlanDialog.newProject')}</div>
              <div class="text-xs text-gray-400">{$t('roomPlanDialog.newProjectHelp')}</div>
            </div>
          </label>
          <label class="flex items-start gap-2.5 cursor-pointer">
            <input type="radio" name="roomplan-target" value="add" bind:group={importTarget} class="accent-blue-500 mt-0.5" />
            <div>
              <div class="text-sm font-medium text-gray-700">{$t('roomPlanDialog.addToPlan')}</div>
              <div class="text-xs text-gray-400">{$t('roomPlanDialog.addToPlanHelp')}</div>
            </div>
          </label>
          {#if importTarget === 'add'}
            {#if importStoreyCount === 1}
              <label class="block pl-6">
                <div class="text-xs text-gray-500 mb-1">{$t('roomPlanDialog.floor')}</div>
                <select bind:value={importFloorId} class="w-full px-2 py-1 border border-gray-200 rounded text-sm bg-white">
                  {#each importFloors as floor (floor.id)}
                    <option value={floor.id}>{floor.id === $currentProject?.activeFloorId ? $t('roomPlanDialog.floorCurrent', { name: floor.name }) : floor.name}</option>
                  {/each}
                </select>
              </label>
            {:else}
              <p class="pl-6 text-xs text-gray-400">{$t('roomPlanDialog.floorsMatched', { count: importStoreyCount })}</p>
            {/if}
          {/if}
        </fieldset>

        <label class="flex items-start gap-2.5 cursor-pointer">
          <input type="checkbox" bind:checked={optStraighten} class="accent-blue-500 mt-0.5" />
          <div>
            <div class="text-sm font-medium text-gray-700">{$t('roomPlanDialog.straighten')}</div>
            <div class="text-xs text-gray-400">{$t('roomPlanDialog.straightenHelp')}</div>
          </div>
        </label>

        <label class="flex items-start gap-2.5 cursor-pointer">
          <input type="checkbox" bind:checked={optOrthogonal} class="accent-blue-500 mt-0.5" />
          <div>
            <div class="text-sm font-medium text-gray-700">{$t('roomPlanDialog.orthogonal')} <span class="text-xs text-blue-400 font-mono">{ORTHO_VERSION}</span></div>
            <div class="text-xs text-gray-400">{$t('roomPlanDialog.orthogonalHelp')}</div>
          </div>
        </label>

        <label class="block">
          <div class="text-xs text-gray-500 mb-1">{$t('roomPlanDialog.merge')}</div>
          <input type="number" bind:value={optMergeDistance} min="0" max="50" step="5" class="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
        </label>
      </div>

      <div class="flex gap-2 mt-5">
        <button onclick={cancelImport} class="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-600 hover:bg-gray-50 transition-colors">{$t('roomPlanDialog.cancel')}</button>
        <button onclick={confirmImport} class="flex-1 px-3 py-2 bg-blue-500 text-white rounded-lg text-sm font-medium hover:bg-blue-600 transition-colors">{$t('roomPlanDialog.import')}</button>
      </div>
    </div>
  </dialog>
{/if}

{#if importError}
  <ImportError message={importError} onDismiss={() => importError = null} />
{/if}
{/if}
