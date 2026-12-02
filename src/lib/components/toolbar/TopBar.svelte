<script lang="ts">
  import { isEmbedded, embedSession, embedShowsDone } from '$lib/services/embedMode';
  const embedded = isEmbedded();
  import { t, locale } from '$lib/i18n';
  import { projectServiceMessage } from '$lib/i18n/projectServiceMessages';
  let { onToggleLayers, layersOpen = false, onToggleHistory, historyOpen = false }: { onToggleLayers?: () => void; layersOpen?: boolean; onToggleHistory?: (trigger: HTMLButtonElement) => void; historyOpen?: boolean } = $props();
  import { captureMain3DPNG } from '$lib/utils/captureMain3D';
  import ExportNotice from '$lib/components/ExportNotice.svelte';
  import { exportNotice, exportPNGWithFeedback, exportPDFWithFeedback as exportPDF, exportSVGWithFeedback, exportDXFWithFeedback, exportDWGWithFeedback, downloadInterchangeJson, openInSiblingPlanner, USER_GUIDE_URL } from '$lib/stores/exportNotice';
  import { SIBLING_PLANNERS, type SiblingPlannerId } from '$lib/utils/transferLink';
  import { interchangeProjectName } from '$lib/utils/interchange';
  import { modalDialog, hasOpenModal } from '$lib/utils/modalDialog';
  import { focusInlineEditor } from '$lib/utils/inlineEditorFocus';
  import { MAX_FLOOR_NAME_LENGTH } from '$lib/utils/floors';
  import { openProject, openStoredProject } from '$lib/services/projectOpening';
  import { saveConflict, savingCopy, saveCurrentAsCopy } from '$lib/stores/saveStatus';
  import ImportError from '$lib/components/ImportError.svelte';
  import ProjectPackageDialog from '$lib/components/ProjectPackageDialog.svelte';
  import LibraryRestoreDialog from '$lib/components/LibraryRestoreDialog.svelte';
  import { isLibraryBackup, LibraryBackupFileError } from '$lib/services/libraryRestore';
  import AssistantShareDialog from '$lib/components/AssistantShareDialog.svelte';
  import { onMount, onDestroy } from 'svelte';
  import { resolve } from '$app/paths';
  import { orderedFloors } from '$lib/utils/floors';
  import type { FloorPosition, FloorSeed } from '$lib/stores/project';
  import { currentProject, viewMode, undo, redo, addFloor, removeFloor, renameFloor, setActiveFloor, updateProjectName, createDefaultProject, snapEnabled, canvasZoom, canvasMinimumZoom, panMode, showFurnitureStore, layerVisibility, activeFloor, selectedElementId, elevationWallId, elevationPickMode } from '$lib/stores/project';
  import { get } from 'svelte/store';
  import { laserMeter, laserMeterSupported, connect as connectLaser, disconnect as disconnectLaser } from '$lib/stores/laserMeter';
  import { projectSettings, formatLength } from '$lib/stores/settings';
  import type { Floor } from '$lib/models/types';
  import { exportAsJSON } from '$lib/utils/export';
  import { createProjectFromRoomPlan, extractRoomJsonFromZip, isRoomPlanJson } from '$lib/utils/roomplanImport';
  import SettingsDialog from './SettingsDialog.svelte';
  import AreaSummaryPanel from '$lib/components/sidebar/AreaSummaryPanel.svelte';
  import { saveState, saveError, lastSavedAt, manualSave, autoSave, initAutoSave } from '$lib/stores/saveStatus';
  import { initVersionHistory, stopVersionHistory, snapshotOnAction } from '$lib/stores/versionHistory';
  import VersionHistoryPanel from './VersionHistoryPanel.svelte';
  import LayerVisibilityMenu from './LayerVisibilityMenu.svelte';
  import FloorsDialog from './FloorsDialog.svelte';
  import { triggerTip } from '$lib/stores/onboarding.svelte';

  const openingLifetime = new AbortController();
  onDestroy(() => openingLifetime.abort());

  let importError = $state<string | null>(null);
  let packageError = $state<string | null>(null);
  let packageOpen = $state(false);
  /** A library backup given to Import JSON opens in Restore library backup instead. */
  let restoreFile = $state.raw<File | null>(null);
  let assistantShareProject = $state<import('$lib/models/types').Project | null>(null);

  let settingsOpen = $state(false);
  let floorsOpen = $state(false);
  let areaOpen = $state(false);
  let versionHistoryOpen = $state(false);

  let projectName = $state('');
  let mode = $state<'2d' | '3d'>('2d');
  let floors: Floor[] = $state([]);
  let activeFloorId = $state('');
  let editingName = $state(false);
  let exportOpen = $state(false);
  /** The Load menu: earlier versions, a plan from a file, backups (#22). */
  let loadOpen = $state(false);
  let layerMenuOpen = $state(false);
  let layerMenuRef: HTMLDivElement;
  let loadRef: HTMLDivElement;
  let exportRef: HTMLDivElement;
  // Mobile (< md) overflow menu for secondary actions
  let moreOpen = $state(false);
  let moreRef: HTMLDivElement | undefined = $state();
  let moreButton: HTMLButtonElement;
  // Floor-seed menu on the desktop + button
  let floorMenuOpen = $state(false);
  let floorMenuRef: HTMLDivElement | undefined = $state();
  // Inline rename of the current floor (the desktop selector, or the mobile overflow menu)
  let editingFloorName = $state(false);
  let floorName = $state('');

  onDestroy(currentProject.subscribe((p) => {
    if (p) {
      projectName = p.name;
      floors = orderedFloors(p.floors).map(entry => entry.floor);
      activeFloorId = p.activeFloorId;
    }
  }));
  onDestroy(viewMode.subscribe((m) => { mode = m; }));

  // Laser meter: connect, show the state and the last reading.
  const laserActive = ['requesting', 'connecting', 'connected', 'reconnecting'];
  let laserBusy = $derived(laserActive.includes($laserMeter.status));
  let laserReadingText = $derived($laserMeter.lastReading ? formatLength($laserMeter.lastReading.cm, $projectSettings.units) : '');
  let laserTitle = $derived.by(() => {
    const s = $laserMeter;
    if (s.status === 'connected') return $t('laserMeter.connected', { name: s.deviceName ?? $t('laserMeter.label') }) + (laserReadingText ? ' ' + $t('laserMeter.last', { value: laserReadingText }) : '');
    if (s.status === 'requesting' || s.status === 'connecting') return $t('laserMeter.connecting');
    if (s.status === 'reconnecting') return $t('laserMeter.reconnecting');
    if (s.status === 'error') return $t('laserMeter.error', { error: s.error ?? '' });
    return $t('laserMeter.connect');
  });
  function toggleLaser() {
    if (laserBusy) void disconnectLaser();
    else void connectLaser();
  }

  function setMode(m: '2d' | '3d') {
    viewMode.set(m);
  }

  /** Switch the 2D canvas area to the integrated elevation view.
   *  With a wall selected it opens that wall; otherwise it stays in Plan and
   *  arms pick mode — the next wall clicked in the canvas opens its elevation.
   *  In 3D this switches back to 2D first. */
  function enterElevation() {
    if (mode === '3d') viewMode.set('2d');
    const floor = get(activeFloor);
    const selId = get(selectedElementId);
    const wall = selId ? floor?.walls.find((w) => w.id === selId) : undefined;
    if (wall) {
      elevationPickMode.set(false);
      selectedElementId.set(wall.id);
      elevationWallId.set(wall.id);
    } else {
      // No wall selected — prompt the user to pick one on the plan canvas
      elevationPickMode.update((v) => !v); // pressing again cancels
    }
    moreOpen = false;
  }

  /** Return the 2D canvas area to the plan view */
  function exitElevation() {
    elevationWallId.set(null);
    elevationPickMode.set(false);
    moreOpen = false;
  }

  /** Mobile overflow item: toggle between plan and elevation */
  function toggleElevationView() {
    if (get(elevationWallId)) exitElevation();
    else enterElevation();
  }

  function onNameBlur() {
    editingName = false;
    updateProjectName(projectName);
  }

  function onNameKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
    else if (e.key === 'Escape') {
      // Cancel: restore the saved name, so the blur's commit changes nothing. The Escape stays
      // with the field, so the 3D viewer does not also leave its edit mode.
      e.stopPropagation();
      projectName = get(currentProject)?.name ?? projectName;
      (e.target as HTMLInputElement).blur();
    }
  }

  function onAddFloor(seed: FloorSeed = 'outer', position: FloorPosition = 'top') {
    addFloor(undefined, seed, position);
    floorMenuOpen = false;
    moreOpen = false;
  }

  function startFloorRename() {
    floorName = floors.find(f => f.id === activeFloorId)?.name ?? '';
    editingFloorName = true;
  }

  /** Blank names are ignored by the store, so clearing the field and leaving it keeps the old name. */
  function onFloorNameBlur() {
    editingFloorName = false;
    renameFloor(activeFloorId, floorName);
    // Like the overflow menu's other items, renaming there closes it.
    moreOpen = false;
  }

  function onFloorNameKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
    else if (e.key === 'Escape') {
      // Cancel: restore the saved name so the blur's commit changes nothing; keep the Escape here.
      e.stopPropagation();
      floorName = floors.find(f => f.id === activeFloorId)?.name ?? floorName;
      (e.target as HTMLInputElement).blur();
    }
  }

  function onRemoveFloor(id: string) {
    if (floors.length <= 1) return;
    removeFloor(id);
  }

  /** "Saved" shows briefly after each save and then fades; problems stay in the red bar (#22). */
  let savedNoticeVisible = $state(false);
  let savedNoticeTimer: ReturnType<typeof setTimeout> | undefined;
  function showSavedNotice() {
    savedNoticeVisible = true;
    clearTimeout(savedNoticeTimer);
    savedNoticeTimer = setTimeout(() => { savedNoticeVisible = false; }, SAVED_NOTICE_MS);
  }
  const SAVED_NOTICE_MS = 2000;
  let previousSaveState: string | undefined;
  onDestroy(saveState.subscribe(state => {
    if (state === 'saved' && previousSaveState && previousSaveState !== 'saved') showSavedNotice();
    previousSaveState = state;
  }));
  onDestroy(() => clearTimeout(savedNoticeTimer));

  async function save() {
    await manualSave();
    if (get(saveState) === 'saved' && !get(saveError)) showSavedNotice();
  }

  // Relative time for tooltip
  let secondsSinceSave = $state<number | null>(null);
  let lastSavedTime: Date | null = $state(null);
  onDestroy(lastSavedAt.subscribe(v => { lastSavedTime = v; updateLastSavedText(); }));
  const lastSavedText = $derived(secondsSinceSave === null ? $t('saveControls.never')
    : secondsSinceSave < 5 ? $t('saveControls.now')
    : secondsSinceSave < 60 ? $t('saveControls.seconds', { count: secondsSinceSave })
    : secondsSinceSave < 3600 ? $t('saveControls.minutes', { count: Math.floor(secondsSinceSave / 60) })
    : $t('saveControls.hours', { count: Math.floor(secondsSinceSave / 3600) }));

  function updateLastSavedText() {
    secondsSinceSave = lastSavedTime ? Math.floor((Date.now() - lastSavedTime.getTime()) / 1000) : null;
  }

  /** The export hint shows after the first export, not over the plan when the menu opens (#22). */
  function afterExport() {
    triggerTip('first-export', 300, 60);
  }

  function onExport2DPNG() {
    const p = get(currentProject);
    if (p) void exportPNGWithFeedback(p);
    exportOpen = false;
    afterExport();
  }

  let exporting3D = $state(false);
  async function onExport3DPNG() {
    if (exporting3D) return;
    const project = get(currentProject);
    const oldMode = mode;
    exporting3D = true; exportOpen = false; exportNotice.set(null);
    viewMode.set('3d');
    try {
      const blob = await captureMain3DPNG(openingLifetime.signal);
      const current = get(currentProject);
      if (current?.id !== project?.id || current?.activeFloorId !== project?.activeFloorId) return;
      const url = URL.createObjectURL(blob);
      try {
        const link = document.createElement('a');
        link.href = url; link.download = `${project?.name || 'floorplan'}-3d.png`; link.click();
      } finally { URL.revokeObjectURL(url); }
    } catch {
      if (!openingLifetime.signal.aborted) exportNotice.set({ title: 'exportNotice.png3DTitle', message: 'exportNotice.png3DFailed' });
    } finally {
      exporting3D = false;
      if (!openingLifetime.signal.aborted && oldMode === '2d' && get(viewMode) === '3d') viewMode.set('2d');
    }
  }

  function onExportJSON() {
    const p = get(currentProject);
    if (p) exportAsJSON(p);
    exportOpen = false; loadOpen = false;
  }

  async function onExportPackage() {
    const project = get(currentProject);
    exportOpen = false; loadOpen = false; packageError = null;
    if (!project) return;
    const snapshot = structuredClone(project);
    try {
      const { downloadProjectPackage } = await import('$lib/services/projectPackage');
      if (!openingLifetime.signal.aborted) downloadProjectPackage(snapshot);
    } catch (error) { packageError = error instanceof Error ? error.message : 'Could not export this project package.'; }
  }

  function onShareWithAssistant() {
    const project = get(currentProject);
    exportOpen = false;
    if (project) assistantShareProject = structuredClone(project);
  }

  function onExportInterchange() {
    const project = get(currentProject);
    exportOpen = false;
    if (project) downloadInterchangeJson(structuredClone(project));
  }

  /** The helper opens the tab synchronously, inside this click, before building the link. */
  function onOpenInPlanner(id: SiblingPlannerId) {
    const project = get(currentProject);
    exportOpen = false;
    if (project) void openInSiblingPlanner(structuredClone(project), id);
  }

  function onExportSVG() {
    const p = get(currentProject);
    if (p) exportSVGWithFeedback(p, get(locale));
    exportOpen = false;
    afterExport();
  }

  function onExportDXF() {
    const p = get(currentProject);
    if (p) exportDXFWithFeedback(p, get(locale));
    exportOpen = false;
    afterExport();
  }

  function onExportDWG() {
    const p = get(currentProject);
    exportOpen = false;
    afterExport();
    if (p) exportDWGWithFeedback(p, get(locale));
  }

  function onExportPDF() {
    const p = get(currentProject);
    if (p) exportPDF(p, get(locale));
    exportOpen = false;
    afterExport();
  }

  function onShareProject() {
    const p = get(currentProject);
    if (!p) return;
    const json = JSON.stringify(p, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${p.name || 'floorplan'}.openplan.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function newProject() {
    importError = null;
    exportOpen = false; loadOpen = false;
    try { await openProject(() => createDefaultProject(), 'new', openingLifetime.signal); }
    catch (error) { importError = error instanceof Error ? error.message : 'Could not open a new project.'; }
  }

  onMount(() => {
    const stopAutoSave = initAutoSave();
    initVersionHistory();
    const openSettings = () => { if (!hasOpenModal()) settingsOpen = true; };
    window.addEventListener('open-settings', openSettings);

    // Update relative timestamp every 15s
    const interval = setInterval(updateLastSavedText, 15000);

    function handleClickOutside(e: MouseEvent) {
      if (exportOpen && exportRef && !exportRef.contains(e.target as Node)) {
        exportOpen = false;
      }
      if (loadOpen && loadRef && !loadRef.contains(e.target as Node)) {
        loadOpen = false;
      }
      if (layerMenuOpen && layerMenuRef && !layerMenuRef.contains(e.target as Node)) {
        layerMenuOpen = false;
      }
      if (moreOpen && moreRef && !moreRef.contains(e.target as Node)) {
        moreOpen = false;
      }
      if (floorMenuOpen && floorMenuRef && !floorMenuRef.contains(e.target as Node)) {
        floorMenuOpen = false;
      }
    }
    function handleKeydown(e: KeyboardEvent) {
      if (hasOpenModal()) return;
      if (e.key !== 'Escape') return;
      if (exportOpen) exportOpen = false;
      if (loadOpen) loadOpen = false;
      if (layerMenuOpen) layerMenuOpen = false;
      if (e.key === 'Escape' && moreOpen) moreOpen = false;
      if (e.key === 'Escape' && floorMenuOpen) floorMenuOpen = false;
      if (e.key === 'Escape' && versionHistoryOpen) versionHistoryOpen = false;
      if (e.key === 'Escape' && areaOpen) areaOpen = false;
    }
    document.addEventListener('click', handleClickOutside, true);
    document.addEventListener('keydown', handleKeydown, true);
    return () => {
      window.removeEventListener('open-settings', openSettings);
      if (get(saveState) === 'unsaved') void autoSave();
      stopAutoSave();
      stopVersionHistory();
      document.removeEventListener('click', handleClickOutside, true);
      document.removeEventListener('keydown', handleKeydown, true);
      clearInterval(interval);
    };
  });

  function onImportJSON() {
    importError = null; loadOpen = false;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,.zip';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        await openProject(async () => {
          const data = /\.zip$/i.test(file.name)
            ? await extractRoomJsonFromZip(file)
            : JSON.parse(await file.text());
          if (isLibraryBackup(data)) throw new LibraryBackupFileError();
          return isRoomPlanJson(data)
            ? createProjectFromRoomPlan(data, interchangeProjectName(data, file.name.replace(/\.(json|zip)$/i, '')))
            : data;
        }, 'import', openingLifetime.signal);
      } catch (e: any) {
        if (e instanceof LibraryBackupFileError) { restoreFile = file; return; }
        const message = e?.message ?? 'Could not read this file.';
        importError = message.includes('No project was imported.') ? message : `${message} No project was imported.`;
      }
    };
    input.click();
    exportOpen = false;
  }

  function onImportPackage() {
    exportOpen = false; loadOpen = false; importError = null; packageOpen = true;
  }

  /** The imported copy is already in the library; switch the editor to it (the current plan is saved first). */
  async function openImportedPackage(id: string) {
    try {
      if (await openStoredProject(id, openingLifetime.signal)) packageOpen = false;
    } catch (error) {
      // The dialog stays on its "imported" message (the copy is in the library); this explains why it did not open here.
      importError = error instanceof Error ? error.message : 'Could not open the imported project.';
    }
  }
