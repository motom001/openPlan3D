<script lang="ts">
  import PropertyHeading from './PropertyHeading.svelte';
  import DimensionField from './DimensionField.svelte';
  // Properties of a column. Moved out of PropertiesPanel.svelte; behaviour unchanged.
  import type { Column } from '$lib/models/types';
  import { t, type TranslationKey } from '$lib/i18n';
  import { updateColumn } from '$lib/stores/project';
  import { projectSettings } from '$lib/stores/settings';
  import { displayLength, lengthUnit, dimensionInput as typedLength, scalarInput } from './lengthInput';
  let settings = $derived($projectSettings);
  const displayValue = (cm: number) => displayLength(cm, settings.units);
  const unitLabel = () => lengthUnit(settings.units);
  const dimensionInput = (e: Event, current: number, save: (cm: number) => void, zeroAllowed = false, max = Infinity) =>
    typedLength(e, current, save, settings.units, zeroAllowed, max);
  let { selectedColumn }: { selectedColumn: Column } = $props();
  const onColumnDiameter = (e: Event) => dimensionInput(e, selectedColumn.diameter, value => updateColumn(selectedColumn.id, { diameter: value }));
  const onColumnHeight = (e: Event) => dimensionInput(e, selectedColumn.height, value => updateColumn(selectedColumn.id, { height: value }));
  const columnColorLabels: Record<string, TranslationKey> = {"White": "columnColor.White", "Light Gray": "columnColor.Light Gray", "Concrete": "columnColor.Concrete", "Charcoal": "columnColor.Charcoal", "Black": "columnColor.Black", "Cream": "columnColor.Cream", "Wood": "columnColor.Wood", "Bronze": "columnColor.Bronze", "Silver": "columnColor.Silver", "Navy": "columnColor.Navy"};
  const columnColorPresets = [
    { name: 'White', color: '#ffffff' },
    { name: 'Light Gray', color: '#d1d5db' },
    { name: 'Concrete', color: '#999999' },
    { name: 'Charcoal', color: '#374151' },
    { name: 'Black', color: '#000000' },
    { name: 'Cream', color: '#fffdd0' },
    { name: 'Wood', color: '#8B6914' },
    { name: 'Bronze', color: '#cd7f32' },
    { name: 'Silver', color: '#c0c0c0' },
    { name: 'Navy', color: '#1e3a8a' },
  ];
</script>

<PropertyHeading icon="🏛️" iconClass="bg-gray-200" title={$t('columnProperties.heading')} />
<div class="space-y-3">
  <div role="group" aria-label={$t('columnProperties.shape')}>
    <span class="text-xs text-gray-500">{$t('columnProperties.shape')}</span>
    <div class="flex gap-2">
      <button aria-pressed={selectedColumn.shape === 'round'} onclick={() => updateColumn(selectedColumn!.id, { shape: 'round' })} class="flex-1 px-2 py-1.5 border rounded text-sm transition-colors {selectedColumn.shape === 'round' ? 'bg-blue-100 border-blue-400 text-blue-700' : 'border-gray-200 hover:bg-gray-50'}">⭕ {$t('columnProperties.round')}</button>
      <button aria-pressed={selectedColumn.shape === 'square'} onclick={() => updateColumn(selectedColumn!.id, { shape: 'square' })} class="flex-1 px-2 py-1.5 border rounded text-sm transition-colors {selectedColumn.shape === 'square' ? 'bg-blue-100 border-blue-400 text-blue-700' : 'border-gray-200 hover:bg-gray-50'}">⬜ {$t('columnProperties.square')}</button>
    </div>
  </div>
  <DimensionField label={selectedColumn.shape === 'round' ? $t('columnProperties.diameter') : $t('columnProperties.side')} value={selectedColumn.diameter} onedit={onColumnDiameter} min={settings.units === 'imperial' ? 10 / 2.54 : 10} max={settings.units === 'imperial' ? 200 / 2.54 : 200} />
  <DimensionField label={$t('openingProperties.height')} value={selectedColumn.height} onedit={onColumnHeight} min={settings.units === 'imperial' ? 50 / 2.54 : 50} max={settings.units === 'imperial' ? 1000 / 2.54 : 1000} />
  <div>
    <span class="text-xs text-gray-500 mb-1.5 block">{$t('furnitureProperties.color')}</span>
    <div class="grid grid-cols-5 gap-1.5 mb-2">
      {#each columnColorPresets as preset}
        <button
          class="w-7 h-7 rounded-md border-2 hover:border-gray-300 transition-colors {selectedColumn.color === preset.color ? 'border-blue-500 ring-1 ring-blue-200' : 'border-gray-200'}"
          style="background-color: {preset.color}"
          title={$t(columnColorLabels[preset.name])}
          onclick={() => updateColumn(selectedColumn!.id, { color: preset.color })}
        ></button>
      {/each}
    </div>
    <div class="flex items-center gap-2">
      <span class="text-xs text-gray-500">{$t('furnitureProperties.custom')}</span>
      <input type="color" aria-label={$t('furnitureProperties.customColor')} value={selectedColumn.color} oninput={(e) => updateColumn(selectedColumn!.id, { color: (e.target as HTMLInputElement).value })} class="w-8 h-6 rounded border border-gray-200 cursor-pointer" />
    </div>
  </div>
  {#if selectedColumn.shape === 'square'}
    <label class="block">
      <span class="text-xs text-gray-500">{$t('furnitureProperties.rotation')}</span>
      <input type="number" value={selectedColumn.rotation} oninput={(e) => scalarInput(e, selectedColumn!.rotation, value => updateColumn(selectedColumn!.id, { rotation: value }))} onblur={(e) => scalarInput(e, selectedColumn!.rotation, value => updateColumn(selectedColumn!.id, { rotation: value }))} step="any" class="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
    </label>
  {/if}
</div>
