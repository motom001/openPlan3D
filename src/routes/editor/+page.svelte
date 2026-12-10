<script lang="ts">
  import { t, locale, whenLocaleReady } from '$lib/i18n';
  import { isLocale } from '$lib/i18n/languages';
  import { projectServiceMessage } from '$lib/i18n/projectServiceMessages';
  import { projectValidationMessage } from '$lib/i18n/projectValidationMessages';
  import { CaptureImportError } from '$lib/i18n/captureImportError';
  import { modalDialog, hasOpenModal } from '$lib/utils/modalDialog';
  import { onMount } from 'svelte';
  import { get } from 'svelte/store';
  import { resolve } from '$app/paths';
  import { replaceState } from '$app/navigation';
  import { page } from '$app/state';
  import { reportLoadingFailure } from '$lib/services/deployment';
  import { currentProject, viewMode, selectedElementId, selectedRoomId, createDefaultProject, loadProject, selectedTool, placingFurnitureId, placingEntourageId, elevationWallId, elevationPickMode } from '$lib/stores/project';
  import { USER_GUIDE_URL } from '$lib/stores/exportNotice';
  import { interchangeProjectName } from '$lib/utils/interchange';
  import { captureProjectName } from '$lib/utils/defaultNames';
  import { localStore, storageErrorMessage, downloadLibraryBackup } from '$lib/services/datastore';
  import { autoSave, markClean, saveState } from '$lib/stores/saveStatus';
  import { startAgentBridge } from '$lib/services/agentBridge';
  import { isEmbedded, isEmbedView, embedTemplateOffer } from '$lib/services/embedMode';
  import EmbedTemplates from '$lib/components/EmbedTemplates.svelte';
  import { createProjectFromRoomPlan, isRoomPlanJson } from '$lib/utils/roomplanImport';
  import TopBar from '$lib/components/toolbar/TopBar.svelte';
  import BuildPanel from '$lib/components/sidebar/BuildPanel.svelte';
  import PropertiesPanel from '$lib/components/sidebar/PropertiesPanel.svelte';
  import LayersPanel from '$lib/components/sidebar/LayersPanel.svelte';
  import ElementsButton from '$lib/components/editor/ElementsButton.svelte';
  import { elementsOpen, helpOpen } from '$lib/stores/panelState';
  import PropertiesTab from '$lib/components/sidebar/PropertiesTab.svelte';
  import PropertiesEmpty from '$lib/components/sidebar/PropertiesEmpty.svelte';

  import FloorPlanCanvas from '$lib/components/editor/FloorPlanCanvas.svelte';
  import { projectSettings } from '$lib/stores/settings';
  import { nudgeStepLabel } from '$lib/utils/nudge';
  import AlignmentToolbar from '$lib/components/editor/AlignmentToolbar.svelte';
  import UndoHistoryPanel from '$lib/components/editor/UndoHistoryPanel.svelte';
  import LiveAnnouncer from '$lib/components/editor/LiveAnnouncer.svelte';
  import CommandPalette from '$lib/components/editor/CommandPalette.svelte';
  import ElevationView from '$lib/components/editor/ElevationView.svelte';
  import PrintLayout from '$lib/components/editor/PrintLayout.svelte';
  import SplitView from '$lib/components/editor/SplitView.svelte';
  import LookEditSwitch from '$lib/components/shared/LookEditSwitch.svelte';
  import { splitPreferred, wideScreen } from '$lib/stores/splitView';
  import OnboardingTooltip from '$lib/components/OnboardingTooltip.svelte';
  import LookHint from '$lib/components/editor/LookHint.svelte';
  import { viewOnly, startEditorMode } from '$lib/stores/viewOnly';
  import { lookEditEditing, chooseEditing } from '$lib/stores/lookEdit';
  import { closeTip, closeTipOutside } from '$lib/stores/onboarding.svelte';

  // Embedded view mode: the plan in 3D only, nothing to edit (docs/embedding.md).
  const embedView = isEmbedView();
  const embedded = isEmbedded();
  if (embedView) viewMode.set('3d');

  let commandPaletteOpen = $state(false);
  let printOpen = $state(false);

  // Lazy-load ThreeViewer to avoid loading Three.js (~1.4MB) until 3D mode is activated
  let ThreeViewer: any = $state(null);
  $effect(() => {
    if ((mode === '3d' || split) && !ThreeViewer) {
      import('$lib/components/viewer3d/ThreeViewer.svelte').then(m => { ThreeViewer = m.default; }).catch(() => {
        viewMode.set('2d');
        reportLoadingFailure();
      });
    }
  });

  let mode = $state<'2d' | '3d'>('2d');
  // Plan and 3D side by side on a wide screen (#206); narrower screens show the plan alone.
  let split = $derived(mode === '2d' && !embedView && $splitPreferred && $wideScreen);
  let ready = $state(false);
  // A wall tablet has no keyboard: the shortcuts start folded there (#30).
  const touchScreen = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true;
  let shortcutCopyState = $state<'idle' | 'copying' | 'copied' | 'failed'>('idle');
  let shortcutCopyGeneration = 0;
  const canvasMouse = $derived([[$t('shortcuts.panCanvas'), $t('shortcuts.panDrag')], [$t('shortcuts.panCanvas'), $t('shortcuts.spaceDrag')], [$t('shortcuts.centerView'), $t('shortcuts.doubleClick')], [$t('shortcuts.rotate'), $t('shortcuts.wheelOver')], [$t('shortcuts.renameRoom'), 'F2']] as const);
  $effect(() => {
    $helpOpen;
    shortcutCopyGeneration++;
    shortcutCopyState = 'idle';
  });
  let showUndoHistory = $state(false);
  let historyTrigger: HTMLButtonElement | undefined = $state();
  function toggleHistory(trigger: HTMLButtonElement) {
    historyTrigger = trigger;
    showUndoHistory = !showUndoHistory;
  }

  // Mobile (< md): BuildPanel becomes an off-canvas drawer toggled by the Tools FAB.
  let buildPanelOpen = $state(false);
  // Close the drawer once the user has picked a tool / item so the canvas is usable
  selectedTool.subscribe(() => { if (buildPanelOpen) buildPanelOpen = false; });
  placingFurnitureId.subscribe((id) => { if (id && buildPanelOpen) buildPanelOpen = false; });
  // A symbol armed while the select tool is already active changes no tool, so it closes the drawer itself.
  placingEntourageId.subscribe((id) => { if (id && buildPanelOpen) buildPanelOpen = false; });

  // iOS capture handoff (?import=CODE → fetch RoomPlan JSON from Firebase Storage inbox)
  let importingCapture = $state(false);
  let importError = $state<string | CaptureImportError | null>(null);
  let loadError = $state<string | null>(null);
  // The plan the embedding app sent could not be opened: why, instead of an endless "Loading …".
  let embedRefused = $state<string | null>(null);

  async function backupLibrary() {
    try { await downloadLibraryBackup(); }
    catch (error) { loadError = storageErrorMessage(error); }
  }

  /** Fetch a RoomPlan capture uploaded by the iOS app and open it as a new project. Returns true on success. */
  async function importCaptureFromCode(code: string): Promise<boolean> {
    importingCapture = true;
    try {
      const url = `https://firebasestorage.googleapis.com/v0/b/openplan3d.firebasestorage.app/o/inbox%2F${code}.json?alt=media`;
      let res: Response;
      try {
        res = await fetch(url);
      } catch {
        throw new CaptureImportError('captureImport.network');
      }
      if (res.status === 404) {
        throw new CaptureImportError('captureImport.missing', { code });
      }
      if (!res.ok) {
        throw new CaptureImportError('captureImport.http', { status: res.status });
      }
      let data: any;
      try {
        data = await res.json();
      } catch {
        throw new CaptureImportError('captureImport.json');
      }
      if (!isRoomPlanJson(data)) {
        throw new CaptureImportError('captureImport.format');
      }
      // A sibling planner's plan keeps its own title; iPhone captures keep the code-based name.
      const project = createProjectFromRoomPlan(data, interchangeProjectName(data, captureProjectName(code)));
      loadProject(project);
      // A storage failure must not discard a successfully downloaded capture.
      await autoSave();
      // Remove ?import=CODE so a refresh doesn't re-import
      replaceState(resolve(`/editor?id=${project.id}`), page.state);
      return true;
    } catch (e: any) {
      importError = e instanceof CaptureImportError ? e : e?.message ?? new CaptureImportError('captureImport.fallback');
      return false;
    } finally {
      importingCapture = false;
    }
  }

  viewMode.subscribe((m) => {
    mode = m;
    if (m === '3d') {
      // Clear selection when entering 3D — start in view-only mode
      selectedElementId.set(null);
      selectedRoomId.set(null);
      elevationPickMode.set(false);
    }
  });

  async function initializeEditor() {
    loadError = null;
    try {
      // A new plan's first floor is named in the interface language, which arrives just after the page mounts.
      await whenLocaleReady();
      const url = new URL(window.location.href);

      // iOS capture handoff: ?import=CODE
      const rawCode = url.searchParams.get('import');
      if (rawCode) {
        const code = rawCode.toUpperCase();
        if (/^[A-Z2-9]{4,32}$/.test(code)) {
          if (await importCaptureFromCode(code)) {
            ready = true;
            return;
          }
          // Import failed — fall through to the normal load flow (error shown via toast)
        } else {
          importError = new CaptureImportError('captureImport.code');
        }
      }

      const id = url.searchParams.get('id');
      if (id) {
        // A new/imported project may exist only in memory if its first save failed.
        const pending = get(currentProject);
        if (pending?.id === id && get(saveState) !== 'saved') { ready = true; return; }
        const project = await localStore.load(id);
        if (project) {
          loadProject(project);
          markClean();
        } else {
          const p = createDefaultProject();
          loadProject(p);
          await autoSave();
          replaceState(resolve(`/editor?id=${p.id}`), page.state);
        }
      } else {
        const p = createDefaultProject();
        loadProject(p);
        await autoSave();
        replaceState(resolve(`/editor?id=${p.id}`), page.state);
      }
      ready = true;
    } catch (error) {
      loadError = storageErrorMessage(error);
    }
  }

  // Embed mode (docs/embedding-v1.md): nothing is opened from the library or the address; the plan comes from
  // the host page in a message. The message code is fetched only here.
  let embedWaiting = $state(false);
  function startEmbedded(): () => void {
    embedWaiting = true;
    let stop = () => {}, left = false;
    void Promise.all([import('$lib/embed/controller'), whenLocaleReady()]).then(([embed]) => {
      if (!left) stop = embed.startEmbedController(() => { ready = true; embedWaiting = false; embedRefused = null; }, (reason, language) => {
        // Nothing is on screen yet: the page says why in the host's language.
        if (language && isLocale(language)) void locale.set(language);
        embedRefused = reason;
      });
    }).catch(() => reportLoadingFailure());
    return () => { left = true; stop(); };
  }

  onMount(() => {
    // Look or Edit: the user's last choice, or Look on a phone or tablet (stores/viewOnly.ts).
    startEditorMode();
    const embedded = isEmbedded();
    const stopEmbedded = embedded ? startEmbedded() : (void initializeEditor(), () => {});
    // Local agent bridge (dev server only): agents read and edit this project; see docs/agent-bridge.md.
    const stopAgentBridge = startAgentBridge();
    // Imports can replace the active project from either sidebar or toolbar.
    // Keep reloads pointed at that project once initial route loading is complete.
    const stopSyncProjectUrl = currentProject.subscribe((project) => {
      if (!ready || !project || embedded) return;
      const url = new URL(window.location.href);
      if (url.searchParams.get('id') === project.id) return;
      url.searchParams.delete('import');
      url.searchParams.set('id', project.id);
      replaceState(url, page.state);
    });
    // A hint belongs to the view it opened in: changing between 2D and 3D, to another floor or project, or
    // into or out of an elevation takes it away. It is not counted as read, so it can return when it fits.
    let view = '';
    const closeHintOnViewChange = () => {
      const project = get(currentProject);
      const next = `${get(viewMode)}|${project?.id}|${project?.activeFloorId}|${get(elevationWallId) ?? ''}`;
      // A 2D or 3D hint left by switching views counts as read (#30); any other hint may come back.
      if (view && next !== view) { closeTipOutside(get(viewMode)); closeTip(); }
      view = next;
    };
    const stopHintWatch = [viewMode, currentProject, elevationWallId].map(store => store.subscribe(closeHintOnViewChange));
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (get(saveState) !== 'saved') {
        void autoSave();
        event.preventDefault();
        event.returnValue = '';
      }
    };
    const onVisibilityChange = () => {
      if (document.hidden && get(saveState) === 'unsaved') void autoSave();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      stopEmbedded();
      stopAgentBridge();
      stopSyncProjectUrl();
      stopHintWatch.forEach(stop => stop());
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  });
  function onEditorKeydown(e: KeyboardEvent) {
    if (embedView || hasOpenModal()) return;
    const target = e.target as HTMLElement | null;
    // A checkbox takes no text: L closes the Element List also right after one of its boxes was ticked.
    const typing = !!target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable) && (target as HTMLInputElement).type !== 'checkbox';
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'p' && mod) { e.preventDefault(); printOpen = true; }
    if ((e.key === 'k' && mod) || (e.key === '/' && !mod && !e.altKey && !typing)) {
      e.preventDefault(); commandPaletteOpen = !commandPaletteOpen;
    }
    if (e.key === '?' && !mod && !e.altKey && !typing) { $helpOpen = !$helpOpen; e.preventDefault(); }
    if (e.key === 'Escape' && $helpOpen) $helpOpen = false;
    if (e.key === 'l' && !mod && !e.altKey && !typing) elementsOpen.update(v => !v);
  }