</script>

<div data-top-bar class="h-12 bg-gradient-to-r from-slate-800 to-slate-700 flex items-center px-4 gap-2 max-2xl:px-2 max-2xl:gap-1 max-sm:gap-0.5 shrink-0 shadow-sm">
  {#if embedded}
    <!-- Embedded: the host app owns the plan; "Done" saves and hands it back (docs/embedding.md). -->
    {#if $embedShowsDone}
    <button
      class="flex items-center gap-1 text-white/70 hover:text-white text-sm transition-colors"
      title={$t('embed.doneHint')}
      onclick={() => void $embedSession?.done()}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>
      <span>{$t('embed.done')}</span>
    </button>
    {/if}
  {:else}
  <!-- Back to Projects -->
  <a
    href={resolve('/')}
    class="flex items-center gap-1 text-white/70 hover:text-white text-sm transition-colors"
    title={$t('projectToolbar.back')}
  >
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
    <span class="hidden sm:inline">{$t('projectToolbar.projects')}</span>
  </a>
  {/if}

  <div class="h-5 w-px bg-white/20 max-xl:hidden"></div>

  {#if editingName}
    <input
      use:focusInlineEditor={{ select: true }}
      type="text"
      aria-label={$t('projectToolbar.name')}
      bind:value={projectName}
      onblur={onNameBlur}
      onkeydown={onNameKeydown}
      class="bg-white/20 text-white font-semibold px-2 py-0.5 rounded border border-white/30 outline-none text-sm w-40"
    />
  {:else}
    <button
      class="font-semibold text-white text-sm hover:bg-white/10 px-2 py-0.5 rounded transition-colors max-w-[12rem] truncate max-xl:max-w-[4rem]"
      onclick={() => editingName = true}
      title={$t('projectToolbar.rename')}
    >{projectName}</button>
  {/if}

  <div class="h-5 w-px bg-white/20 max-xl:hidden"></div>

  <!-- Floor selector as buttons (in overflow menu on mobile) -->
  <div class="flex items-center gap-1 max-xl:hidden">
    {#if editingFloorName && !moreOpen}
      <input
        use:focusInlineEditor={{ select: true }}
        type="text"
        maxlength={MAX_FLOOR_NAME_LENGTH}
        aria-label={$t('floorControls.name')}
        bind:value={floorName}
        onblur={onFloorNameBlur}
        onkeydown={onFloorNameKeydown}
        class="w-32 rounded bg-white/20 px-2 py-1 text-xs text-white border border-white/30 outline-none"
      />
    {:else}
      <select aria-label={$t('floorControls.current')} value={activeFloorId} onchange={(e) => setActiveFloor(e.currentTarget.value)}
        class="w-32 rounded bg-slate-700 px-2 py-1 text-xs text-white" title={$t('floorControls.switch')}>
        {#each floors as fl}<option value={fl.id}>{fl.name}</option>{/each}
      </select>
      <button
        onclick={startFloorRename}
        class="p-1 text-white/60 hover:text-white hover:bg-white/10 rounded transition-colors"
        title={$t('floorControls.rename')}
        aria-label={$t('floorControls.rename')}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
      </button>
      <!-- Removing a floor is its own button, not hidden in the add menu (#21). -->
      <button
        onclick={() => onRemoveFloor(activeFloorId)}
        disabled={floors.length <= 1}
        class="p-1 text-white/60 hover:text-white hover:bg-white/10 rounded transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
        title={$t('floorControls.remove')}
        aria-label={$t('floorControls.remove')}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
      </button>
    {/if}
    <div class="relative" bind:this={floorMenuRef}>
      <button
        onclick={() => floorMenuOpen = !floorMenuOpen}
        class="text-white/80 hover:text-white text-xs hover:bg-white/10 px-1.5 py-0.5 rounded transition-colors"
        title={$t('floorControls.add')}
        aria-label={$t('floorControls.add')}
        aria-expanded={floorMenuOpen}
      >+</button>
      {#if floorMenuOpen}
        <div data-popup="menu" class="absolute left-0 top-full mt-1 bg-white rounded-lg shadow-lg border border-gray-200 py-1 w-64 z-50">
          <div class="px-3 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">{$t('floorControls.top')}</div>
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => onAddFloor('outer')}>
            {$t('floorControls.exterior')} <span class="text-gray-400">{$t('floorControls.footprint')}</span>
          </button>
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => onAddFloor('copy')}>
            {$t('floorControls.all')} <span class="text-gray-400">{$t('floorControls.partitions')}</span>
          </button>
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => onAddFloor('empty')}>
            {$t('floorControls.empty')}
          </button>
          <hr class="my-1 border-gray-100" />
          <div class="px-3 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">{$t('floorControls.below')}</div>
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" aria-label={$t('floorControls.belowChoice', { action: $t('floorControls.below'), choice: $t('floorControls.exterior') })} onclick={() => onAddFloor('outer', 'below')}>
            {$t('floorControls.exterior')} <span class="text-gray-400">{$t('floorControls.footprint')}</span>
          </button>
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" aria-label={$t('floorControls.belowChoice', { action: $t('floorControls.below'), choice: $t('floorControls.all') })} onclick={() => onAddFloor('copy', 'below')}>
            {$t('floorControls.all')} <span class="text-gray-400">{$t('floorControls.partitions')}</span>
          </button>
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" aria-label={$t('floorControls.belowChoice', { action: $t('floorControls.below'), choice: $t('floorControls.empty') })} onclick={() => onAddFloor('empty', 'below')}>
            {$t('floorControls.empty')}
          </button>
          <hr class="my-1 border-gray-100" />
          <!-- Storey height, elevation and slab of every floor (#27). -->
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" title={$t('floorsDialog.hint')} onclick={() => { floorsOpen = true; floorMenuOpen = false; }}>
            {$t('floorsDialog.title')}…
          </button>
        </div>
      {/if}
    </div>
    <span class="text-white/40 text-[10px] ml-1 max-2xl:hidden" title={$t('floorControls.count', { count: floors.length })}>{$t('floorControls.countShort', { count: floors.length })}</span>
  </div>

  <div class="flex-1"></div>

  <!-- Edit -->
  <button onclick={undo} class="p-1.5 max-sm:p-1 text-white/80 hover:text-white hover:bg-white/10 rounded transition-colors" title={$t('projectToolbar.undoHint')} aria-label={$t('projectToolbar.undo')}>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>
  </button>
  <button onclick={redo} class="p-1.5 max-sm:p-1 text-white/80 hover:text-white hover:bg-white/10 rounded transition-colors" title={$t('projectToolbar.redoHint')} aria-label={$t('projectToolbar.redo')}>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.13-9.36L23 10"/></svg>
  </button>
  <!-- The list of last steps opens where undo and redo are (#23). -->
  {#if onToggleHistory}
    <button
      onclick={(event) => onToggleHistory?.(event.currentTarget)}
      class="p-1 -ml-1 rounded transition-colors {historyOpen ? 'bg-white/20 text-white' : 'text-white/80 hover:text-white hover:bg-white/10'}"
      title={$t('undoHistory.title')}
      aria-label={$t('editorPanels.history')}
      aria-expanded={historyOpen}
    >
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
    </button>
  {/if}

  <div class="h-5 w-px bg-white/20 max-xl:hidden"></div>

  <!-- View: plan or wall elevation, 2D or 3D, and what the plan shows (#21, #24) -->
  <!-- Plan / Elevation sub-toggle (2D only) — sits left of the 2D/3D pill so the
       two switches read as a family; mobile (<md) uses the overflow menu instead -->
  {#if mode === '2d'}
    <div class="flex bg-white/15 rounded-full p-0.5 max-xl:hidden">
      <button
        onclick={exitElevation}
        class="px-3 max-2xl:px-2 py-1 text-xs font-semibold rounded-full transition-colors flex items-center gap-1.5 {!$elevationWallId ? 'bg-white text-slate-800' : 'text-white/80 hover:text-white'}"
        title={$t('toolbarView.planHint')}
        aria-label={$t('toolbarView.plan')}
        aria-pressed={!$elevationWallId}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="1"/><path d="M3 12h8"/><path d="M11 12v9"/><path d="M15 3v6"/></svg>
        <span class="max-2xl:hidden">{$t('toolbarView.plan')}</span>
      </button>
      <button
        onclick={enterElevation}
        class="px-3 max-2xl:px-2 py-1 text-xs font-semibold rounded-full transition-colors flex items-center gap-1.5 {$elevationWallId ? 'bg-white text-slate-800' : $elevationPickMode ? 'bg-blue-500 text-white' : 'text-white/80 hover:text-white'}"
        title={$elevationPickMode ? $t('toolbarView.pickHint') : $t('toolbarView.elevationHint')}
        aria-label={$t('toolbarView.elevation')}
        aria-pressed={!!$elevationWallId || $elevationPickMode}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7v9H3z"/><rect x="10" y="14" width="4" height="6"/><rect x="5.5" y="13" width="3" height="3"/></svg>
        <span class="max-2xl:hidden">{$t('toolbarView.elevation')}</span>
      </button>
    </div>
  {/if}

  <!-- 2D/3D pill toggle -->
  <div class="flex bg-white/15 rounded-full p-0.5">
    <button
      onclick={() => setMode('2d')}
      class="px-3 max-xl:px-2 max-sm:px-1.5 py-1 text-xs font-semibold rounded-full transition-colors {mode === '2d' ? 'bg-white text-slate-800' : 'text-white/80 hover:text-white'}"
      title={$t('toolbarView.mode2dHint')}
      aria-pressed={mode === '2d'}
    >2D</button>
    <button
      onclick={() => setMode('3d')}
      class="px-3 max-xl:px-2 max-sm:px-1.5 py-1 text-xs font-semibold rounded-full transition-colors {mode === '3d' ? 'bg-white text-slate-800' : 'text-white/80 hover:text-white'}"
      title={$t('toolbarView.mode3dHint')}
      aria-pressed={mode === '3d'}
    >3D</button>
  </div>

  <!-- One place for what the plan shows, in 2D, 3D and exports (#24). -->
  <div class="relative" bind:this={layerMenuRef}>
    <button
      onclick={() => { layerMenuOpen = !layerMenuOpen; exportOpen = false; loadOpen = false; }}
      class="px-2 py-1.5 text-sm rounded transition-colors flex items-center gap-1.5 {layerMenuOpen ? 'text-white bg-white/20' : 'text-white/80 hover:text-white hover:bg-white/10'}"
      title={$t('layerVisibility.title')}
      aria-expanded={layerMenuOpen}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
      <span class="max-2xl:hidden">{$t('layers.title')}</span>
    </button>
    {#if layerMenuOpen}
      <div data-popup="menu" class="absolute right-0 top-full mt-1 max-md:fixed max-md:right-auto max-md:left-2 max-md:top-12 bg-white rounded-lg shadow-lg border border-gray-200 p-3 w-60 max-w-[calc(100vw-1rem)] z-50 max-h-[70vh] overflow-y-auto">
        <LayerVisibilityMenu />
      </div>
    {/if}
  </div>


  <!-- Snap to grid toggle: drawn from the store, which the Command Palette also toggles -->
  <button
    onclick={() => snapEnabled.update(v => !v)}
    class="p-1.5 rounded transition-colors max-xl:hidden {$snapEnabled ? 'text-white bg-white/20' : 'text-white/40 hover:text-white/70 hover:bg-white/10'}"
    title={`${$t('toolbarView.snap')} (${$snapEnabled ? $t('toolbarView.on') : $t('toolbarView.off')})`}
    aria-label={$t('toolbarView.snap')}
    aria-pressed={$snapEnabled}
  >
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>
    </svg>
  </button>

  <!-- Select / Pan toggle (mobile pans with two fingers; toggle lives in overflow menu) -->
  {#if mode === '2d'}
  <div data-pan-switch class="flex bg-white/15 rounded-full p-0.5 max-xl:hidden">
    <button
      onclick={() => panMode.set(false)}
      class="px-2 py-1 text-xs font-semibold rounded-full transition-colors {!$panMode ? 'bg-white text-slate-800' : 'text-white/80 hover:text-white'}"
      title={$t('toolbarView.selectHint')}
      aria-label={$t('toolbarView.selectLabel')}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l7.07 16.97 2.51-7.39 7.39-2.51L3 3z"/><path d="M13 13l6 6"/></svg>
    </button>
    <button
      onclick={() => panMode.set(true)}
      class="px-2 py-1 text-xs font-semibold rounded-full transition-colors {$panMode ? 'bg-white text-slate-800' : 'text-white/80 hover:text-white'}"
      title={$t('toolbarView.panHint')}
      aria-label={$t('toolbarView.panLabel')}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11V6a2 2 0 0 0-4 0v1"/><path d="M14 10V4a2 2 0 0 0-4 0v2"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/></svg>
    </button>
  </div>
  {/if}

  <div class="h-5 w-px bg-white/20 max-xl:hidden"></div>

  <!-- File: saving, loading and export (#21, #22) -->
  <div class="relative shrink-0">
    <!-- On a phone the label gives way to an icon, so the top bar fits 390 px in every language. -->
    <button onclick={save} class="px-3 py-1.5 max-xl:px-2.5 max-sm:px-1.5 text-sm text-white font-semibold rounded-lg border border-white/40 hover:bg-white/10 transition-colors" title={`${lastSavedText} · Ctrl+S`}>
      <svg class="sm:hidden" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
      <span class="max-sm:sr-only">{$t('saveControls.save')}</span>
    </button>
    <!-- "Saved" appears under the button after each save and fades, so it takes no room in the bar;
         the red bar below speaks up when saving fails (#22). -->
    <span class="absolute right-0 top-full mt-1.5 z-40 pointer-events-none text-[11px] font-medium max-xl:hidden" aria-live="polite">
      <span data-save-status={$saveState} class="block whitespace-nowrap rounded-full bg-slate-800/90 px-2 py-0.5 shadow transition-opacity duration-700 {$saveState === 'saved' ? 'text-emerald-400' : 'text-white/80'} {$saveState === 'saved' && !savedNoticeVisible ? 'opacity-0' : 'opacity-100'}" title={lastSavedText}>
      {#if $saveState === 'saving'}
        {$t('saveControls.saving')}
      {:else if $saveState === 'saved'}
        {$t('saveControls.saved')}
      {:else}
        {$t('saveControls.unsaved')}
      {/if}
      </span>
    </span>
  </div>

  <!-- Load: earlier versions of this plan, a plan from a file, and backups (#22). -->
  <div class="relative" bind:this={loadRef}>
    <button
      onclick={() => { loadOpen = !loadOpen; exportOpen = false; }}
      class="px-3 py-1.5 max-xl:px-2 max-sm:px-1.5 text-sm text-white/90 hover:text-white hover:bg-white/10 rounded transition-colors flex items-center gap-1.5"
      title={$t('loadMenu.title')}
      aria-label={$t('loadMenu.title')}
      aria-expanded={loadOpen}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
      <span class="max-xl:hidden">{$t('loadMenu.title')}</span>
    </button>
    {#if loadOpen}
      <div data-popup="menu" class="absolute right-0 top-full mt-1 bg-white rounded-lg shadow-lg border border-gray-200 py-1 w-60 z-50 max-h-[70vh] overflow-y-auto">
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={() => { versionHistoryOpen = true; loadOpen = false; }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          {$t('versions.title')}
        </button>
        <p class="px-3 pb-2 text-xs text-gray-500">{$t('loadMenu.versionsHelp')}</p>
        <!-- Opening another plan belongs to the host app when embedded. -->
        {#if !embedded}
        <div class="h-px bg-gray-100 my-1"></div>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={onImportJSON}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
          {$t('exportMenu.import')}
        </button>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={onImportPackage}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
          {$t('exportMenu.importPackage')}
        </button>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={newProject}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          {$t('library.new')}
        </button>
        {/if}
        <div class="h-px bg-gray-100 my-1"></div>
        <p class="px-3 pt-1 pb-1 text-xs text-gray-500">{$t('loadMenu.backupTitle')}</p>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={onExportJSON}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>
          {$t('exportMenu.json')}
        </button>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={onExportPackage}>{$t('exportMenu.package')}</button>
        <p class="px-3 pb-2 text-xs text-gray-500">{$t('exportMenu.packageHelp')}</p>
      </div>
    {/if}
  </div>
  <!-- Export dropdown -->
  <div class="relative" bind:this={exportRef}>
    <button
      onclick={() => { exportOpen = !exportOpen; loadOpen = false; }}
      class="px-3 py-1.5 max-xl:px-2 max-sm:px-1.5 text-sm text-white/90 hover:text-white hover:bg-white/10 rounded transition-colors flex items-center gap-1.5"
      title={$t('exportMenu.title')}
      aria-label={$t('exportMenu.title')}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
      <span class="max-xl:hidden">{$t('exportMenu.title')}</span>
    </button>
    {#if exportOpen}
      <div data-popup="menu" class="absolute right-0 top-full mt-1 bg-white rounded-lg shadow-lg border border-gray-200 py-1 w-56 z-50 max-h-[70vh] overflow-y-auto">
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={() => { exportOpen = false; window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', ctrlKey: true })); }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
          {$t('print.entry')}
        </button>
        <div class="h-px bg-gray-100 my-1"></div>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={onExport2DPNG}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>
          {$t('exportMenu.png2d')}
        </button>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={onExport3DPNG} disabled={exporting3D}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>
          {$t('exportMenu.png3d')}
        </button>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={onExportSVG}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 19V5"/><path d="M5 12l7-7 7 7"/></svg>
          {$t('exportMenu.svg')}
        </button>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={onExportDXF}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 16h2"/><path d="M14 16h2"/></svg>
          {$t('exportMenu.dxf')}
        </button>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={onExportDWG}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 16h6"/></svg>
          {$t('exportMenu.dwg')}
        </button>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={onExportPDF}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 11v6"/><path d="M8 11v6"/><path d="M12 11v6"/></svg>
          {$t('exportMenu.pdf')}
        </button>
        <p class="px-3 pb-2 text-xs text-gray-500">{$t('exportMenu.planHelp')}</p>
        <!-- Opening other projects, other planners and uploads belong to the host app when embedded. -->
        {#if !embedded}
        <div class="h-px bg-gray-100 my-1"></div>
        <p class="px-3 pt-1 pb-1 text-xs text-gray-500">{$t('exportMenu.plannersTitle')}</p>
        {#each SIBLING_PLANNERS as planner (planner.id)}
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => onOpenInPlanner(planner.id)}>{$t('exportMenu.openIn', { name: planner.name })}</button>
        {/each}
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={onExportInterchange}>{$t('exportMenu.interchange')}</button>
        <p class="px-3 pb-2 text-xs text-gray-500">{$t('exportMenu.interchangeHelp')}</p>
        <div class="h-px bg-gray-100 my-1"></div>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={onShareWithAssistant}>{$t('exportMenu.assistant')}</button>
        {/if}
      </div>
    {/if}
  </div>

  <div class="h-5 w-px bg-white/20 max-xl:hidden"></div>

  <!-- More -->
  <!-- Zoom remains available on the canvas and in the compact toolbar menu. -->

  <!-- Laser meter (Web Bluetooth); hidden where the browser has none, such as Safari on iOS. -->
  {#if laserMeterSupported}
    <button
      onclick={toggleLaser}
      class="p-1.5 rounded transition-colors flex items-center gap-1 max-xl:hidden {$laserMeter.status === 'connected' ? 'text-emerald-300 bg-white/15' : $laserMeter.status === 'error' ? 'text-rose-300 hover:bg-white/10' : laserBusy ? 'text-amber-300 bg-white/10 animate-pulse' : 'text-white/80 hover:text-white hover:bg-white/10'}"
      title={laserTitle}
      aria-label={$t('laserMeter.label')}
      data-testid="laser-meter"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="12" height="8" rx="1.5"/><path d="M15 12h6"/><path d="M19 10l2 2-2 2"/></svg>
      {#if $laserMeter.status === 'connected' && laserReadingText}
        <span class="text-[11px] font-medium tabular-nums max-md:hidden">{laserReadingText}</span>
      {/if}
    </button>
  {/if}

  <!-- Area summary button -->

  <!-- Area summary button -->
  <button
    onclick={() => areaOpen = true}
    class="px-2 py-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded transition-colors max-xl:hidden"
    title={$t('areaSummary.title')}
    aria-label={$t('areaSummary.title')}
  >
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M9 3v18"/></svg>
  </button>

  <!-- Settings button -->
  <button
    onclick={() => settingsOpen = true}
    class="px-2 py-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded transition-colors max-xl:hidden"
    title={$t('settings.title')}
    aria-label={$t('settings.title')}
  >
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
  </button>

  <!-- Overflow menu (mobile only): secondary actions hidden from the condensed bar -->
  <div class="relative xl:hidden" bind:this={moreRef}>
    <button
      bind:this={moreButton}
      onclick={() => moreOpen = !moreOpen}
      class="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded transition-colors"
      title={$t('toolbarView.more')}
      aria-label={$t('toolbarView.moreActions')}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
    </button>
    {#if moreOpen}
      <div data-popup="menu" class="absolute right-0 top-full mt-1 bg-white rounded-lg shadow-lg border border-gray-200 py-1 w-56 z-50 max-h-[70vh] overflow-y-auto">
        {#if floors.length > 1 || mode === '2d'}
          <div class="px-3 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">{$t('floorControls.floors')}</div>
          {#each floors as fl}
            <button class="w-full px-3 py-2 text-sm hover:bg-gray-100 text-left flex items-center gap-2 {fl.id === activeFloorId ? 'text-blue-600 font-semibold' : 'text-gray-700'}" onclick={() => { setActiveFloor(fl.id); moreOpen = false; }}>
              {fl.name}{fl.id === activeFloorId ? ' ✓' : ''}
            </button>
          {/each}
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => { onAddFloor('outer'); }}>+ {$t('floorControls.add')} <span class="text-gray-400">{$t('floorControls.outerHint')}</span></button>
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => { onAddFloor('copy'); }}>+ {$t('floorControls.add')} <span class="text-gray-400">{$t('floorControls.allHint')}</span></button>
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => { onAddFloor('empty'); }}>+ {$t('floorControls.add')} <span class="text-gray-400">{$t('floorControls.emptyHint')}</span></button>
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => { onAddFloor('outer', 'below'); }}>+ {$t('floorControls.below')} <span class="text-gray-400">{$t('floorControls.outerHint')}</span></button>
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => { onAddFloor('empty', 'below'); }}>+ {$t('floorControls.below')} <span class="text-gray-400">{$t('floorControls.emptyHint')}</span></button>
          {#if editingFloorName}
            <input
              use:focusInlineEditor={{ select: true }}
              type="text"
              maxlength={MAX_FLOOR_NAME_LENGTH}
              aria-label={$t('floorControls.name')}
              bind:value={floorName}
              onblur={onFloorNameBlur}
              onkeydown={onFloorNameKeydown}
              class="mx-3 my-1 w-[calc(100%-1.5rem)] rounded border border-gray-300 px-2 py-1 text-sm text-gray-800 outline-none focus:border-blue-400"
            />
          {:else}
            <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={startFloorRename}>{$t('floorControls.rename')}</button>
          {/if}
          <button class="w-full px-3 py-2 text-sm text-red-700 hover:bg-gray-100 text-left disabled:opacity-40" disabled={floors.length <= 1}
            onclick={() => { onRemoveFloor(activeFloorId); moreOpen = false; }}>{$t('floorControls.remove')}</button>
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => { floorsOpen = true; moreOpen = false; }}>{$t('floorsDialog.title')}</button>
          <div class="h-px bg-gray-100 my-1"></div>
        {/if}
        {#if mode === '2d'}
          <div class="px-3 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">{$t('toolbarView.view')}</div>
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => canvasZoom.update(z => Math.min(10, z * 1.25))}>{$t('toolbarView.zoomIn')}</button>
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => canvasZoom.update(z => Math.max($canvasMinimumZoom, z / 1.25))}>{$t('toolbarView.zoomOut')}</button>
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => canvasZoom.set(1)}>{$t('toolbarView.resetZoom')} ({$canvasZoom < 0.01 ? ($canvasZoom * 100).toPrecision(2) : Math.round($canvasZoom * 100)}%)</button>
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => panMode.update(v => !v)}>{$panMode ? '✓ ' : ''}{$t('toolbarView.pan')}</button>
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" aria-pressed={$snapEnabled} onclick={() => snapEnabled.update(v => !v)}>{$snapEnabled ? '✓ ' : ''}{$t('toolbarView.snap')}</button>
          {#if onToggleLayers}
            <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" aria-pressed={layersOpen} onclick={() => { onToggleLayers?.(); moreOpen = false; }}>{$t('elements.title')}</button>
          {/if}
          <div class="h-px bg-gray-100 my-1"></div>
        {/if}
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={toggleElevationView}>{$elevationWallId ? '✓ ' : ''}{$t('toolbarView.elevationView')}</button>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => { areaOpen = true; moreOpen = false; }}>{$t('areaSummary.title')}</button>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => { settingsOpen = true; moreOpen = false; }}>{$t('settings.title')}</button>
        <a href={USER_GUIDE_URL} target="_blank" rel="noopener" class="block w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => { moreOpen = false; }}>{$t('help.userGuide')}</a>
      </div>
    {/if}
  </div>

</div>

{#if $saveError}
  <div role="alert" class="flex flex-wrap items-center gap-3 bg-red-50 border-b border-red-200 px-4 py-3 text-sm text-red-900">
    <span class="flex-1 min-w-48">{$t('saveControls.error')} {projectServiceMessage($saveError, $locale)}</span>
    {#if $saveConflict}
      <button class="font-semibold underline disabled:opacity-50" disabled={$savingCopy} onclick={saveCurrentAsCopy}>{$savingCopy ? $t('saveControls.savingCopy') : $t('saveControls.copy')}</button>
    {:else}
      <button class="font-semibold underline" onclick={save}>{$t('saveControls.retry')}</button>
    {/if}
    <button class="font-semibold underline" onclick={onExportJSON}>{$t('saveControls.backup')}</button>
  </div>
{/if}

<SettingsDialog bind:open={settingsOpen} />
<FloorsDialog bind:open={floorsOpen} />
<VersionHistoryPanel bind:open={versionHistoryOpen} />

{#if areaOpen}
<dialog use:modalDialog class="modal-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/40" aria-label={$t('areaSummary.title')} onclick={(e) => { if (e.target === e.currentTarget) areaOpen = false; }} oncancel={(e) => { e.preventDefault(); areaOpen = false; }}>
  <div class="bg-white rounded-xl shadow-2xl w-[420px] max-w-[calc(100vw-2rem)] max-h-[80vh] overflow-hidden">
    <div class="flex items-center justify-between px-5 py-3 border-b border-gray-200">
      <h2 class="text-base font-semibold text-gray-800">📐 {$t('areaSummary.title')}</h2>
      <button aria-label={$t('areaSummary.close')} onclick={() => areaOpen = false} class="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
    </div>
    <div class="overflow-y-auto max-h-[calc(80vh-52px)] p-1">
      <AreaSummaryPanel />
    </div>
  </div>
</dialog>
{/if}

{#if importError}
  <ImportError title={$t('projectToolbar.openError')} message={importError} onDismiss={() => importError = null} />
{/if}
{#if packageError}<ImportError title={$t('projectToolbar.packageError')} message={packageError} onDismiss={() => packageError = null} />{/if}
{#if packageOpen}<ProjectPackageDialog onclose={() => packageOpen = false} onimported={openImportedPackage} />{/if}
{#if restoreFile}<LibraryRestoreDialog file={restoreFile} onclose={() => restoreFile = null} onrestored={async () => {}} />{/if}
{#if assistantShareProject}<AssistantShareDialog project={assistantShareProject} onclose={() => assistantShareProject = null} />{/if}

<ExportNotice />

<style>
  /* Fingers need bigger targets than a mouse (#21): at least 44 px on touch screens. */
  @media (pointer: coarse) {
    [data-top-bar] {
      height: 3.5rem;
    }
    [data-top-bar] > button,
    [data-top-bar] > div > button {
      min-height: 44px;
    }
  }
  /* Wider touch targets where the bar has room; a phone keeps every control in one row. */
  @media (pointer: coarse) and (min-width: 640px) {
    [data-top-bar] > button,
    [data-top-bar] > div > button {
      min-width: 40px;
    }
  }
  /* The wall tablet (1280 px, touch) pans with two fingers, so the select/pan switch
     gives its room to Save, Load and Export there (#21). */
  @media (pointer: coarse) and (max-width: 1535px) {
    [data-top-bar] [data-pan-switch] {
      display: none;
    }
  }
</style>
