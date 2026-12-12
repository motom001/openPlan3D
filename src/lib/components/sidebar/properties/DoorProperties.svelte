<script lang="ts">
  import PropertyHeading from './PropertyHeading.svelte';
  import DimensionField from './DimensionField.svelte';
  // Properties of a door. Moved out of PropertiesPanel.svelte; behaviour unchanged.
  import type { Door, Floor, Wall } from '$lib/models/types';
  import { t } from '$lib/i18n';
  import { updateDoor, doorJoinMode } from '$lib/stores/project';
  import { colorInputValue, doorFrameColor, DOOR_FRAME_PRESETS } from '$lib/utils/doorStyle';
  import { canJoinDoor } from '$lib/utils/scanAlignment';
  import { openingDistances, openingPositionForDistance, type OpeningSide } from '$lib/utils/openingClearDistance';
  import { projectSettings } from '$lib/stores/settings';
  import { displayLength, lengthUnit, dimensionInput as typedLength, scalarInput } from './lengthInput';
  let settings = $derived($projectSettings);
  const displayValue = (cm: number) => displayLength(cm, settings.units);
  const unitLabel = () => lengthUnit(settings.units);
  const dimensionInput = (e: Event, current: number, save: (cm: number) => void, zeroAllowed = false, max = Infinity) =>
    typedLength(e, current, save, settings.units, zeroAllowed, max);
  let { selectedDoor, floor, is3D = false }: { selectedDoor: Door; floor: Floor; is3D?: boolean } = $props();
  let selectedDoorWall = $derived(floor.walls.find(w => w.id === selectedDoor.wallId) ?? null);
  // Distances follow Measure walls: clear distances in Edge to edge mode.
  const distancesOf = (wall: Wall | null, opening: { position: number; width: number } | null) =>
    wall && opening ? openingDistances(wall, opening, floor.walls, settings.wallMeasureMode) : null;
  let doorDistances = $derived(distancesOf(selectedDoorWall, selectedDoor));
  let doorDistFromA = $derived(doorDistances?.fromA ?? 0);
  let doorDistFromB = $derived(doorDistances?.fromB ?? 0);
  // A typed distance becomes the stated one.
  function onOpeningDistance(e: Event, side: OpeningSide) {
    const wall = selectedDoorWall, opening = selectedDoor;
    const stated = distancesOf(wall, opening);
    if (!wall || !stated) return;
    dimensionInput(e, side === 'A' ? stated.fromA : stated.fromB, value => {
      const position = openingPositionForDistance(wall, opening, floor.walls, settings.wallMeasureMode, side, value);
      if (position !== null) updateDoor(opening.id, { position });
    }, true, stated.max + (stated.clear ? 0.13 : 0)); // a rounded inch reading of the largest distance still fits
  }
  const onDoorDistFromA = (e: Event) => onOpeningDistance(e, 'A');
  const onDoorDistFromB = (e: Event) => onOpeningDistance(e, 'B');

  const onDoorWidth = (e: Event) => dimensionInput(e, selectedDoor.width, value => updateDoor(selectedDoor.id, { width: value }));
  const onDoorHeight = (e: Event) => dimensionInput(e, selectedDoor.height ?? 210, value => updateDoor(selectedDoor.id, { height: value }));
  const onDoorType = (e: Event) => updateDoor(selectedDoor.id, { type: (e.target as HTMLSelectElement).value as Door['type'] });
</script>