</script>

<svelte:window on:keydown={onEditorKeydown} />

<LiveAnnouncer />
{#if ready && embedView}
  <!-- View mode: only the 3D view, with its own few controls. -->
  <main class="h-screen overflow-hidden" data-view-only>
    {#if ThreeViewer}
      <ThreeViewer />
    {:else}
      <div class="flex items-center justify-center h-full text-slate-400">{$t('shortcuts.loading3d')}</div>
    {/if}
  </main>
{:else if ready}
  <div class="h-screen flex flex-col overflow-hidden">
    <TopBar onToggleHistory={toggleHistory} historyOpen={showUndoHistory} />
    <!-- Keep canvas/viewer controls beneath toolbar menus and project dialogs. -->
    <div class="flex flex-1 overflow-hidden isolate">
      {#if mode === '2d' && !$viewOnly}
        <!-- Build panel: inline sidebar on md+, off-canvas drawer on phones. Look has nothing to build with. -->
        {#if buildPanelOpen}
          <div
            class="md:hidden fixed inset-x-0 top-12 bottom-0 bg-black/40 z-40"
            onclick={() => buildPanelOpen = false}
            aria-hidden="true"
          ></div>
        {/if}
        <div class="h-full max-md:fixed max-md:left-0 max-md:top-12 max-md:bottom-0 max-md:h-auto max-md:z-50 max-md:shadow-2xl max-md:transition-transform max-md:duration-200 {buildPanelOpen ? '' : 'max-md:-translate-x-full'}">
          <BuildPanel />
        </div>
      {/if}
      <div class="flex-1 min-w-0 relative">
        {#snippet planArea()}
          <FloorPlanCanvas />
          {#if !$viewOnly}<AlignmentToolbar />{/if}
          {#if $elevationWallId}
            <!-- Integrated elevation view replaces the plan canvas area (sidebars stay) -->
            <ElevationView />
          {/if}
        {/snippet}
        {#snippet viewerArea()}
          {#if ThreeViewer}
            <ThreeViewer />
            <!-- The top bar's Look / Edit belongs to the plan here; the 3D side has its own. -->
            {#if !embedded}<div class="absolute top-2 left-2 z-10"><LookEditSwitch tone="viewer" editing={$lookEditEditing} onchange={chooseEditing} /></div>{/if}
          {:else}
            <div class="flex items-center justify-center h-full text-slate-400">{$t('shortcuts.loading3d')}</div>
          {/if}
        {/snippet}
        {#if split}
          <SplitView left={planArea} right={viewerArea} />
        {:else if mode === '2d'}
          {@render planArea()}
        {:else}
          {#if ThreeViewer}
            <ThreeViewer />
          {:else}
            <div class="flex items-center justify-center h-full text-slate-400">{$t('shortcuts.loading3d')}</div>
          {/if}
          <!-- The same place as at the right end of the 2D status bar, so it does not move (#193). -->
          <div class="absolute bottom-2 right-2 z-10 bg-white/80 rounded px-2 py-1 text-xs flex items-center">
            <ElementsButton />
          </div>
        {/if}
        <PropertiesTab />
        <LookHint />
      </div>
      <!-- Elements, in 2D and 3D: what the plan holds and shows (#193). -->
      {#if $elementsOpen}
        <LayersPanel onclose={() => elementsOpen.set(false)} />
      {/if}
      <PropertiesPanel is3D={mode === '3d'} />
      <PropertiesEmpty is3D={mode === '3d'} />
    </div>
  </div>

  <!-- Tools drawer FAB (mobile only) -->
  {#if mode === '2d' && !$viewOnly}
    <button
      class="md:hidden fixed bottom-4 left-4 w-12 h-12 rounded-full bg-blue-600 text-white shadow-lg active:bg-blue-700 transition-colors z-40 flex items-center justify-center"
      onclick={() => buildPanelOpen = !buildPanelOpen}
      title={$t('buildTools.tools')}
      aria-label={$t('editorPanels.tools')}
      aria-expanded={buildPanelOpen}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>
    </button>
  {/if}

  <UndoHistoryPanel bind:visible={showUndoHistory} returnFocusTo={historyTrigger} />

  <!-- The host asked to start from a template (#213). -->
  {#if $embedTemplateOffer && !embedView}
    <EmbedTemplates />
  {/if}

  <!-- Help opens from the top bar beside Settings, or with ? (#196). -->
  <!-- Shortcuts overlay -->
  {#if $helpOpen}
    <dialog use:modalDialog class="modal-overlay fixed inset-0 bg-black/50 flex items-center justify-center z-50" onclick={(e) => { if (e.target === e.currentTarget) $helpOpen = false; }} oncancel={(e) => { e.preventDefault(); $helpOpen = false; }} onkeydown={(e) => { if (e.key === '?') { e.preventDefault(); $helpOpen = false; } }} aria-label={$t('help.title')}>
      <div class="bg-white rounded-2xl shadow-2xl max-w-2xl w-full min-w-0 mx-4 max-h-[85vh] flex flex-col">
        <!-- Header: on a phone the buttons move under a long title instead of pushing Close off the screen. -->
        <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-6 pt-5 pb-3 border-b border-gray-100">
          <div class="flex items-center gap-2 min-w-0">
            <svg class="w-5 h-5 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707"/></svg>
            <h2 class="text-lg font-bold text-slate-800">{$t('help.title')}</h2>
          </div>
          <div class="flex items-center gap-2 ml-auto">
            <a
              href={USER_GUIDE_URL} target="_blank" rel="noopener"
              class="text-xs px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-800 transition-colors"
            >{$t('help.userGuide')}</a>
            <button
              class="text-xs px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-800 transition-colors flex items-center gap-1.5"
              disabled={shortcutCopyState === 'copying'}
              onclick={async () => {
                const generation = ++shortcutCopyGeneration;
                shortcutCopyState = 'copying';
                const text = [
                  $t('shortcuts.title') + ' — OpenPlan3D',
                  '',
                  '── ' + $t('shortcuts.tools') + ' ──',
                  "V          " + $t('shortcuts.select'),
                  "W          " + $t('shortcuts.wall'),
                  "D          " + $t('shortcuts.door'),
                  "H          " + $t('shortcuts.pan'),
                  "M          " + $t('shortcuts.measure'),
                  "N          " + $t('shortcuts.annotate'),
                  "T          " + $t('shortcuts.text'),
                  "S          " + $t('shortcuts.snap'),
                  '',
                  '── ' + $t('shortcuts.edit') + ' ──',
                  "Ctrl+Z     " + $t('shortcuts.undo'),
                  "Ctrl+Y     " + $t('shortcuts.redo'),
                  "Ctrl+C     " + $t('shortcuts.copy'),
                  "Ctrl+V     " + $t('shortcuts.paste'),
                  "Ctrl+\u21e7+V   " + $t('shortcuts.pasteProperties'),
                  "Ctrl+A     " + $t('shortcuts.selectAll'),
                  "Ctrl+D     " + $t('shortcuts.deselectAll'),
                  "Ctrl+S     " + $t('shortcuts.save'),
                  "Esc        " + $t('shortcuts.cancel'),
                  '',
                  '── ' + $t('shortcuts.elements') + ' ──',
                  "R          " + $t('shortcuts.rotate'),
                  "↑↓←→      " + $t('shortcuts.nudge'),
                  "Del/Back   " + $t('shortcuts.delete'),
                  "Ctrl+L     " + $t('shortcuts.lock'),
                  "Ctrl+G     " + $t('shortcuts.group'),
                  "Ctrl+\u21e7+G   " + $t('shortcuts.ungroup'),
                  "\u2190\u2191\u2193\u2192       " + $t('shortcuts.nudge', { distance: nudgeStepLabel($projectSettings.units, false) }),
                  "\u21e7+\u2190\u2191\u2193\u2192     " + $t('shortcuts.nudge', { distance: nudgeStepLabel($projectSettings.units, true) }),
                  '',
                  '── ' + $t('shortcuts.view') + ' ──',
                  "Tab        " + $t('shortcuts.mode'),
                  "F          " + $t('shortcuts.fit'),
                  "G          " + $t('shortcuts.grid'),
                  "L          " + $t('shortcuts.layers'),
                  "?          " + $t('shortcuts.show'),
                  '',
                  '── ' + $t('shortcuts.canvas') + ' ──',
                  $t('shortcuts.scroll') + ' ' + $t('shortcuts.zoom'),
                  "+/-        " + $t('shortcuts.zoom'),
                  ...canvasMouse.map(([label, keys]) => keys + ' ' + label),
                  '',
                  '── ' + $t('shortcuts.walls') + ' ──',
                  $t('shortcuts.doubleClick') + ' ' + $t('shortcuts.finishWall'),
                  "C          " + $t('shortcuts.closeWall'),
                  "0-9 Enter  " + $t('shortcuts.typeLength'),
                  '',
                  '── ' + $t('shortcuts.keyboardDrawing') + ' ──',
                  "\u2190\u2191\u2193\u2192       " + $t('shortcuts.cursorMove'),
                  "\u21e7 / Alt +\u2190\u2191\u2193\u2192 " + $t('shortcuts.cursorSteps'),
                  "Enter      " + $t('shortcuts.cursorPlace'),
                  "Esc        " + $t('shortcuts.cursorStop'),
                  "F6         " + $t('shortcuts.focusPlan'),
                ].join('\n');
                try {
                  await navigator.clipboard.writeText(text);
                  if (generation === shortcutCopyGeneration) shortcutCopyState = 'copied';
                } catch {
                  if (generation === shortcutCopyGeneration) shortcutCopyState = 'failed';
                }
              }}
              aria-label={$t('shortcuts.copyLabel')}
            >
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/></svg>
              {$t('shortcuts.copyAll')}
            </button>
            <button class="text-gray-400 hover:text-gray-600 text-xl leading-none" onclick={() => $helpOpen = false} aria-label={$t('shortcuts.close')}>✕</button>
          </div>
        </div>

        <!-- Body -->
        <div class="overflow-y-auto px-6 py-4">
          <section aria-labelledby="help-how-to" class="mb-4 text-sm text-gray-700">
            <h3 id="help-how-to" class="mb-2 font-semibold text-slate-800">{$t('help.howToTitle')}</h3>
            <ol class="list-decimal space-y-1.5 pl-5">
              {#each (['help.howTo.walls', 'help.howTo.rooms', 'help.howTo.openings', 'help.howTo.furniture', 'help.howTo.view', 'help.howTo.saving'] as const) as step (step)}
                <li>{$t(step)}</li>
              {/each}
            </ol>
          </section>
          <!-- Open where there is a keyboard; on a touch screen it stays one line until asked for. -->
          <details open={!touchScreen} class="border-t border-gray-100 pt-3">
            <summary class="mb-3 cursor-pointer select-none text-sm font-semibold text-slate-800">{$t('shortcuts.title')}</summary>
          {#if $viewOnly}<p class="mb-3 rounded bg-gray-100 px-2 py-1 text-xs text-gray-600">{$t('lookEdit.shortcuts')}</p>{/if}
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5 sm:gap-y-0 text-sm [&_kbd]:shrink-0 [&_kbd]:self-start [&_kbd]:whitespace-nowrap [&_.justify-between]:gap-3">
            <!-- Left column -->
            <div>
              <!-- Tools -->
              <div class="flex items-center gap-2 mb-2">
                <span class="text-xs font-bold uppercase tracking-wider text-indigo-500">{$t('shortcuts.tools')}</span>
                <div class="flex-1 h-px bg-indigo-100"></div>
              </div>
              <div class="space-y-1.5 mb-5">
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.select')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">V</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.wall')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">W</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.door')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">D</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.pan')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">H</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.measure')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">M</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.annotate')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">N</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.text')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">T</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.snap')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">S</kbd></div>
              </div>

              <!-- Edit -->
              <div class="flex items-center gap-2 mb-2">
                <span class="text-xs font-bold uppercase tracking-wider text-amber-500">{$t('shortcuts.edit')}</span>
                <div class="flex-1 h-px bg-amber-100"></div>
              </div>
              <div class="space-y-1.5 mb-5">
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.undo')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">Ctrl+Z</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.redo')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">Ctrl+Y</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.copy')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">Ctrl+C</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.paste')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">Ctrl+V</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.pasteProperties')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">Ctrl+⇧+V</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.selectAll')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">Ctrl+A</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.deselectAll')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">Ctrl+D</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.save')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">Ctrl+S</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.cancel')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">Esc</kbd></div>
              </div>
            </div>

            <!-- Right column -->
            <div>
              <!-- Elements -->
              <div class="flex items-center gap-2 mb-2">
                <span class="text-xs font-bold uppercase tracking-wider text-emerald-500">{$t('shortcuts.elements')}</span>
                <div class="flex-1 h-px bg-emerald-100"></div>
              </div>
              <div class="space-y-1.5 mb-5">
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.rotate')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">R</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.nudge')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">↑↓←→ / ⇧+↑↓←→</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.delete')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">Del</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.lock')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">Ctrl+L</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.group')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">Ctrl+G</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.ungroup')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">Ctrl+⇧+G</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.nudge', { distance: nudgeStepLabel($projectSettings.units, false) })}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">←↑↓→</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.nudge', { distance: nudgeStepLabel($projectSettings.units, true) })}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">⇧+←↑↓→</kbd></div>
              </div>

              <!-- View -->
              <div class="flex items-center gap-2 mb-2">
                <span class="text-xs font-bold uppercase tracking-wider text-blue-500">{$t('shortcuts.view')}</span>
                <div class="flex-1 h-px bg-blue-100"></div>
              </div>
              <div class="space-y-1.5 mb-5">
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.mode')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">Tab</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.fit')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">F</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.grid')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">G</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.layers')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">L</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.show')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">?</kbd></div>
              </div>

              <!-- Canvas -->
              <div class="flex items-center gap-2 mb-2">
                <span class="text-xs font-bold uppercase tracking-wider text-purple-500">{$t('shortcuts.canvas')}</span>
                <div class="flex-1 h-px bg-purple-100"></div>
              </div>
              <div class="space-y-1.5 mb-5">
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.zoom')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">{$t('shortcuts.scroll')}</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.zoom')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">+ / −</kbd></div>
                {#each canvasMouse as [label, keys] (label + keys)}<div class="flex justify-between"><span class="text-gray-600">{label}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">{keys}</kbd></div>{/each}
              </div>

              <!-- Walls -->
              <div class="flex items-center gap-2 mb-2">
                <span class="text-xs font-bold uppercase tracking-wider text-rose-500">{$t('shortcuts.walls')}</span>
                <div class="flex-1 h-px bg-rose-100"></div>
              </div>
              <div class="space-y-1.5">
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.finishWall')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">{$t('shortcuts.doubleClick')}</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.closeWall')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">C</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.typeLength')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">0–9 ⏎</kbd></div>
              </div>

              <!-- Drawing by keyboard -->
              <div class="flex items-center gap-2 mb-2 mt-5">
                <span class="text-xs font-bold uppercase tracking-wider text-rose-500">{$t('shortcuts.keyboardDrawing')}</span>
                <div class="flex-1 h-px bg-rose-100"></div>
              </div>
              <div class="space-y-1.5">
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.cursorMove')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">←↑↓→</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.cursorSteps')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">⇧ / Alt +←↑↓→</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.cursorPlace')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">Enter</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.cursorStop')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">Esc</kbd></div>
                <div class="flex justify-between"><span class="text-gray-600">{$t('shortcuts.focusPlan')}</span><kbd class="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono text-slate-700 border border-gray-200">F6</kbd></div>
              </div>
            </div>
          </div>
          </details>
        </div>

        {#if shortcutCopyState !== 'idle'}
          <p role="status" class="px-6 py-2 text-xs text-slate-600">{$t(`shortcuts.${shortcutCopyState}`)}</p>
        {/if}

        <!-- Footer -->
        <div class="px-6 py-3 border-t border-gray-100 text-center">
          <p class="text-xs text-gray-400">{$t('shortcuts.footer')}</p>
        </div>
      </div>
    </dialog>
  {/if}

  <CommandPalette bind:open={commandPaletteOpen} />
  <PrintLayout bind:open={printOpen} />
  <OnboardingTooltip />
{:else}
  <div class="h-screen flex flex-col items-center justify-center gap-3">
    {#if loadError}
      <p role="alert" class="max-w-lg px-6 text-center text-red-700">{projectServiceMessage(loadError, $locale)}</p>
      <button class="text-blue-700 underline" onclick={initializeEditor}>{$t('library.retry')}</button>
      <button class="text-blue-700 underline" onclick={backupLibrary}>{$t('library.backup')}</button>
      <a class="text-blue-700 underline" href={resolve('/')}>{$t('editorRecovery.back')}</a>
    {:else if embedRefused}
      <div role="alert" class="max-w-lg px-6 text-center" data-embed-refused>
        <p class="font-medium text-gray-700 dark:text-gray-200">{$t('editorRecovery.hostRefused')}</p>
        <p class="mt-2 text-sm text-gray-500">{projectValidationMessage(embedRefused, $locale)}</p>
        <p class="mt-2 text-sm text-gray-500">{$t('editorRecovery.hostRefusedHint')}</p>
      </div>
    {:else if importingCapture}
      <div class="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" aria-hidden="true"></div>
      <p class="text-gray-400">{$t('editorRecovery.importing')}</p>
    {:else if embedWaiting}
      <p role="status" class="text-gray-400">{$t('embed.waiting')}</p>
    {:else}
      <p class="text-gray-400">{$t('editorRecovery.loading')}</p>
    {/if}
  </div>
{/if}

<!-- iOS capture import error toast -->
{#if importError}
  <div class="fixed top-16 left-1/2 -translate-x-1/2 z-[100] w-[calc(100vw-2rem)] max-w-md bg-red-50 border border-red-200 text-red-700 rounded-lg shadow-lg px-4 py-3 flex items-start gap-3" role="alert">
    <svg class="w-5 h-5 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
    <div class="flex-1 text-sm">
      <p class="font-semibold">{$t('editorRecovery.failed')}</p>
      <p>{importError instanceof CaptureImportError ? $t(importError.key, importError.variables) : projectServiceMessage(importError, $locale)}</p>
    </div>
    <button class="text-red-400 hover:text-red-600 text-lg leading-none" onclick={() => importError = null} aria-label={$t('editorRecovery.dismiss')}>✕</button>
  </div>
{/if}
