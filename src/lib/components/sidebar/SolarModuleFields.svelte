<script lang="ts">
  import { t } from '$lib/i18n';
  import type { FurnitureItem } from '$lib/models/types';
  import { commitItemDetails, currentProject } from '$lib/stores/project';
  import { MAX_PEAK_POWER, SOLAR_MOUNTINGS, solarDataOf, withSolarData, type SolarData } from '$lib/utils/solarModule';

  /** A solar module's peak power and mounting (DomusVox #584), kept for the host beside the piece. */
  let { item }: { item: FurnitureItem } = $props();
  const data = $derived(solarDataOf($currentProject, item.id));

  function save(changes: SolarData) {
    const project = $currentProject;
    if (!project) return;
    commitItemDetails(project, withSolarData(project, item.id, changes), 'Changed solar module', `solar:${item.id}`);
  }

  function onPeak(e: Event) {
    const input = e.target as HTMLInputElement;
    if (input.value.trim() === '') { save({ peakPower: undefined }); return; }
    const value = Number(input.value);
    if (Number.isFinite(value) && value > 0 && value <= MAX_PEAK_POWER) save({ peakPower: Math.round(value) });
  }

  function onMounting(e: Event) {
    const value = (e.target as HTMLSelectElement).value;
    save({ mounting: (SOLAR_MOUNTINGS as readonly string[]).includes(value) ? value as SolarData['mounting'] : undefined });
  }
</script>

<fieldset class="grid grid-cols-2 gap-2 mt-2" data-testid="solar-module-fields">
  <legend class="text-xs font-medium text-gray-600 mb-1">{$t('solarModule.title')}</legend>
  <label class="block">
    <span class="text-xs text-gray-500">{$t('solarModule.peakPower')} (Wp)</span>
    <input type="number" inputmode="numeric" min="1" max={MAX_PEAK_POWER} step="5"
      value={data.peakPower ?? ''} onchange={onPeak}
      class="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
  </label>
  <label class="block">
    <span class="text-xs text-gray-500">{$t('solarModule.mounting')}</span>
    <select value={data.mounting ?? ''} onchange={onMounting} class="w-full px-2 py-1 border border-gray-200 rounded text-sm">
      <option value="">{$t('solarModule.mounting.none')}</option>
      {#each SOLAR_MOUNTINGS as mounting (mounting)}
        <option value={mounting}>{$t(`solarModule.mounting.${mounting}`)}</option>
      {/each}
    </select>
  </label>
</fieldset>
