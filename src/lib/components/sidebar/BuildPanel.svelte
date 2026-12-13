<script lang="ts">
  import { t } from '$lib/i18n';
  import { modalDialog } from '$lib/utils/modalDialog';
  import { openProject } from '$lib/services/projectOpening'; import { isEmbedded } from '$lib/embed/session';
  import ImportError from '$lib/components/ImportError.svelte';
  import { onDestroy, tick } from 'svelte';
  import { derived, get } from 'svelte/store';
  import { activateMeasurementTool, chooseTool, selectedTool, placingFurnitureId, placingDoorType, placingWindowType, placingStair, placingColumn, placingColumnShape, setBackgroundImage } from '$lib/stores/project';
  import type { Tool } from '$lib/stores/project';
  import { toggleColumnPlacement, toggleStairPlacement } from '$lib/utils/placementArming';
  import type { Door, Window as Win } from '$lib/models/types';
  import ObjectsPanel from './objects/ObjectsPanel.svelte';
  import ToolButton from './build/ToolButton.svelte';
  import RoomTemplates from './build/RoomTemplates.svelte';
  import SiteTools from './build/SiteTools.svelte';
  import ServiceLineChoices from './build/ServiceLineChoices.svelte';
  import RainwaterTools from './build/RainwaterTools.svelte';
  import { outdoorDrawing } from '$lib/stores/outdoorAreas';
  import { activeFloor } from '$lib/stores/project';
  import { onSite } from '$lib/utils/buildings';
  import { createProjectFromRoomPlan, extractRoomJsonFromZip, importRoomPlanFloors, interchangeStateFromRoomPlan, roomPlanImportOptions, roomPlanStoryIndices, validateRoomPlan, ORTHO_VERSION } from '$lib/utils/roomplanImport';
  import { addRoomPlanFloorToFloor, addRoomPlanFloorsToProject, currentProject, selectImportedElements, keyboardPlacement } from '$lib/stores/project';
  import { orderedFloors } from '$lib/utils/floors';
  import { selectableContentIds, type AddedContent } from '$lib/utils/roomplanMerge';
  import { interchangeProjectName } from '$lib/utils/interchange';
  import { roomPlanImportName } from '$lib/utils/defaultNames';

  const openingLifetime = new AbortController();
  onDestroy(() => openingLifetime.abort());

  let importError = $state<string | null>(null);
  let largeImageWarning = $state(false);
  let unsupportedImage = $state(false);

  // AreaSummaryPanel moved to top bar dialog
  let activeTab = $state<'draw' | 'objects'>('draw');
  /** On the plot the draw tab offers plot tools instead of walls and openings (#336). */
  const siteEdited = derived(currentProject, onSite);
  let constructionOpen = $state(true);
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

  function setTool(tool: Tool) {
    if (tool === 'measure' || tool === 'annotate') activateMeasurementTool(tool);
    else chooseTool(tool);
    placingFurnitureId.set(null);
    outdoorDrawing.set(null);
  }
  // A balcony or terrace is dragged out like a room (#337): a terrace on the ground, a balcony above.
  function drawOutdoor() {
    setTool('room');
    outdoorDrawing.set(($activeFloor?.level ?? 0) <= 0 ? 'terrace' : 'balcony');
  }

  let currentTool = $state<Tool>('select');
  onDestroy(selectedTool.subscribe((t) => { currentTool = t; }));

  const doorCatalog: { type: Door['type']; name: string; desc: string; icon: string }[] = $derived([
    { type: 'single', name: $t('openingCatalog.single'), desc: $t('openingCatalog.singleDescription'), icon: 'M6 3h12v18H6z' },
    { type: 'double', name: $t('openingCatalog.double'), desc: $t('openingCatalog.doubleDescription'), icon: 'M3 3h8v18H3zM13 3h8v18h-8z' },
    { type: 'sliding', name: $t('openingCatalog.sliding'), desc: $t('openingCatalog.slidingDescription'), icon: 'M3 6h18v12H3z' },
    { type: 'french', name: $t('openingCatalog.french'), desc: $t('openingCatalog.frenchDescription'), icon: 'M3 3h8v18H3zM13 3h8v18h-8z' },
    { type: 'pocket', name: $t('openingCatalog.pocket'), desc: $t('openingCatalog.pocketDescription'), icon: 'M6 3h12v18H6z' },
    { type: 'bifold', name: $t('openingCatalog.bifold'), desc: $t('openingCatalog.bifoldDescription'), icon: 'M3 3h5v18H3zM9 3h6v18H9zM16 3h5v18h-5z' },
    { type: 'opening', name: $t('openingCatalog.doorway'), desc: $t('openingCatalog.doorwayDescription'), icon: 'M6 3h2v18H6zM16 3h2v18h-2z' },
    { type: 'garage', name: $t('openingCatalog.garage'), desc: $t('openingCatalog.garageDescription'), icon: 'M3 5h18v14H3zM5 9h14M5 13h14M5 17h14' },
  ]);

  const windowCatalog: { type: Win['type']; name: string; desc: string }[] = $derived([
    { type: 'standard', name: $t('openingCatalog.standard'), desc: '120×120cm' },
    { type: 'fixed', name: $t('openingCatalog.fixed'), desc: '100×100cm' },
    { type: 'casement', name: $t('openingCatalog.casement'), desc: '80×130cm' },
    { type: 'sliding', name: $t('openingCatalog.sliding'), desc: '180×120cm' },
    { type: 'bay', name: $t('openingCatalog.bay'), desc: '200×150cm' },
  ]);

  let selectedDoorType = $state<Door['type']>('single');
  let selectedWindowType = $state<Win['type']>('standard');

  function setDoorType(type: Door['type']) {
    selectedDoorType = type;
    placingDoorType.set(type);
    setTool('door');
  }

  function setWindowType(type: Win['type']) {
    selectedWindowType = type;
    placingWindowType.set(type);
    setTool('window');
  }

  let isPlacingStair = $state(false);
  onDestroy(placingStair.subscribe(v => { isPlacingStair = v; }));

  let isPlacingColumn = $state(false);
  onDestroy(placingColumn.subscribe(v => { isPlacingColumn = v; }));

  /** PNG, JPEG and GIF reach the iPhone package unchanged; any other decodable pick (WebP, BMP, …) is re-encoded as PNG so the package never drops it. */
  async function tracingImageDataUrl(file: File): Promise<string | undefined> {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    if (/^data:image\/(?:png|jpeg|gif);base64,/.test(dataUrl)) return dataUrl;
    const image = new Image();
    image.src = dataUrl;
    await image.decode();
    // Bound the canvas so a huge WebP or BMP cannot exhaust memory.
    const scale = Math.min(1, Math.sqrt(24_000_000 / (image.naturalWidth * image.naturalHeight)));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * scale); canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext('2d');
    if (!context) return undefined;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const png = canvas.toDataURL('image/png');
    return png.startsWith('data:image/png;base64,') ? png : undefined;
  }

  function onImportImage() {
    const input = document.createElement('input');
    input.type = 'file';
    // The formats a project package shares with iPhone, plus WebP, which is re-encoded as PNG.
    input.accept = 'image/png,image/jpeg,image/gif,image/webp';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      unsupportedImage = false;
      const dataUrl = await tracingImageDataUrl(file).catch(() => undefined);
      if (!dataUrl) { unsupportedImage = true; return; }
      // A large image still imports; the note under the button replaces the old blocking alert.
      largeImageWarning = dataUrl.length * 3 / 4 > 5 * 1024 * 1024;
      setBackgroundImage({ dataUrl, position: { x: 0, y: 0 }, scale: 1, opacity: 0.4, rotation: 0, locked: false });
    };
    input.click();
  }

  async function onImportRoomPlan() {
    importError = null;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,.zip';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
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
    };
    input.click();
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

