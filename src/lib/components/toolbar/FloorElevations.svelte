<script lang="ts">
  import { t } from '$lib/i18n';
  import { currentProject, updateFloorElevation, updateFloorSlabMaterial, updateFloorSlabThickness, updateFloorWallHeight, DEFAULT_WALL_HEIGHT } from '$lib/stores/project';
  import { SLAB_MATERIALS, type SlabMaterial } from '$lib/models/types';
  import { defaultFloorElevation, floorElevations } from '$lib/utils/floors';
  import { activeBuildingFloors } from '$lib/utils/buildings';

  const entries = $derived(floorElevations(activeBuildingFloors($currentProject)));

  function editElevation(event: Event, floorId: string) {
    const input = event.currentTarget as HTMLInputElement;
    if (input.value.trim() !== '' && Number.isFinite(input.valueAsNumber)) {
      updateFloorElevation(floorId, input.valueAsNumber);
    } else if (event.type === 'blur') {
      input.value = String(entries.find(entry => entry.floor.id === floorId)?.elevation ?? 0);
    }
  }
  function editWallHeight(event: Event, floorId: string) {
    const input = event.currentTarget as HTMLInputElement;
    if (Number.isFinite(input.valueAsNumber) && input.valueAsNumber > 0) {
      updateFloorWallHeight(floorId, input.valueAsNumber);
    } else if (event.type === 'blur') {
      input.value = String(entries.find(entry => entry.floor.id === floorId)?.floor.wallHeight ?? DEFAULT_WALL_HEIGHT);
    }
  }
  function editThickness(event: Event, floorId: string) {
    const input = event.currentTarget as HTMLInputElement;
    if (Number.isFinite(input.valueAsNumber) && input.valueAsNumber > 0) {
      updateFloorSlabThickness(floorId, input.valueAsNumber);
    } else if (event.type === 'blur') {
      input.value = String(entries.find(entry => entry.floor.id === floorId)?.floor.slabThickness ?? 5);
    }
  }
</script>

<section aria-label={$t('floors.title')} class="space-y-3 border-t border-gray-200 dark:border-gray-700 pt-4">
  <h3 class="text-sm font-semibold text-gray-800 dark:text-gray-100">{$t('floors.title')}</h3>
  <p id="floor-elevation-help" class="text-xs text-gray-500 dark:text-gray-400">
    {$t('floors.help')}
  </p>
  <!-- Side view: what storey height, elevation and slab mean (#27). -->
  <svg viewBox="0 0 220 96" class="w-full max-w-xs text-gray-500 dark:text-gray-400" role="img" aria-label={$t('floors.sketch')}>
    <line x1="10" y1="80" x2="210" y2="80" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 3" />
    <text x="12" y="93" font-size="9" fill="currentColor">{$t('floors.sketchGround')}</text>
    <rect x="40" y="62" width="120" height="6" fill="currentColor" opacity="0.35" />
    <rect x="40" y="18" width="8" height="44" fill="currentColor" opacity="0.6" />
    <rect x="152" y="18" width="8" height="44" fill="currentColor" opacity="0.6" />
    <rect x="40" y="12" width="120" height="6" fill="currentColor" opacity="0.35" />
    <line x1="172" y1="62" x2="172" y2="18" stroke="currentColor" marker-start="url(#floor-arrow)" marker-end="url(#floor-arrow)" />
    <text x="176" y="43" font-size="9" fill="currentColor">{$t('floors.sketchHeight')}</text>
    <line x1="24" y1="80" x2="24" y2="62" stroke="currentColor" marker-start="url(#floor-arrow)" marker-end="url(#floor-arrow)" />
    <text x="2" y="58" font-size="9" fill="currentColor">{$t('floors.sketchElevation')}</text>
    <defs><marker id="floor-arrow" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L6 3 L0 6 z" fill="currentColor" /></marker></defs>
  </svg>
  {#each entries as { floor, level, elevation } (floor.id)}
    <div class="space-y-1">
      <label class="block text-sm text-gray-700 dark:text-gray-300">
        {$t('floors.wallHeight', { name: floor.name })}
        <input type="number" min="1" step="any" value={floor.wallHeight ?? DEFAULT_WALL_HEIGHT}
          oninput={(event) => editWallHeight(event, floor.id)} onblur={(event) => editWallHeight(event, floor.id)}
          class="mt-1 w-full rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-gray-100" />
      </label>
      <p class="text-xs text-gray-500 dark:text-gray-400">{$t('floors.wallHeightHelp')}</p>
      <button type="button"
        aria-label={$t('floors.applyWallHeight', { name: floor.name })}
        onclick={() => updateFloorWallHeight(floor.id, floor.wallHeight, true)}
        class="text-xs text-blue-700 dark:text-blue-300 underline">
        {$t('floors.applyWallHeightShort')}
      </button>
      <label class="block text-sm text-gray-700 dark:text-gray-300">
        {$t('floors.elevation', { name: floor.name })}
        <input type="number" step="any" value={elevation} aria-describedby="floor-elevation-help"
          oninput={(event) => editElevation(event, floor.id)} onblur={(event) => editElevation(event, floor.id)}
          class="mt-1 w-full rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-gray-100" />
      </label>
      <button type="button" disabled={floor.elevation === undefined}
        aria-label={$t('floors.resetElevation', { name: floor.name })}
        onclick={() => updateFloorElevation(floor.id)}
        class="text-xs text-blue-700 dark:text-blue-300 underline disabled:text-gray-400 disabled:no-underline">
        {$t('floors.default', { value: defaultFloorElevation(activeBuildingFloors($currentProject), floor.id) })}
      </button>
      <label class="block text-sm text-gray-700 dark:text-gray-300">
        {$t('floors.thickness', { name: floor.name })}
        <input type="number" min="0.01" step="any" value={floor.slabThickness ?? 5}
          oninput={(event) => editThickness(event, floor.id)} onblur={(event) => editThickness(event, floor.id)}
          class="mt-1 w-full rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-gray-100" />
      </label>
      <label class="block text-sm text-gray-700 dark:text-gray-300">
        {$t('floors.slabMaterial', { name: floor.name })}
        <select value={floor.slabMaterial ?? ''}
          onchange={(event) => { const value = event.currentTarget.value; updateFloorSlabMaterial(floor.id, value === '' ? undefined : value as SlabMaterial); }}
          class="mt-1 w-full rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-gray-100">
          <option value="">{$t('wallProperties.builtOfUnset')}</option>
          {#each SLAB_MATERIALS as material (material)}
            <option value={material}>{$t(`wallBuild.${material}`)}</option>
          {/each}
        </select>
      </label>
      <p class="text-xs text-gray-500 dark:text-gray-400">{$t('floors.slabHelp')}</p>
      <button type="button" disabled={floor.slabThickness === undefined}
        aria-label={$t('floors.resetThickness', { name: floor.name })}
        onclick={() => updateFloorSlabThickness(floor.id)}
        class="text-xs text-blue-700 dark:text-blue-300 underline disabled:text-gray-400 disabled:no-underline">
        {$t('floors.default', { value: 5 })}
      </button>
    </div>
  {/each}
</section>
