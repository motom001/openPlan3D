<script lang="ts">
  import PropertyHeading from './PropertyHeading.svelte';
  import DimensionField from './DimensionField.svelte';
  // Properties of a stair. Moved out of PropertiesPanel.svelte; behaviour unchanged.
  import type { Stair } from '$lib/models/types';
  import { t } from '$lib/i18n';
  import { updateStair } from '$lib/stores/project';
  import { winderCount } from '$lib/utils/stairPlanGeometry';
  import StairHeightField from '../StairHeightField.svelte';
  import StairFlipControl from '../StairFlipControl.svelte';
  import StairOpeningControl from '../StairOpeningControl.svelte';
  import { projectSettings } from '$lib/stores/settings';
  import { displayLength, lengthUnit, dimensionInput as typedLength, scalarInput } from './lengthInput';
  let settings = $derived($projectSettings);
  const displayValue = (cm: number) => displayLength(cm, settings.units);
  const unitLabel = () => lengthUnit(settings.units);
  const dimensionInput = (e: Event, current: number, save: (cm: number) => void, zeroAllowed = false, max = Infinity) =>
    typedLength(e, current, save, settings.units, zeroAllowed, max);
  let { selectedStair }: { selectedStair: Stair } = $props();
  const onStairWidth = (e: Event) => dimensionInput(e, selectedStair.width, value => updateStair(selectedStair.id, { width: value }));
  const onStairDepth = (e: Event) => dimensionInput(e, selectedStair.depth, value => updateStair(selectedStair.id, { depth: value }));
  const onStairRisers = (e: Event) => scalarInput(e, selectedStair.riserCount, value => updateStair(selectedStair.id, { riserCount: value }));
  const onStairWinders = (e: Event) => scalarInput(e, winderCount(selectedStair), value => updateStair(selectedStair.id, { winders: Math.max(2, Math.min(6, Math.round(value))) }));
  const onStairRotation = (e: Event) => scalarInput(e, selectedStair.rotation, value => updateStair(selectedStair.id, { rotation: value }));
</script>

<PropertyHeading icon="🪜" iconClass="bg-gray-200" title={$t('stairProperties.heading')} />
<div class="space-y-3">
  <label class="block">
    <span class="text-xs text-gray-500">{$t('openingProperties.type')}</span>
    <select value={selectedStair.stairType || 'straight'} onchange={(e) => updateStair(selectedStair!.id, { stairType: (e.target as HTMLSelectElement).value as any })} class="w-full px-2 py-1 border border-gray-200 rounded text-sm">
      <option value="straight">{$t('stairProperties.straight')}</option>
      <option value="l-shaped">{$t('stairProperties.l')}</option>
      <option value="u-shaped">{$t('stairProperties.u')}</option>
      <option value="spiral">{$t('stairProperties.spiral')}</option>
      <option value="winder">{$t('stairProperties.winder')}</option>
    </select>
  </label>
  {#if selectedStair.stairType === 'winder'}
    <label class="block">
      <span class="text-xs text-gray-500">{$t('stairProperties.winders')}</span>
      <input type="number" value={winderCount(selectedStair)} min="2" max="6" step="1" oninput={onStairWinders} onblur={onStairWinders} class="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
      <span class="block mt-1 text-xs text-gray-500">{$t('stairProperties.windersHint')}</span>
    </label>
  {/if}
  <DimensionField label={$t('openingProperties.width')} value={selectedStair.width} onedit={onStairWidth} min="0" />
  <DimensionField label={$t('furnitureProperties.depth')} value={selectedStair.depth} onedit={onStairDepth} min="0" />
  <label class="block">
    <span class="text-xs text-gray-500">{$t('stairProperties.risers')}</span>
    <input type="number" value={selectedStair.riserCount} min="3" max="30" step="1" oninput={onStairRisers} onblur={onStairRisers} class="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
  </label>
  <StairHeightField stair={selectedStair} />
  <div role="group" aria-label={$t('stairProperties.direction')}>
    <span class="text-xs text-gray-500">{$t('stairProperties.direction')}</span>
    <div class="flex gap-2">
      <button aria-pressed={selectedStair.direction === 'up'} onclick={() => updateStair(selectedStair!.id, { direction: 'up' })} class="flex-1 px-2 py-1.5 border rounded text-sm transition-colors {selectedStair.direction === 'up' ? 'bg-blue-100 border-blue-400 text-blue-700' : 'border-gray-200 hover:bg-gray-50'}">{$t('stairProperties.up')}</button>
      <button aria-pressed={selectedStair.direction === 'down'} onclick={() => updateStair(selectedStair!.id, { direction: 'down' })} class="flex-1 px-2 py-1.5 border rounded text-sm transition-colors {selectedStair.direction === 'down' ? 'bg-blue-100 border-blue-400 text-blue-700' : 'border-gray-200 hover:bg-gray-50'}">{$t('stairProperties.down')}</button>
    </div>
  </div>
  <StairFlipControl stair={selectedStair} />
  <StairOpeningControl stair={selectedStair} />
  <label class="block">
    <span class="text-xs text-gray-500">{$t('furnitureProperties.rotation')}</span>
    <input type="number" value={selectedStair.rotation} step="any" oninput={onStairRotation} onblur={onStairRotation} class="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
  </label>
</div>
