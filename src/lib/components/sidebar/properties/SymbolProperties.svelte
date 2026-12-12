<script lang="ts">
  import PropertyHeading from './PropertyHeading.svelte';
  // Properties of a plan symbol. Moved out of PropertiesPanel.svelte; behaviour unchanged.
  import type { EntourageItem } from '$lib/models/types';
  import { t } from '$lib/i18n';
  import { entourageLabels } from '$lib/i18n/entourageLabels';
  import { getEntourageDef } from '$lib/utils/entourageCatalog';
  import { updateEntourageItem, removeElement, selectedElementId } from '$lib/stores/project';
  import { projectSettings } from '$lib/stores/settings';
  import { displayLength, lengthUnit, dimensionInput as typedLength, scalarInput } from './lengthInput';
  let settings = $derived($projectSettings);
  const displayValue = (cm: number) => displayLength(cm, settings.units);
  const unitLabel = () => lengthUnit(settings.units);
  const dimensionInput = (e: Event, current: number, save: (cm: number) => void, zeroAllowed = false, max = Infinity) =>
    typedLength(e, current, save, settings.units, zeroAllowed, max);
  let { selectedEntourage }: { selectedEntourage: EntourageItem } = $props();
</script>

<PropertyHeading icon="🌳" iconClass="bg-green-100" title={$t('entourageLabels.title')} />
<div class="space-y-3">
  <div>
    <span class="text-xs text-gray-500">{$t('symbolProperties.symbol')}</span>
    <p class="text-sm text-gray-700">{entourageLabels[selectedEntourage.defId] ? $t(entourageLabels[selectedEntourage.defId]) : getEntourageDef(selectedEntourage.defId)?.name ?? $t('symbolProperties.custom')}</p>
  </div>
  <label class="block">
    <span class="text-xs text-gray-500">{$t('openingProperties.width')} ({unitLabel()})</span>
    <input type="number" value={displayValue(selectedEntourage.width)} oninput={(e) => dimensionInput(e, selectedEntourage!.width, value => updateEntourageItem(selectedEntourage!.id, { width: value }))} onblur={(e) => dimensionInput(e, selectedEntourage!.width, value => updateEntourageItem(selectedEntourage!.id, { width: value }))} min={settings.units === 'imperial' ? 1 / 2.54 : 1} step="any" class="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
  </label>
  <label class="block">
    <span class="text-xs text-gray-500">{$t('symbolProperties.rotation')}</span>
    <input type="number" value={selectedEntourage.rotation} oninput={(e) => scalarInput(e, selectedEntourage!.rotation, value => updateEntourageItem(selectedEntourage!.id, { rotation: value }))} onblur={(e) => scalarInput(e, selectedEntourage!.rotation, value => updateEntourageItem(selectedEntourage!.id, { rotation: value }))} step="any" class="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
  </label>
  <label class="block">
    <span class="text-xs text-gray-500">{$t('symbolProperties.opacity', { percent: Math.round((selectedEntourage.opacity ?? 1) * 100) })}</span>
    <input type="range" min="0.1" max="1" step="0.05" value={selectedEntourage.opacity ?? 1} oninput={(e) => { if (selectedEntourage) updateEntourageItem(selectedEntourage.id, { opacity: Number((e.target as HTMLInputElement).value) }); }} class="w-full" />
  </label>
  <div class="flex gap-2">
    <button onclick={() => { if (selectedEntourage) updateEntourageItem(selectedEntourage.id, { locked: !selectedEntourage.locked }); }} class="flex-1 px-2 py-1.5 border rounded text-sm transition-colors {selectedEntourage.locked ? 'bg-amber-50 border-amber-300 text-amber-700' : 'border-gray-200 hover:bg-gray-50'}">{selectedEntourage.locked ? $t('symbolProperties.locked') : $t('symbolProperties.unlocked')}</button>
    <button onclick={() => { if (selectedEntourage) { removeElement(selectedEntourage.id); selectedElementId.set(null); } }} class="flex-1 px-2 py-1.5 border border-red-200 text-red-600 rounded text-sm hover:bg-red-50 transition-colors">{$t('symbolProperties.delete')}</button>
  </div>
</div>

