<script lang="ts">
  import { t } from '$lib/i18n';
  import type { FurnitureItem } from '$lib/models/types';
  import { updateFurniture } from '$lib/stores/project';
  import { PLANT_SUN, PLANT_WATER, MAX_SPECIES_LENGTH, changedPlant, type Plant } from '$lib/utils/plants';

  // What a placed tree, bush or bed is (#241): species, year planted, water and sun.
  let { item }: { item: FurnitureItem } = $props();
  const plant = $derived(item.plant ?? {});

  function save(change: Partial<Record<keyof Plant, unknown>>) {
    updateFurniture(item.id, { plant: changedPlant(item.plant, change) });
  }
  function onYear(e: Event) {
    const raw = (e.target as HTMLInputElement).value.trim();
    save({ planted: raw === '' ? undefined : Number(raw) });
  }
</script>

<fieldset class="space-y-2 border-t border-gray-100 pt-2" data-testid="plant-properties">
  <legend class="text-xs font-medium text-gray-700">{$t('plant.title')}</legend>
  <label class="block">
    <span class="text-xs text-gray-500">{$t('plant.species')}</span>
    <input type="text" value={plant.species ?? ''} maxlength={MAX_SPECIES_LENGTH}
      placeholder={$t('plant.speciesPlaceholder')}
      onchange={e => save({ species: (e.target as HTMLInputElement).value })}
      class="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
  </label>
  <label class="block">
    <span class="text-xs text-gray-500">{$t('plant.planted')}</span>
    <input type="number" value={plant.planted ?? ''} min="1800" max={new Date().getFullYear() + 1} step="1"
      onchange={onYear} class="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
  </label>
  <label class="block">
    <span class="text-xs text-gray-500">{$t('plant.water')}</span>
    <select value={plant.water ?? ''} onchange={e => save({ water: (e.target as HTMLSelectElement).value || undefined })}
      class="w-full px-2 py-1 border border-gray-200 rounded text-sm">
      <option value="">{$t('plant.unknown')}</option>
      {#each PLANT_WATER as water}<option value={water}>{$t(`plant.water.${water}`)}</option>{/each}
    </select>
  </label>
  <label class="block">
    <span class="text-xs text-gray-500">{$t('plant.sun')}</span>
    <select value={plant.sun ?? ''} onchange={e => save({ sun: (e.target as HTMLSelectElement).value || undefined })}
      class="w-full px-2 py-1 border border-gray-200 rounded text-sm">
      <option value="">{$t('plant.unknown')}</option>
      {#each PLANT_SUN as sun}<option value={sun}>{$t(`plant.sun.${sun}`)}</option>{/each}
    </select>
  </label>
</fieldset>