<div class="w-64 bg-white border-r border-gray-200 flex flex-col h-full overflow-hidden">
  <!-- Two tabs, one place per tool (#339): building on the left, furnishing on the right. -->
  <div class="flex border-b border-gray-200">
    <button
      title={$t('buildTools.build')}
      class="flex-auto min-w-0 truncate px-1 py-2.5 text-xs font-semibold uppercase tracking-wide {activeTab === 'draw' ? 'text-slate-800 border-b-2 border-blue-500 bg-blue-50' : 'text-gray-500 hover:text-gray-700'}"
      onclick={() => activeTab = 'draw'}
    >{$t('buildTools.build')}</button>
    <button
      title={$t('buildTools.objects')}
      class="flex-auto min-w-0 truncate px-1 py-2.5 text-xs font-semibold uppercase tracking-wide {activeTab === 'objects' ? 'text-slate-800 border-b-2 border-blue-500 bg-blue-50' : 'text-gray-500 hover:text-gray-700'}"
      onclick={() => activeTab = 'objects'}
    >{$t('buildTools.objects')}</button>
  </div>

  <div class="flex-1 overflow-y-auto p-3">
    {#if activeTab === 'draw' && $siteEdited}
      <SiteTools />
    {:else if activeTab === 'draw'}
      <div class="space-y-1">
        <h3 class="text-xs font-semibold text-gray-400 uppercase mb-2">{$t('buildTools.select')}</h3>
        <ToolButton label={$t('buildTools.select')} help={$t('buildTools.selectHelp')} keyHint="V" active={currentTool === 'select'} onclick={() => setTool('select')}>
          {#snippet icon()}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l7.07 16.97 2.51-7.39 7.39-2.51L3 3z"/><path d="M13 13l6 6"/></svg>{/snippet}
        </ToolButton>
        <h3 class="text-xs font-semibold text-gray-400 uppercase mb-2 mt-3">{$t('buildTools.structure')}</h3>
        <ToolButton label={$t('buildTools.wall')} help={$t('buildTools.wallHelp')} keyHint="W" active={currentTool === 'wall'} onclick={() => setTool('wall')}>
          {#snippet icon()}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="8" rx="1"/><line x1="7" y1="8" x2="7" y2="16"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="17" y1="8" x2="17" y2="16"/></svg>{/snippet}
        </ToolButton>
        <!-- A room in one go: drag from corner to corner, or tap for a usual room (#215). -->
        <ToolButton label={$t('buildTools.room')} help={$t('buildTools.roomHelp')} active={currentTool === 'room' && !$outdoorDrawing} pressed={currentTool === 'room' && !$outdoorDrawing} onclick={() => setTool('room')}>
          {#snippet icon()}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="14" rx="1"/><path d="M4 5l4 4M20 19l-4-4"/></svg>{/snippet}
        </ToolButton>
        <ToolButton label={$t('buildTools.outdoor')} help={$t('buildTools.outdoorHelp')} active={currentTool === 'room' && !!$outdoorDrawing} pressed={currentTool === 'room' && !!$outdoorDrawing} onclick={drawOutdoor} data={{ 'data-outdoor-tool': '' }}>
          {#snippet icon()}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h18"/><path d="M5 12v7M9 12v7M13 12v7M17 12v7M21 12v7"/><path d="M3 19h18"/></svg>{/snippet}
        </ToolButton>
        <ToolButton label={$t('buildTools.stairs')} help={$t('buildTools.stairsHelp')} active={isPlacingStair} pressed={isPlacingStair} onclick={toggleStairPlacement}>
          {#snippet icon()}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 5h-5V2h-3v6h-4V5H7v6H2v3h5v3h3v-3h4v3h3v-6h5z"/></svg>{/snippet}
        </ToolButton>
        <!-- One column; round or square is chosen in its properties, the last one used comes next (#339). -->
        <ToolButton label={$t('buildTools.column')} help={$t('buildTools.columnHelp')} active={isPlacingColumn} pressed={isPlacingColumn} onclick={() => toggleColumnPlacement(get(placingColumnShape))} data={{ 'data-column-tool': '' }}>
          {#snippet icon()}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">{#if $placingColumnShape === 'square'}<rect x="6" y="6" width="12" height="12"/>{:else}<circle cx="12" cy="12" r="6"/>{/if}<line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>{/snippet}
        </ToolButton>
        <button
          class="w-full flex items-center justify-between px-1 py-2 mt-3"
          onclick={() => constructionOpen = !constructionOpen}
        >
          <h3 class="text-xs font-semibold text-gray-400 uppercase">{$t('layers.doors')}</h3>
          <span class="text-gray-400 text-xs">{constructionOpen ? '▼' : '▶'}</span>
        </button>

        {#if constructionOpen}
          <div class="grid grid-cols-2 gap-2 mb-3">
            {#each doorCatalog as dc}
              <button
                class="flex flex-col items-center gap-1 p-2.5 rounded-lg border-2 transition-colors cursor-grab active:cursor-grabbing {currentTool === 'door' && selectedDoorType === dc.type ? 'border-blue-400 bg-blue-50' : 'border-gray-100 hover:border-gray-200'}"
                onclick={(e) => { if (e.detail === 0 && currentTool === 'door' && selectedDoorType === dc.type) keyboardPlacement.update(n => n + 1); else setDoorType(dc.type); }}
                draggable="true"
                ondragstart={(e) => { e.dataTransfer?.setData('application/o3d-type', 'door'); e.dataTransfer?.setData('application/o3d-id', dc.type); }}
              >
                <div class="w-9 h-9 rounded-lg bg-amber-50 flex items-center justify-center">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#92400e" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="{dc.icon}"/></svg>
                </div>
                <span class="text-xs font-medium text-gray-600">{dc.name}</span>
                <span class="text-[10px] text-gray-400">{dc.desc}</span>
              </button>
            {/each}
          </div>

          <h3 class="text-xs font-semibold text-gray-400 uppercase mb-2">{$t('layers.windows')}</h3>
          <div class="grid grid-cols-2 gap-2">
            {#each windowCatalog as wc}
              <button
                class="flex flex-col items-center gap-1 p-2.5 rounded-lg border-2 transition-colors cursor-grab active:cursor-grabbing {currentTool === 'window' && selectedWindowType === wc.type ? 'border-blue-400 bg-blue-50' : 'border-gray-100 hover:border-gray-200'}"
                onclick={(e) => { if (e.detail === 0 && currentTool === 'window' && selectedWindowType === wc.type) keyboardPlacement.update(n => n + 1); else setWindowType(wc.type); }}
                draggable="true"
                ondragstart={(e) => { e.dataTransfer?.setData('application/o3d-type', 'window'); e.dataTransfer?.setData('application/o3d-id', wc.type); }}
              >
                <div class="w-9 h-9 rounded-lg bg-cyan-50 flex items-center justify-center">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0e7490" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="1"/><line x1="12" y1="4" x2="12" y2="20"/><line x1="3" y1="12" x2="21" y2="12"/></svg>
                </div>
                <span class="text-xs font-medium text-gray-600">{wc.name}</span>
                <span class="text-[10px] text-gray-400">{wc.desc}</span>
              </button>
            {/each}
          </div>
        {/if}
        <RoomTemplates />

        <h3 class="text-xs font-semibold text-gray-400 uppercase mb-2 mt-3">{$t('buildTools.annotateMeasure')}</h3>
        <ToolButton label={$t('buildTools.text')} help={$t('buildTools.textHelp')} active={currentTool === 'text'} onclick={() => setTool('text')}>
          {#snippet icon()}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7V4h16v3"/><line x1="12" y1="4" x2="12" y2="20"/><line x1="8" y1="20" x2="16" y2="20"/></svg>{/snippet}
        </ToolButton>
        <ToolButton label={$t('buildTools.dimension')} help={$t('buildTools.dimensionHelp')} active={currentTool === 'annotate'} onclick={() => setTool('annotate')}>
          {#snippet icon()}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><line x1="16" y1="5" x2="22" y2="5"/><line x1="19" y1="2" x2="19" y2="8"/><line x1="3" y1="12" x2="12" y2="12"/></svg>{/snippet}
        </ToolButton>
        <ToolButton label={$t('buildTools.line')} help={$t('buildTools.lineHelp')} active={currentTool === 'line'} onclick={() => setTool('line')}>
          {#snippet icon()}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18h6V8h8v10h4"/><rect x="7" y="6" width="4" height="4"/></svg>{/snippet}
        </ToolButton>
        {#if currentTool === 'line'}<ServiceLineChoices />{/if}
        <ToolButton label={$t('buildTools.measure')} help={$t('buildTools.measureHelp')} active={currentTool === 'measure'} onclick={() => setTool('measure')}>
          {#snippet icon()}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h5l2-7 4 14 2-7h7"/></svg>{/snippet}
        </ToolButton>
        <RainwaterTools onchoose={() => outdoorDrawing.set(null)} />
        <h3 class="text-xs font-semibold text-gray-400 uppercase mb-2 mt-3">{$t('buildTools.import')}</h3>
        <ToolButton label={$t('buildTools.image')} help={$t('buildTools.imageHelp')} onclick={onImportImage}>
          {#snippet icon()}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>{/snippet}
        </ToolButton>
        {#if largeImageWarning}
          <div role="status" class="mb-1 flex items-start justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <p><span class="font-semibold">{$t('buildTools.largeImageTitle')}</span> {$t('buildTools.largeImage')}</p>
            <button aria-label={$t('buildTools.largeImageDismiss')} class="rounded px-1 hover:bg-amber-100" onclick={() => largeImageWarning = false}>✕</button>
          </div>
        {/if}
        {#if unsupportedImage}
          <div role="alert" class="mb-1 flex items-start justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <p>{$t('buildTools.imageUnsupported')}</p>
            <button aria-label={$t('buildTools.largeImageDismiss')} class="rounded px-1 hover:bg-amber-100" onclick={() => unsupportedImage = false}>✕</button>
          </div>
        {/if}
        <ToolButton label={$t('buildTools.roomplan')} help={$t('buildTools.roomplanHelp')} onclick={onImportRoomPlan}>
          {#snippet icon()}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>{/snippet}
        </ToolButton>
      </div>

    {:else if activeTab === 'objects'}
      <ObjectsPanel />
    {/if}
  </div>
</div>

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
