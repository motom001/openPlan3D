<script lang="ts">
  import { t } from '$lib/i18n';
  import { onDestroy } from 'svelte';
  import { derived, get } from 'svelte/store';
  import { activateMeasurementTool, chooseTool, selectedTool, placingFurnitureId, placingDoorType, placingWindowType, placingStair, placingColumn, placingColumnShape, setBackgroundImage } from '$lib/stores/project';
  import type { Tool } from '$lib/stores/project';
  import { toggleColumnPlacement, toggleStairPlacement } from '$lib/utils/placementArming';
  import type { Door, Window as Win } from '$lib/models/types';
  import ObjectsPanel from './objects/ObjectsPanel.svelte';
  import ToolButton from './build/ToolButton.svelte';
  import SiteTools from './build/SiteTools.svelte';
  import ServiceLineChoices from './build/ServiceLineChoices.svelte';
  import RainwaterTools from './build/RainwaterTools.svelte';
  import { outdoorDrawing } from '$lib/stores/outdoorAreas';
  import { activeFloor } from '$lib/stores/project';
  import { onSite } from '$lib/utils/buildings';
  import { currentProject, keyboardPlacement } from '$lib/stores/project';


  let largeImageWarning = $state(false);
  let unsupportedImage = $state(false);

  // AreaSummaryPanel moved to top bar dialog
  let activeTab = $state<'draw' | 'objects'>('draw');
  /** On the plot the draw tab offers plot tools instead of walls and openings (#336). */
  const siteEdited = derived(currentProject, onSite);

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
        <!-- One door and one window (a slimmer Build tab); the kind is chosen in their properties afterwards. -->
        <ToolButton label={$t('buildTools.door')} help={$t('buildTools.doorHelp')} active={currentTool === 'door'} pressed={currentTool === 'door'} data={{ 'data-door-tool': '' }} drag={['door', selectedDoorType]}
          onclick={(e) => { if (e.detail === 0 && currentTool === 'door') keyboardPlacement.update(n => n + 1); else setDoorType(selectedDoorType); }}>
          {#snippet icon()}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17"/><line x1="3" y1="21" x2="21" y2="21"/><circle cx="14.5" cy="12" r="0.8"/></svg>{/snippet}
        </ToolButton>
        <ToolButton label={$t('buildTools.window')} help={$t('buildTools.windowHelp')} active={currentTool === 'window'} pressed={currentTool === 'window'} data={{ 'data-window-tool': '' }} drag={['window', selectedWindowType]}
          onclick={(e) => { if (e.detail === 0 && currentTool === 'window') keyboardPlacement.update(n => n + 1); else setWindowType(selectedWindowType); }}>
          {#snippet icon()}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="1"/><line x1="12" y1="4" x2="12" y2="20"/><line x1="4" y1="12" x2="20" y2="12"/></svg>{/snippet}
        </ToolButton>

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
      </div>

    {:else if activeTab === 'objects'}
      <ObjectsPanel />
    {/if}
  </div>
</div>
