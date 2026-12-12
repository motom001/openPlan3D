<script lang="ts">
  // Properties of a piece of furniture. Moved out of PropertiesPanel.svelte; behaviour unchanged.
  import type { Floor, FurnitureItem } from '$lib/models/types';
  import { t, locale, type TranslationKey } from '$lib/i18n';
  import { furnitureName, customModelName } from '$lib/i18n/furnitureNames';
  import { furnitureFinishes } from '$lib/utils/furnitureFinishes';
  import { currentProject, updateFurniture, toggleFurnitureLock } from '$lib/stores/project';
  import { getCatalogItem, getFurnitureSize } from '$lib/utils/furnitureCatalog';
  import { MAX_FURNITURE_ELEVATION, furnitureElevation } from '$lib/utils/furnitureElevation';
  import { MAX_FURNITURE_TILT, furnitureTilt } from '$lib/utils/furnitureTilt';
  import { typedFurnitureElevation } from '$lib/utils/furnitureStacking';
  import ModelLookControls from '../ModelLookControls.svelte';
  import PlantProperties from '../PlantProperties.svelte';
  import SolarModuleFields from '../SolarModuleFields.svelte';
  import FrameGangsField from '../FrameGangsField.svelte';
  import DownpipeProperties from '../DownpipeProperties.svelte';
  import DrainHeightField from './DrainHeightField.svelte';
  import { hasDrain } from '$lib/utils/drainHeight';
  import { hasGangs } from '$lib/utils/frameGangs';
  import { isSolarModule } from '$lib/utils/solarModule';
  import { isPlant } from '$lib/utils/plants';
  import { projectSettings } from '$lib/stores/settings';
  import { displayLength, lengthUnit, dimensionInput as typedLength, scalarInput } from './lengthInput';
  let settings = $derived($projectSettings);
  const displayValue = (cm: number) => displayLength(cm, settings.units);
  const unitLabel = () => lengthUnit(settings.units);
  const dimensionInput = (e: Event, current: number, save: (cm: number) => void, zeroAllowed = false, max = Infinity) =>
    typedLength(e, current, save, settings.units, zeroAllowed, max);
  let { selectedFurniture, floor }: { selectedFurniture: FurnitureItem; floor: Floor } = $props();
  const furnitureFinishLabels: Record<string, TranslationKey> = {"Wood": "furnitureFinish.Wood", "Metal": "furnitureFinish.Metal", "Fabric": "furnitureFinish.Fabric", "Leather": "furnitureFinish.Leather", "Glass": "furnitureFinish.Glass", "Plastic": "furnitureFinish.Plastic", "Stone": "furnitureFinish.Stone", "Ceramic": "furnitureFinish.Ceramic"};
  const colorSlots = $derived(selectedFurniture.customModelId
    ? $currentProject?.customModels?.find(model => model.id === selectedFurniture.customModelId)?.colorSlots ?? []
    : []);
  const onSlotColor = (slot: string, color: string) => updateFurniture(selectedFurniture.id, { slotColors: { ...selectedFurniture.slotColors, [slot]: color } });
  const onFurnitureColor = (color: string) => updateFurniture(selectedFurniture.id, { color });
  function onFurnitureName(e: Event) {
    const name = (e.target as HTMLInputElement).value.trim();
    updateFurniture(selectedFurniture.id, { name: name || undefined });
  }
  // The displayed size is the effective one (base size x |scale|), because dragging a
  // canvas handle resizes through scale. Edits store the base size that yields the typed value.
  let furnitureSize = $derived(getFurnitureSize(selectedFurniture));
  const furnitureAxisScale = (axis: 'x' | 'y' | 'z') => Math.abs(selectedFurniture.scale?.[axis] ?? 1) || 1;
  const onFurnitureWidth = (e: Event) => dimensionInput(e, furnitureSize.width, value => updateFurniture(selectedFurniture.id, { width: value / furnitureAxisScale('x') }));
  const onFurnitureDepth = (e: Event) => dimensionInput(e, furnitureSize.depth, value => updateFurniture(selectedFurniture.id, { depth: value / furnitureAxisScale('y') }));
  const onFurnitureHeight = (e: Event) => dimensionInput(e, furnitureSize.height, value => updateFurniture(selectedFurniture.id, { height: value / furnitureAxisScale('z') }));
  const onFurnitureElevation = (e: Event) => dimensionInput(e, furnitureElevation(selectedFurniture),
    value => updateFurniture(selectedFurniture.id, { elevation: typedFurnitureElevation(selectedFurniture, value, floor.furniture ?? []) }), true, MAX_FURNITURE_ELEVATION);
  const onFurnitureTilt = (e: Event) => scalarInput(e, furnitureTilt(selectedFurniture), value => {
    const tilt = Math.max(0, Math.min(MAX_FURNITURE_TILT, value));
    updateFurniture(selectedFurniture.id, { tilt: tilt || undefined });
  });
  const onFurnitureMaterial = (e: Event) => updateFurniture(selectedFurniture.id, { material: (e.target as HTMLSelectElement).value || undefined });
  const onFurnitureRotation = (e: Event) => scalarInput(e, selectedFurniture.rotation, value => updateFurniture(selectedFurniture.id, { rotation: value }));
  function resetFurnitureDefaults() {
    const s = selectedFurniture.scale;
    updateFurniture(selectedFurniture.id, {
      color: undefined, width: undefined, depth: undefined, height: undefined, elevation: undefined, material: undefined,
      // Handle drags resize through scale; reset magnitudes but keep mirroring.
      scale: { x: s.x < 0 ? -1 : 1, y: s.y < 0 ? -1 : 1, z: 1 },
    });
  }
