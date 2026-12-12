<script lang="ts">
  import DimensionField from './DimensionField.svelte';
  // Properties of a wall. Moved out of PropertiesPanel.svelte; behaviour unchanged.
  import type { Floor, Wall } from '$lib/models/types';
  import { getWallStartHeight, getWallEndHeight } from '$lib/models/types';
  import { t, locale } from '$lib/i18n';
  import { wallMaterialLabels } from '$lib/i18n/wallMaterialLabels';
  import { wallEditingMessage } from '$lib/i18n/wallEditingMessages';
  import { activeFloor, updateWall, resizeWallLength, reverseWall, elevationWallId, setWallsLocked, setOuterWallsLocked } from '$lib/stores/project';
  import { outerWallLock } from '$lib/utils/wallLock';
  import { parseLengthInput } from '$lib/stores/settings';
  import { MIN_WALL_LENGTH, type WallEndpoint } from '$lib/utils/wallEditing';
  import { measuresClearSpan, planStatedWallResize, wallStatedLength } from '$lib/utils/wallClearSpan';
  import { openingOnWall } from '$lib/utils/wallProfiles';
  import { roomOutlines, wallSideRooms } from '$lib/utils/wallSides';
  import { wallColors } from '$lib/utils/materials';
  import { catalogAssetUrl } from '$lib/utils/catalogAssetUrl';
  import WallMaterialField from '../WallMaterialField.svelte';
  import WallEdgeField from './WallEdgeField.svelte';
  import WallHeightFollow from '../WallHeightFollow.svelte';
  import { projectSettings } from '$lib/stores/settings';
  import { displayLength, lengthUnit, dimensionInput as typedLength, scalarInput } from './lengthInput';
  let settings = $derived($projectSettings);
  const displayValue = (cm: number) => displayLength(cm, settings.units);
  const unitLabel = () => lengthUnit(settings.units);
  const dimensionInput = (e: Event, current: number, save: (cm: number) => void, zeroAllowed = false, max = Infinity) =>
    typedLength(e, current, save, settings.units, zeroAllowed, max);
  // The side tab lives in the panel, so it stays put while other elements are selected in between.
  let { selectedWall, floor, wallSideTab = $bindable() }: { selectedWall: Wall; floor: Floor; wallSideTab: 'interior' | 'exterior' } = $props();
  let outerWallsLocked = $derived(outerWallLock(floor.walls).allLocked);
  /** The rooms each side of the selected wall faces, to name the sides and inherit their wall colour (#26). */
  const selectedWallSides = $derived.by(() => {
    const floor = $activeFloor;
    return floor ? wallSideRooms(selectedWall, roomOutlines(floor)) : {};
  });
  function sideLabel(side: 'interior' | 'exterior'): string {
    const room = selectedWallSides[side];
    if (room?.name) return $t('wallProperties.sideOf', { name: room.name });
    // With a room on the other side only, this side faces outside.
    const other = selectedWallSides[side === 'interior' ? 'exterior' : 'interior'];
    return side === 'exterior' || other ? $t('wallProperties.outside') : $t('wallProperties.interior');
  }
  // The Length field states what the wall's dimension line states: the clear span in Edge to edge mode (#121).
  const statedWallLength = (wall: Wall) => wallStatedLength(wall, floor.walls, settings.wallMeasureMode);
  let wallLength = $derived(Math.round(statedWallLength(selectedWall) * 1000) / 1000);
  let wallLengthIsClearSpan = $derived(measuresClearSpan(selectedWall, settings.wallMeasureMode));
  let fixedEndpoint = $state<WallEndpoint>('start');
  let wallLengthError = $state<string | null>(null);
  let invalidWallLength = $state(false);
  // Reset when another wall is selected, not when this one changes.
  const selectedId = $derived(selectedWall.id);
  $effect(() => { void selectedId; fixedEndpoint = 'start'; wallLengthError = null; invalidWallLength = false; });
  function onWallLength(e: Event) {
    const input = e.target as HTMLInputElement;
    const current = statedWallLength(selectedWall);
    const parsed = parseLengthInput(input.value, settings.units);
    invalidWallLength = parsed === null || parsed < MIN_WALL_LENGTH;
    if (parsed === null || parsed < MIN_WALL_LENGTH) {
      wallLengthError = null;
    } else if (input.value.trim() !== String(displayValue(current))) {
      wallLengthError = resizeWallLength(selectedWall.id, parsed, fixedEndpoint,
        (walls, id, length, fixed) => planStatedWallResize(walls, id, length, fixed, settings.wallMeasureMode));
    } else { wallLengthError = null; }
    input.value = String(displayValue(statedWallLength(selectedWall)));
  }
  const onWallThickness = (e: Event) => dimensionInput(e, selectedWall.thickness, value => updateWall(selectedWall.id, { thickness: value }));
  const onWallStartHeight = (e: Event) => dimensionInput(e, getWallStartHeight(selectedWall), value => updateWall(selectedWall.id, { startHeight: value }), true);
  const onWallEndHeight = (e: Event) => dimensionInput(e, getWallEndHeight(selectedWall), value => updateWall(selectedWall.id, { endHeight: value }), true);
  let clippedOpenings = $derived.by(() => {
    const wall = selectedWall;
    const length = Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
    return [...floor.doors.filter(d => d.wallId === wall.id).map(d => ({ ...d, bottom: 0 })),
      ...floor.windows.filter(w => w.wallId === wall.id).map(w => ({ ...w, bottom: w.sillHeight ?? 90 }))].some(item => {
      const rect = openingOnWall(length, getWallStartHeight(wall), getWallEndHeight(wall), item.position, item.width, item.bottom, item.height);
      return !rect || rect.right - rect.left < item.width - 0.01 || rect.top - rect.bottom < item.height - 0.01;
    });
  });
  function equalizeWallHeights() {
    const startH = getWallStartHeight(selectedWall);
    updateWall(selectedWall.id, { startHeight: startH, endHeight: startH, height: startH });
  }
  const wallTexPaths: Record<string, string> = {
    'red-brick': catalogAssetUrl(`/textures/brick.webp`), 'exposed-brick': catalogAssetUrl(`/textures/exposed-brick.webp`),
    'stone': catalogAssetUrl(`/textures/stone.webp`), 'wood-panel': catalogAssetUrl(`/textures/wood-panel.webp`),
    'concrete-block': catalogAssetUrl(`/textures/concrete.webp`), 'subway-tile': catalogAssetUrl(`/textures/subway-tile.webp`),
  };
