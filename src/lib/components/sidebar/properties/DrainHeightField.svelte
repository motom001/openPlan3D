<script lang="ts">
  // Drain height of a sink, toilet, washing machine and so on: where its waste water leaves, above
  // the floor. Empty means the usual height of that kind of device, shown greyed out.
  import type { FurnitureItem } from '$lib/models/types';
  import { t } from '$lib/i18n';
  import { updateFurniture } from '$lib/stores/project';
  import { projectSettings } from '$lib/stores/settings';
  import { MAX_DRAIN_HEIGHT, USUAL_DRAIN_HEIGHTS } from '$lib/utils/drainHeight';
  import { displayLength, lengthToCm, lengthUnit } from './lengthInput';

  let { item }: { item: FurnitureItem } = $props();
  const units = $derived($projectSettings.units);
  function onInput(e: Event) {
    const input = e.target as HTMLInputElement;
    if (input.value.trim() === '') { updateFurniture(item.id, { drainHeight: undefined }); return; }
    const value = input.valueAsNumber;
    if (!Number.isFinite(value) || value < 0) return;
    updateFurniture(item.id, { drainHeight: Math.min(MAX_DRAIN_HEIGHT, Math.round(lengthToCm(value, units) * 10) / 10) });
  }
</script>

<label class="block" data-drain-height>
  <span class="text-xs text-gray-500">{$t('furnitureProperties.drainHeight')} ({lengthUnit(units)})</span>
  <input
    type="number" min="0" step="any"
    value={item.drainHeight === undefined ? '' : displayLength(item.drainHeight, units)}
    placeholder={String(displayLength(USUAL_DRAIN_HEIGHTS[item.catalogId] ?? 0, units))}
    oninput={onInput} onblur={onInput}
    aria-describedby="furniture-drain-height-help"
    class="w-full px-2 py-1 border border-gray-200 rounded text-sm"
  />
  <span id="furniture-drain-height-help" class="block mt-1 text-xs text-gray-500">{$t('furnitureProperties.drainHeightHelp')}</span>
</label>