</script>

<h3 class="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
  <span class="w-6 h-6 bg-purple-100 rounded flex items-center justify-center text-xs">
    {getCatalogItem(selectedFurniture.catalogId)?.icon ?? '🪑'}
  </span>
  {$t('furnitureProperties.heading', { name: selectedFurniture.name || (customModelName(selectedFurniture, $currentProject) ?? (getCatalogItem(selectedFurniture.catalogId) ? furnitureName(selectedFurniture.catalogId, $locale) : $t('furnitureProperties.fallback'))) })}
  <button
    onclick={() => { if (selectedFurniture) toggleFurnitureLock(selectedFurniture.id); }}
    class="ml-auto px-1.5 py-0.5 rounded text-xs border transition-colors {selectedFurniture.locked ? 'bg-amber-100 border-amber-400 text-amber-700' : 'border-gray-200 hover:bg-gray-50 text-gray-500'}"
    title={selectedFurniture.locked ? $t('furnitureProperties.unlock') : $t('furnitureProperties.lock')}
  >{selectedFurniture.locked ? `🔒 ${$t('furnitureProperties.locked')}` : '🔓'}</button>
</h3>
{#if selectedFurniture.catalogId === 'imported_object'}
  <p class="mb-3 text-xs text-gray-500 break-words">{$t('furnitureProperties.originalCategory', { category: selectedFurniture.sourceCategory || $t('furnitureProperties.unknown') })}</p>
{:else if selectedFurniture.catalogId === 'stairs'}
  <p class="mb-3 text-xs text-gray-500">{$t('furnitureProperties.stairsHelp')}</p>
{/if}
<div class="space-y-3">
  <!-- Own name, e.g. "Fuse box cellar": shown in the list and picked up by a host app -->
  <label class="block">
    <span class="block text-xs text-gray-500 mb-1">{$t('furnitureProperties.name')}</span>
    <input
      type="text"
      class="w-full px-2 py-1 text-sm border border-gray-200 rounded"
      maxlength="80"
      value={selectedFurniture.name ?? ''}
      placeholder={customModelName(selectedFurniture, $currentProject) ?? furnitureName(selectedFurniture.catalogId, $locale)}
      onchange={onFurnitureName}
    />
  </label>
  <ModelLookControls furniture={selectedFurniture} />
  <!-- Colour per part of a model that names its parts (body, fronts) -->
  {#each colorSlots as slot (slot.slot)}
    {@const chosen = selectedFurniture.slotColors?.[slot.slot] ?? slot.options[0]?.color}
    <div role="radiogroup" aria-label={slot.name}>
      <span class="block text-xs text-gray-500 mb-1">{slot.name}</span>
      <div class="grid grid-cols-6 gap-1.5 mb-1">
        {#each slot.options as option (option.color + option.name)}
          <button
            type="button" role="radio" aria-checked={chosen === option.color} aria-label={option.name} title={option.name}
            class="w-6 h-6 rounded border-2 hover:border-gray-300 transition-colors {chosen === option.color ? 'border-blue-500 ring-1 ring-blue-200' : 'border-gray-200'}"
            style="background-color: {option.color}"
            onclick={() => onSlotColor(slot.slot, option.color)}
          ></button>
        {/each}
      </div>
      <span class="block text-[10px] text-gray-500">{slot.options.find(option => option.color === chosen)?.name ?? chosen}</span>
    </div>
  {/each}

  <!-- Color -->
  <div>
    <div class="flex items-center gap-1 mb-2">
      <span class="text-xs text-gray-500">{$t(colorSlots.length ? 'furnitureProperties.tint' : 'furnitureProperties.color')}</span>
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-gray-400">
        <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
        <circle cx="9" cy="9" r="2"/>
        <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>
      </svg>
    </div>
    <div class="grid grid-cols-5 gap-1.5 mb-2">
      {#each ['#ffffff', '#f5f5dc', '#d2b48c', '#daa520', '#8b4513', '#696969', '#191970', '#000000', '#dc143c', '#228b22'] as color}
        <button
          class="w-6 h-6 rounded border-2 hover:border-gray-300 transition-colors {(selectedFurniture.color ?? getCatalogItem(selectedFurniture.catalogId)?.color) === color ? 'border-blue-500 ring-1 ring-blue-200' : 'border-gray-200'}"
          style="background-color: {color}"
          title={$t('furnitureProperties.colorValue', { color })}
          onclick={() => onFurnitureColor(color)}
        ></button>
      {/each}
    </div>
    <div class="flex items-center gap-2">
      <span class="text-xs text-gray-500">{$t('furnitureProperties.custom')}</span>
      <input 
        type="color" aria-label={$t('furnitureProperties.customColor')}
        value={selectedFurniture.color ?? getCatalogItem(selectedFurniture.catalogId)?.color ?? '#888888'} 
        oninput={(e) => onFurnitureColor((e.target as HTMLInputElement).value)} 
        class="w-8 h-6 rounded border border-gray-200 cursor-pointer" 
      />
    </div>
  </div>
  
  <!-- Dimensions; a socket or switch frame first says how many gangs it holds -->{#if hasGangs(selectedFurniture.catalogId)}<FrameGangsField item={selectedFurniture} />{/if}
  <label class="block">
    <span class="text-xs text-gray-500">{$t('openingProperties.width')} ({unitLabel()})</span>
    <input 
      type="number" 
      value={displayValue(furnitureSize?.width ?? 50)}
      oninput={onFurnitureWidth} onblur={onFurnitureWidth} min={settings.units === 'imperial' ? 1 / 2.54 : 1} step="any"
      class="w-full px-2 py-1 border border-gray-200 rounded text-sm" 
    />
  </label>
  <label class="block">
    <span class="text-xs text-gray-500">{$t('furnitureProperties.depth')} ({unitLabel()})</span>
    <input 
      type="number" 
      value={displayValue(furnitureSize?.depth ?? 50)}
      oninput={onFurnitureDepth} onblur={onFurnitureDepth} min={settings.units === 'imperial' ? 1 / 2.54 : 1} step="any"
      class="w-full px-2 py-1 border border-gray-200 rounded text-sm" 
    />
  </label>
  <label class="block">
    <span class="text-xs text-gray-500">{$t('openingProperties.height')} ({unitLabel()})</span>
    <input 
      type="number" 
      value={displayValue(furnitureSize?.height ?? 50)}
      oninput={onFurnitureHeight} onblur={onFurnitureHeight} min={settings.units === 'imperial' ? 1 / 2.54 : 1} step="any"
      class="w-full px-2 py-1 border border-gray-200 rounded text-sm" 
    />
  </label>
  <label class="block">
    <span class="text-xs text-gray-500">{$t('furnitureProperties.elevation')} ({unitLabel()})</span>
    <input
      type="number"
      value={displayValue(furnitureElevation(selectedFurniture))}
      oninput={onFurnitureElevation} onblur={onFurnitureElevation} min="0" step="any"
      title={$t('furnitureProperties.elevationHelp')}
      class="w-full px-2 py-1 border border-gray-200 rounded text-sm"
    />
  </label>
  <label class="block">
    <span class="text-xs text-gray-500">{$t('furnitureProperties.tilt')} (°)</span>
    <input
      type="number"
      value={furnitureTilt(selectedFurniture)}
      oninput={onFurnitureTilt} onblur={onFurnitureTilt} min="0" max={MAX_FURNITURE_TILT} step="1"
      aria-describedby="furniture-tilt-help"
      class="w-full px-2 py-1 border border-gray-200 rounded text-sm"
    />
    <span id="furniture-tilt-help" class="block mt-1 text-xs text-gray-500">{$t(isSolarModule(selectedFurniture) ? 'solarModule.tiltHelp' : 'furnitureProperties.tiltHelp')}</span>
  </label>
  
  <!-- Material -->
  <label class="block">
    <span class="text-xs text-gray-500">{$t('furnitureProperties.material')}</span>
    <select 
      value={selectedFurniture.material ?? ''}
      onchange={onFurnitureMaterial} 
      class="w-full px-2 py-1 border border-gray-200 rounded text-sm"
    >
      <option value="">{$t('furnitureProperties.original')}</option>
      {#if selectedFurniture.material && !Object.hasOwn(furnitureFinishes, selectedFurniture.material)}
        <option value={selectedFurniture.material}>{$t('furnitureProperties.retained', { material: selectedFurniture.material })}</option>
      {/if}
      {#each Object.keys(furnitureFinishes) as finish}<option value={finish}>{$t(furnitureFinishLabels[finish])}</option>{/each}
    </select>
  </label>

  <p class="text-xs text-gray-500">{$t('furnitureProperties.appearanceHelp')}</p>

  {#if isPlant(selectedFurniture)}<PlantProperties item={selectedFurniture} />{/if}{#if isSolarModule(selectedFurniture)}<SolarModuleFields item={selectedFurniture} />{/if}
  {#if hasDrain(selectedFurniture)}<DrainHeightField item={selectedFurniture} />{/if}
  {#if selectedFurniture.catalogId === 'downpipe'}<DownpipeProperties item={selectedFurniture} furniture={floor?.furniture ?? []} />{/if}
  
  <!-- Rotation -->
  <label class="block">
    <span class="text-xs text-gray-500">{$t('furnitureProperties.rotation')}</span>
    <input 
      type="number" 
      value={selectedFurniture.rotation}
      oninput={onFurnitureRotation} onblur={onFurnitureRotation} step="any"
      class="w-full px-2 py-1 border border-gray-200 rounded text-sm" 
    />
  </label>

  <!-- Rotate / Flip controls -->
  <div class="flex gap-1">
    <button
      onclick={() => { if (selectedFurniture) updateFurniture(selectedFurniture.id, { rotation: selectedFurniture.rotation - 90 }); }}
      class="flex-1 px-2 py-1.5 border border-gray-200 rounded text-sm hover:bg-gray-50 transition-colors"
      title={$t('furnitureProperties.rotateLeft')}
    >↺ 90°</button>
    <button
      onclick={() => { if (selectedFurniture) updateFurniture(selectedFurniture.id, { rotation: selectedFurniture.rotation + 90 }); }}
      class="flex-1 px-2 py-1.5 border border-gray-200 rounded text-sm hover:bg-gray-50 transition-colors"
      title={$t('furnitureProperties.rotateRight')}
    >↻ 90°</button>
  </div>
  <div class="flex gap-1">
    <button
      onclick={() => { if (selectedFurniture) { const s = selectedFurniture.scale; updateFurniture(selectedFurniture.id, { scale: { x: s.x * -1, y: s.y, z: s.z } }); } }}
      class="flex-1 px-2 py-1.5 border border-gray-200 rounded text-sm hover:bg-gray-50 transition-colors"
      title={$t('furnitureProperties.flipHorizontal')}
    >↔ {$t('furnitureProperties.flipH')}</button>
    <button
      onclick={() => { if (selectedFurniture) { const s = selectedFurniture.scale; updateFurniture(selectedFurniture.id, { scale: { x: s.x, y: s.y * -1, z: s.z } }); } }}
      class="flex-1 px-2 py-1.5 border border-gray-200 rounded text-sm hover:bg-gray-50 transition-colors"
      title={$t('furnitureProperties.flipVertical')}
    >↕ {$t('furnitureProperties.flipV')}</button>
  </div>
  
  <!-- Reset button -->
  <button
    onclick={resetFurnitureDefaults}
    class="w-full px-2 py-1.5 border border-gray-300 rounded text-sm text-gray-600 hover:bg-gray-50 transition-colors"
  >
    {$t('furnitureProperties.reset')}
  </button>
</div>