<PropertyHeading icon="🚪" iconClass="bg-amber-100" title={$t('openingProperties.door')} />
<div class="space-y-3">
  <DimensionField label={$t('openingProperties.width')} value={selectedDoor.width} onedit={onDoorWidth} min="0" />
  <DimensionField label={$t(doorDistances?.clear ? 'openingProperties.fromAEdge' : 'openingProperties.fromA')} labelTitle={doorDistances?.clear ? $t('openingProperties.fromEdgeHelp') : undefined} value={doorDistFromA} onedit={onDoorDistFromA} />
  <DimensionField label={$t(doorDistances?.clear ? 'openingProperties.fromBEdge' : 'openingProperties.fromB')} labelTitle={doorDistances?.clear ? $t('openingProperties.fromEdgeHelp') : undefined} value={doorDistFromB} onedit={onDoorDistFromB} />
  {#if doorDistances?.clear}<p class="text-xs text-gray-500">{$t('openingProperties.fromEdgeHelp')}</p>{/if}
  <DimensionField label={$t('openingProperties.height')} value={selectedDoor.height ?? 210} onedit={onDoorHeight} />
  <label class="block">
    <span class="text-xs text-gray-500">{$t('openingProperties.type')}</span>
    <select value={selectedDoor.type} onchange={onDoorType} class="w-full px-2 py-1 border border-gray-200 rounded text-sm">
      <option value="single">{$t('openingCatalog.single')}</option>
      <option value="double">{$t('openingCatalog.double')}</option>
      <option value="sliding">{$t('openingCatalog.sliding')}</option>
      <option value="french">{$t('openingCatalog.french')}</option>
      <option value="pocket">{$t('openingCatalog.pocket')}</option>
      <option value="bifold">{$t('openingCatalog.bifold')}</option>
      <option value="opening">{$t('openingProperties.doorway')}</option>
      <option value="garage">{$t('openingCatalog.garage')}</option>
    </select>
  </label>
  {#if selectedDoor.type === 'single' || selectedDoor.type === 'double'}
  <label class="block">
    <span class="text-xs text-gray-500">{$t('openingProperties.leafStyle')}</span>
    <select value={selectedDoor.leafStyle ?? 'slab'} onchange={(e) => { if (selectedDoor) updateDoor(selectedDoor.id, { leafStyle: (e.target as HTMLSelectElement).value as NonNullable<Door['leafStyle']> }); }} class="w-full px-2 py-1 border border-gray-200 rounded text-sm">
      <option value="slab">{$t('openingProperties.leafStyle.slab')}</option>
      <option value="shaker">{$t('openingProperties.leafStyle.shaker')}</option>
      <option value="glazedShaker">{$t('openingProperties.leafStyle.glazedShaker')}</option>
      <option value="victorian">{$t('openingProperties.leafStyle.victorian')}</option>
      <option value="glazedVictorian">{$t('openingProperties.leafStyle.glazedVictorian')}</option>
      <option value="glazed">{$t('openingProperties.leafStyle.glazed')}</option>
    </select>
  </label>
  {/if}
  {#if selectedDoor.type !== 'opening' && selectedDoor.type !== 'garage'}
  <div role="group" aria-label={$t('openingProperties.hinge')}>
    <span class="text-xs text-gray-500">{$t('openingProperties.hinge')}</span>
    <div class="flex gap-2">
      <button aria-pressed={selectedDoor.swingDirection === 'left'} onclick={() => { if (selectedDoor) updateDoor(selectedDoor.id, { swingDirection: 'left' }); }} class="flex-1 px-2 py-1.5 border rounded text-sm transition-colors {selectedDoor?.swingDirection === 'left' ? 'bg-blue-100 border-blue-400 text-blue-700' : 'border-gray-200 hover:bg-gray-50'}">{$t('openingProperties.left')}</button>
      <button aria-pressed={selectedDoor.swingDirection === 'right'} onclick={() => { if (selectedDoor) updateDoor(selectedDoor.id, { swingDirection: 'right' }); }} class="flex-1 px-2 py-1.5 border rounded text-sm transition-colors {selectedDoor?.swingDirection === 'right' ? 'bg-blue-100 border-blue-400 text-blue-700' : 'border-gray-200 hover:bg-gray-50'}">{$t('openingProperties.right')}</button>
    </div>
  </div>
  <div role="group" aria-label={$t('openingProperties.opens')}>
    <span class="text-xs text-gray-500">{$t('openingProperties.opens')}</span>
    <div class="flex gap-2">
      <button aria-pressed={!selectedDoor.flipSide} onclick={() => { if (selectedDoor) updateDoor(selectedDoor.id, { flipSide: false }); }} class="flex-1 px-2 py-1.5 border rounded text-sm transition-colors {!(selectedDoor?.flipSide) ? 'bg-blue-100 border-blue-400 text-blue-700' : 'border-gray-200 hover:bg-gray-50'}">{$t('openingProperties.inward')}</button>
      <button aria-pressed={!!selectedDoor.flipSide} onclick={() => { if (selectedDoor) updateDoor(selectedDoor.id, { flipSide: true }); }} class="flex-1 px-2 py-1.5 border rounded text-sm transition-colors {selectedDoor?.flipSide ? 'bg-blue-100 border-blue-400 text-blue-700' : 'border-gray-200 hover:bg-gray-50'}">{$t('openingProperties.outward')}</button>
    </div>
  </div>
  {/if}
  {#if selectedDoor.type !== 'opening'}
  {@const frameColor = colorInputValue(doorFrameColor(selectedDoor)).toLowerCase()}
  <div role="group" aria-label={$t('openingProperties.frameColor')}>
    <span class="text-xs text-gray-500 block mb-2">{$t('openingProperties.frameColor')}</span>
    <div class="grid grid-cols-7 gap-1.5 mb-2">
      {#each DOOR_FRAME_PRESETS as { key, color }}
        <button
          class="w-6 h-6 rounded border-2 hover:border-gray-300 transition-colors {frameColor === color.toLowerCase() ? 'border-blue-500 ring-1 ring-blue-200' : 'border-gray-200'}"
          style="background-color: {color}"
          title={$t(`doorFrameColor.${key}`)}
          aria-label={$t(`doorFrameColor.${key}`)}
          aria-pressed={frameColor === color.toLowerCase()}
          onclick={() => { if (selectedDoor) updateDoor(selectedDoor.id, { frameColor: color }); }}
        ></button>
      {/each}
    </div>
    <div class="flex items-center gap-2">
      <span class="text-xs text-gray-500">{$t('furnitureProperties.custom')}</span>
      <input
        type="color" aria-label={$t('furnitureProperties.customColor')}
        value={frameColor}
        oninput={(e) => { if (selectedDoor) updateDoor(selectedDoor.id, { frameColor: (e.target as HTMLInputElement).value }); }}
        class="w-8 h-6 rounded border border-gray-200 cursor-pointer"
      />
      {#if selectedDoor.frameColor}
        <button
          class="ml-auto text-xs text-gray-500 hover:text-gray-700 underline"
          onclick={() => { if (selectedDoor) updateDoor(selectedDoor.id, { frameColor: undefined }); }}
        >{$t('openingProperties.defaultFrameColor')}</button>
      {/if}
    </div>
  </div>
  {/if}
  {#if !is3D && canJoinDoor(floor, selectedDoor.id)}
    <button
      class="w-full py-1.5 text-sm rounded-md bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition-colors flex items-center justify-center gap-1.5"
      onclick={() => { if (selectedDoor) doorJoinMode.set({ firstDoorId: selectedDoor.id }); }}
      title={$t('doorJoin.hint')}
    >
      🔗 {$t('contextMenu.joinDoor')}
    </button>
  {/if}
</div>