</script>

<h3 class="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
  <span class="w-6 h-6 bg-gray-200 rounded flex items-center justify-center text-xs">▭</span>
  {$t('wallProperties.heading')}
  <button
    onclick={() => { if (selectedWall) setWallsLocked(new Set([selectedWall.id]), !selectedWall.locked); }}
    aria-pressed={!!selectedWall.locked} data-wall-lock
    class="ml-auto px-1.5 py-0.5 rounded text-xs border transition-colors {selectedWall.locked ? 'bg-amber-100 border-amber-400 text-amber-700' : 'border-gray-200 hover:bg-gray-50 text-gray-500'}"
    title={selectedWall.locked ? $t('wallLock.unlockHint') : $t('wallLock.lockHint')}
    aria-label={selectedWall.locked ? $t('wallLock.unlockHint') : $t('wallLock.lockHint')}
  >{selectedWall.locked ? `🔒 ${$t('furnitureProperties.locked')}` : '🔓'}</button>
</h3>
{#if selectedWall.locked}<p class="mb-3 text-xs text-gray-500">{$t('wallProperties.lockedNote')}</p>{/if}
<div class="space-y-3">
  {#if selectedWall.locked}<p role="status" class="text-xs text-amber-800 bg-amber-50 rounded p-2">{$t('wallLock.lockedHelp')}</p>{/if}
  <button data-outer-wall-lock class="w-full text-left text-xs text-blue-600 hover:text-blue-800 underline" onclick={() => setOuterWallsLocked(!outerWallsLocked)}>{$t(outerWallsLocked ? 'wallLock.unlockOuter' : 'wallLock.lockOuter')}</button>
  <label class="block">
    <span class="text-xs text-gray-500" title={$t(wallLengthIsClearSpan ? 'wallProperties.lengthEdgeHelp' : 'wallProperties.lengthCenterlineHelp')}>{$t(wallLengthIsClearSpan ? 'wallProperties.lengthEdge' : 'wallProperties.length')} ({unitLabel()})</span>
    <input type="text" value={displayValue(wallLength)} disabled={!!selectedWall.locked} onblur={onWallLength} onkeydown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} class="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
  </label>
  {#if wallLengthIsClearSpan}<p class="text-xs text-gray-500">{$t('wallProperties.lengthEdgeHelp')}</p>{/if}
  <p class="text-xs text-gray-500">{$t('wallProperties.entryHelp', { unit: unitLabel() })}</p>
  <label class="block">
    <span class="text-xs text-gray-500">{$t('wallProperties.fixed')}</span>
    <select bind:value={fixedEndpoint} disabled={!!selectedWall.locked} class="w-full px-2 py-1 border border-gray-200 rounded text-sm">
      <option value="start">{$t('wallProperties.start')}</option>
      <option value="end">{$t('wallProperties.end')}</option>
    </select>
  </label>
  <p class="text-xs text-gray-500">{$t('wallProperties.joinedHelp')}</p>
  {#if invalidWallLength || wallLengthError}<p role="alert" class="text-xs text-red-700">{invalidWallLength ? $t('wallProperties.minimum') : wallEditingMessage(wallLengthError ?? '', $locale)}</p>{/if}
  <DimensionField label={$t('wallProperties.thickness')} value={selectedWall.thickness} onedit={onWallThickness} disabled={!!selectedWall.locked} />
  <WallMaterialField wall={selectedWall} /><WallEdgeField wall={selectedWall} />
  <div class="grid grid-cols-2 gap-2">
    <DimensionField label={$t('wallProperties.startHeight')} value={getWallStartHeight(selectedWall)} onedit={onWallStartHeight} min="0" />
    <DimensionField label={$t('wallProperties.endHeight')} value={getWallEndHeight(selectedWall)} onedit={onWallEndHeight} min="0" />
  </div><WallHeightFollow wall={selectedWall} />
  {#if clippedOpenings}
    <p role="status" class="text-xs text-amber-800 bg-amber-50 rounded p-2">{$t('wallProperties.clipped')}</p>
  {/if}
  <div class="flex items-center gap-2">
    {#if getWallStartHeight(selectedWall) !== getWallEndHeight(selectedWall)}
      <button
        onclick={equalizeWallHeights}
        class="text-xs text-blue-600 hover:text-blue-800 underline flex items-center gap-1"
      >
        ↔️ {$t('wallProperties.equalize', { height: displayValue(getWallStartHeight(selectedWall)), unit: unitLabel() })}
      </button>
    {/if}
    <button
      onclick={() => { if (selectedWall) reverseWall(selectedWall.id); }}
      class="text-xs text-gray-600 hover:text-gray-900 border border-gray-200 px-2 py-0.5 rounded flex items-center gap-1 ml-auto"
      title={$t('wallProperties.reverseHint')}
    >
      🔄 {$t('wallProperties.reverse')}
    </button>
  </div>
  <button
    class="w-full py-1.5 text-sm rounded-md bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition-colors flex items-center justify-center gap-1.5"
    onclick={() => { if (selectedWall) elevationWallId.set(selectedWall.id); }}
    title={$t('wallProperties.elevationHint')}
  >
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="14" rx="1"/><line x1="3" y1="18" x2="21" y2="18"/><rect x="7" y="9" width="4" height="4"/><rect x="14" y="10" width="3" height="8"/></svg>
    {$t('toolbarView.elevation')}
  </button>
  <div class="flex items-center gap-2">
    <span class="text-xs text-gray-500">{$t('wallProperties.curved')}</span>
    <button
      aria-label={$t('wallProperties.curveToggle')} aria-pressed={!!selectedWall.curvePoint} disabled={!!selectedWall.locked}
      class="px-2 py-0.5 text-xs rounded {selectedWall.curvePoint ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-gray-100 text-gray-500 border border-gray-200'}"
      onclick={() => {
        if (selectedWall) {
          if (selectedWall.curvePoint) {
            updateWall(selectedWall.id, { curvePoint: undefined });
          } else {
            // Set curve point to offset midpoint
            const mx = (selectedWall.start.x + selectedWall.end.x) / 2;
            const my = (selectedWall.start.y + selectedWall.end.y) / 2;
            const dx = selectedWall.end.x - selectedWall.start.x;
            const dy = selectedWall.end.y - selectedWall.start.y;
            const len = Math.hypot(dx, dy) || 1;
            updateWall(selectedWall.id, { curvePoint: { x: mx + (-dy / len) * 60, y: my + (dx / len) * 60 } });
          }
        }
      }}
    >
      {selectedWall.curvePoint ? $t('wallProperties.curveOn') : $t('wallProperties.curveOff')}
    </button>
  </div>
  <!-- Wall Material Tabs: Interior / Exterior -->
  <div>
    <div class="flex border-b border-gray-200 mb-3">
      <button
        class="flex-1 py-1.5 text-xs font-medium border-b-2 transition-colors {wallSideTab === 'interior' ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-400 hover:text-gray-600'}"
        onclick={() => wallSideTab = 'interior'}
      >{sideLabel('interior')}</button>
      <button
        class="flex-1 py-1.5 text-xs font-medium border-b-2 transition-colors {wallSideTab === 'exterior' ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-400 hover:text-gray-600'}"
        onclick={() => wallSideTab = 'exterior'}
      >{sideLabel('exterior')}</button>
    </div>
    {#if wallSideTab === 'interior'}
      {@const roomColor = selectedWallSides.interior?.wallColor}
      {@const sideColor = selectedWall.interiorColor || roomColor || selectedWall.color}
      {@const sideTex = selectedWall.interiorTexture === 'none' ? undefined : (selectedWall.interiorTexture || selectedWall.texture)}
      <div class="space-y-2">
        <span class="text-xs text-gray-500">{$t('furnitureProperties.color')}</span>
        <div class="grid grid-cols-6 gap-1.5">
          {#each wallColors as wc}
            <button
              class="w-7 h-7 rounded-md border-2 hover:border-gray-300 transition-colors {sideColor === wc.color ? 'border-blue-500 ring-1 ring-blue-200' : 'border-gray-200'}"
              style="background-color: {wc.color}"
              title={$t(wallMaterialLabels[wc.id])}
              onclick={() => { if (selectedWall) updateWall(selectedWall.id, { interiorColor: wc.color }); }}
            ></button>
          {/each}
        </div>
        {#if roomColor}
          <p class="flex items-center justify-between gap-2 text-xs text-gray-500">
            {selectedWall.interiorColor ? $t('wallProperties.ownColor') : $t('wallProperties.roomColor', { name: selectedWallSides.interior?.name ?? '' })}
            {#if selectedWall.interiorColor}
              <button class="underline hover:text-gray-700" onclick={() => { if (selectedWall) updateWall(selectedWall.id, { interiorColor: undefined }); }}>{$t('wallProperties.likeRoom')}</button>
            {/if}
          </p>
        {/if}
        <label class="flex items-center gap-2">
          <span class="text-xs text-gray-500">{$t('furnitureProperties.custom')}</span>
          <input type="color" value={sideColor} oninput={(e) => { if (selectedWall) updateWall(selectedWall.id, { interiorColor: (e.target as HTMLInputElement).value }); }} class="w-8 h-6 rounded border border-gray-200 cursor-pointer" />
        </label>
        <span class="text-xs text-gray-500">{$t('wallProperties.texture')}</span>
        <div class="grid grid-cols-3 gap-1.5">
          <button
            class="p-1.5 rounded-md border-2 text-[10px] text-center h-14 {!sideTex ? 'border-blue-500 ring-1 ring-blue-200' : 'border-gray-200 hover:border-gray-300'}"
            onclick={() => { if (selectedWall) updateWall(selectedWall.id, { interiorTexture: 'none' }); }}
          >{$t('wallProperties.none')}</button>
          {#each wallColors.filter(wc => wc.texture) as wc}
            {@const texPath = wallTexPaths[wc.id] ?? ''}
            <button
              class="rounded-md border-2 text-[10px] text-center h-14 flex flex-col items-center justify-end overflow-hidden relative {sideTex === wc.id ? 'border-blue-500 ring-1 ring-blue-200' : 'border-gray-200 hover:border-gray-300'}"
              style={texPath ? `background-image: url(${texPath}); background-size: cover; background-position: center;` : `background-color: ${wc.color}20`}
              onclick={() => { if (selectedWall) updateWall(selectedWall.id, { interiorTexture: wc.id, interiorColor: wc.color }); }}
            ><span class="bg-white/80 backdrop-blur-sm rounded px-1 py-0.5 mb-0.5 text-gray-700 max-w-full break-words hyphens-auto leading-tight">{$t(wallMaterialLabels[wc.id])}</span></button>
          {/each}
        </div>
      </div>
    {:else}
      {@const roomColor = selectedWallSides.exterior?.wallColor}
      {@const sideColor = selectedWall.exteriorColor || roomColor || selectedWall.color}
      {@const sideTex = selectedWall.exteriorTexture === 'none' ? undefined : (selectedWall.exteriorTexture || selectedWall.texture)}
      <div class="space-y-2">
        <span class="text-xs text-gray-500">{$t('furnitureProperties.color')}</span>
        <div class="grid grid-cols-6 gap-1.5">
          {#each wallColors as wc}
            <button
              class="w-7 h-7 rounded-md border-2 hover:border-gray-300 transition-colors {sideColor === wc.color ? 'border-blue-500 ring-1 ring-blue-200' : 'border-gray-200'}"
              style="background-color: {wc.color}"
              title={$t(wallMaterialLabels[wc.id])}
              onclick={() => { if (selectedWall) updateWall(selectedWall.id, { exteriorColor: wc.color }); }}
            ></button>
          {/each}
        </div>
        {#if roomColor}
          <p class="flex items-center justify-between gap-2 text-xs text-gray-500">
            {selectedWall.exteriorColor ? $t('wallProperties.ownColor') : $t('wallProperties.roomColor', { name: selectedWallSides.exterior?.name ?? '' })}
            {#if selectedWall.exteriorColor}
              <button class="underline hover:text-gray-700" onclick={() => { if (selectedWall) updateWall(selectedWall.id, { exteriorColor: undefined }); }}>{$t('wallProperties.likeRoom')}</button>
            {/if}
          </p>
        {/if}
        <label class="flex items-center gap-2">
          <span class="text-xs text-gray-500">{$t('furnitureProperties.custom')}</span>
          <input type="color" value={sideColor} oninput={(e) => { if (selectedWall) updateWall(selectedWall.id, { exteriorColor: (e.target as HTMLInputElement).value }); }} class="w-8 h-6 rounded border border-gray-200 cursor-pointer" />
        </label>
        <span class="text-xs text-gray-500">{$t('wallProperties.texture')}</span>
        <div class="grid grid-cols-3 gap-1.5">
          <button
            class="p-1.5 rounded-md border-2 text-[10px] text-center h-14 {!sideTex ? 'border-blue-500 ring-1 ring-blue-200' : 'border-gray-200 hover:border-gray-300'}"
            onclick={() => { if (selectedWall) updateWall(selectedWall.id, { exteriorTexture: 'none' }); }}
          >{$t('wallProperties.none')}</button>
          {#each wallColors.filter(wc => wc.texture) as wc}
            {@const texPath = wallTexPaths[wc.id] ?? ''}
            <button
              class="rounded-md border-2 text-[10px] text-center h-14 flex flex-col items-center justify-end overflow-hidden relative {sideTex === wc.id ? 'border-blue-500 ring-1 ring-blue-200' : 'border-gray-200 hover:border-gray-300'}"
              style={texPath ? `background-image: url(${texPath}); background-size: cover; background-position: center;` : `background-color: ${wc.color}20`}
              onclick={() => { if (selectedWall) updateWall(selectedWall.id, { exteriorTexture: wc.id, exteriorColor: wc.color }); }}
            ><span class="bg-white/80 backdrop-blur-sm rounded px-1 py-0.5 mb-0.5 text-gray-700 max-w-full break-words hyphens-auto leading-tight">{$t(wallMaterialLabels[wc.id])}</span></button>
          {/each}
        </div>
      </div>
    {/if}
  </div>
</div>

