<script lang="ts">
  /**
   * Every floor of the active building in one table (#27): a row per floor, top floor first, with its
   * room height, elevation (automatic unless entered), ceiling thickness and what the ceiling is built of,
   * and the insulation in its floor and ceiling. Each field keeps its full name for screen readers.
   */
  import { t } from '$lib/i18n';
  import { currentProject, updateFloorElevation, updateFloorSlabMaterial, updateFloorSlabThickness, updateFloorWallHeight, DEFAULT_WALL_HEIGHT } from '$lib/stores/project';
  import { INSULATION_MATERIALS, SLAB_MATERIALS, type InsulationMaterial, type SlabMaterial } from '$lib/models/types';
  import { CEILING_DEPTH, defaultFloorElevation, floorElevations } from '$lib/utils/floors';
  import { activeBuildingFloors } from '$lib/utils/buildings';
  import { updateFloorInsulation } from '$lib/stores/floorInsulation';

  // Floors are changed in place: read them again whenever the project is set, not when the array changes.
  const view = $derived.by(() => {
    const floors = [...activeBuildingFloors($currentProject)];
    return { floors, rows: [...floorElevations(floors)].reverse().map(row => ({ ...row, floor: { ...row.floor } })) };
  });
  const floors = $derived(view.floors);
  const rows = $derived(view.rows);

  const number = (input: HTMLInputElement) => input.value.trim() !== '' && Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : undefined;

  function editElevation(event: Event, floorId: string) {
    const input = event.currentTarget as HTMLInputElement, value = number(input);
    if (value !== undefined) updateFloorElevation(floorId, value);
    else if (event.type === 'blur') input.value = String(rows.find(row => row.floor.id === floorId)?.elevation ?? 0);
  }
  function editWallHeight(event: Event, floorId: string) {
    const input = event.currentTarget as HTMLInputElement, value = number(input);
    if (value !== undefined && value > 0) updateFloorWallHeight(floorId, value);
    else if (event.type === 'blur') input.value = String(rows.find(row => row.floor.id === floorId)?.floor.wallHeight ?? DEFAULT_WALL_HEIGHT);
  }
  function editThickness(event: Event, floorId: string) {
    const input = event.currentTarget as HTMLInputElement, value = number(input);
    if (value !== undefined && value > 0) updateFloorSlabThickness(floorId, value);
    else if (event.type === 'blur') {
      // Emptied: back to automatic.
      if (input.value.trim() === '') updateFloorSlabThickness(floorId);
      input.value = String(rows.find(row => row.floor.id === floorId)?.floor.slabThickness ?? '');
    }
  }
  function editInsulationThickness(event: Event, floorId: string, side: 'floor' | 'ceiling') {
    const input = event.currentTarget as HTMLInputElement, value = number(input);
    if (value !== undefined && value > 0) updateFloorInsulation(floorId, side, { thickness: value });
    else if (event.type === 'blur') {
      if (input.value.trim() === '') updateFloorInsulation(floorId, side, { thickness: undefined });
      const floor = rows.find(row => row.floor.id === floorId)?.floor;
      input.value = String((side === 'floor' ? floor?.floorInsulation : floor?.ceilingInsulation)?.thickness ?? '');
    }
  }

  const field = 'rounded-md border border-gray-300 dark:border-gray-600 px-2 py-1 text-sm bg-white dark:bg-gray-700 dark:text-gray-100';
  const short = `${field} w-20`;
  const reset = 'text-xs text-blue-700 dark:text-blue-300 underline';
</script>

<section aria-label={$t('floors.title')} class="space-y-3 border-t border-gray-200 dark:border-gray-700 pt-4">
  <h3 class="text-sm font-semibold text-gray-800 dark:text-gray-100">{$t('floors.title')}</h3>
  <p id="floor-elevation-help" class="text-xs text-gray-500 dark:text-gray-400">{$t('floors.help')}</p>
  <div class="overflow-x-auto">
    <table class="text-sm text-gray-700 dark:text-gray-300 border-separate border-spacing-x-2 border-spacing-y-1">
      <thead>
        <tr class="text-left text-xs font-semibold text-gray-500 dark:text-gray-400 align-bottom">
          <th scope="col">{$t('floors.col.floor')}</th>
          <th scope="col">{$t('floors.col.roomHeight')}</th>
          <th scope="col">{$t('floors.col.elevation')}</th>
          <th scope="col">{$t('floors.col.slab')}</th>
          <th scope="col">{$t('floors.col.slabMaterial')}</th>
          <th scope="col">{$t('floors.col.floorInsulation')}</th>
          <th scope="col">{$t('floors.col.ceilingInsulation')}</th>
        </tr>
      </thead>
      <tbody>
        {#each rows as { floor, elevation } (floor.id)}
          <tr class="align-top">
            <th scope="row" class="text-left font-medium text-gray-800 dark:text-gray-100 pt-1.5 whitespace-nowrap">{floor.name}</th>
            <td>
              <input type="number" min="1" step="any" value={floor.wallHeight ?? DEFAULT_WALL_HEIGHT}
                aria-label={$t('floors.wallHeight', { name: floor.name })} aria-describedby="floor-wall-height-help"
                oninput={(event) => editWallHeight(event, floor.id)} onblur={(event) => editWallHeight(event, floor.id)} class={short} />
              <button type="button" aria-label={$t('floors.applyWallHeight', { name: floor.name })} title={$t('floors.applyWallHeight', { name: floor.name })}
                onclick={() => updateFloorWallHeight(floor.id, floor.wallHeight, true)} class="block whitespace-nowrap {reset}">
                {$t('floors.applyWallHeightTiny')}
              </button>
            </td>
            <td>
              <input type="number" step="any" value={elevation}
                aria-label={$t('floors.elevation', { name: floor.name })} aria-describedby="floor-elevation-help"
                oninput={(event) => editElevation(event, floor.id)} onblur={(event) => editElevation(event, floor.id)}
                class="{short} {floor.elevation === undefined ? 'text-gray-500 dark:text-gray-400' : ''}" />
              {#if floor.elevation === undefined}
                <span class="block text-xs text-gray-500 dark:text-gray-400">{$t('floors.auto')}</span>
              {:else}
                <button type="button" aria-label={$t('floors.resetElevation', { name: floor.name })}
                  onclick={() => updateFloorElevation(floor.id)} class="block {reset}">
                  {$t('floors.backToAuto', { value: defaultFloorElevation(floors, floor.id) })}
                </button>
              {/if}
            </td>
            <td>
              <input type="number" min="0.01" step="any" value={floor.slabThickness ?? ''} placeholder={String(CEILING_DEPTH)}
                aria-label={$t('floors.thickness', { name: floor.name })} aria-describedby="floor-slab-help"
                oninput={(event) => editThickness(event, floor.id)} onblur={(event) => editThickness(event, floor.id)} class={short} />
              {#if floor.slabThickness === undefined}
                <span class="block text-xs text-gray-500 dark:text-gray-400">{$t('floors.auto')}</span>
              {:else}
                <button type="button" aria-label={$t('floors.resetThickness', { name: floor.name })}
                  onclick={() => updateFloorSlabThickness(floor.id)} class="block {reset}">
                  {$t('floors.backToAuto', { value: CEILING_DEPTH })}
                </button>
              {/if}
            </td>
            <td>
              <select value={floor.slabMaterial ?? ''} aria-label={$t('floors.slabMaterial', { name: floor.name })} aria-describedby="floor-slab-material-help"
                onchange={(event) => { const value = event.currentTarget.value; updateFloorSlabMaterial(floor.id, value === '' ? undefined : value as SlabMaterial); }}
                class={field}>
                <option value="">{$t('wallProperties.builtOfUnset')}</option>
                {#each SLAB_MATERIALS as material (material)}
                  <option value={material}>{$t(`wallBuild.${material}`)}</option>
                {/each}
              </select>
            </td>
            {#each [['floor', floor.floorInsulation], ['ceiling', floor.ceilingInsulation]] as const as [side, layer] (side)}
              <td class="whitespace-nowrap">
                <select value={layer?.material ?? ''} aria-label={$t(`floors.${side}InsulationMaterial`, { name: floor.name })}
                  onchange={(event) => { const value = event.currentTarget.value; updateFloorInsulation(floor.id, side, { material: value === '' ? undefined : value as InsulationMaterial }); }}
                  class={field}>
                  <option value="">–</option>
                  {#each INSULATION_MATERIALS as material (material)}
                    <option value={material}>{$t(`insulation.${material}`)}</option>
                  {/each}
                </select>
                <input type="number" min="0.01" step="any" value={layer?.thickness ?? ''} placeholder={$t('floors.cm')}
                  aria-label={$t(`floors.${side}InsulationThickness`, { name: floor.name })}
                  onchange={(event) => editInsulationThickness(event, floor.id, side)} onblur={(event) => editInsulationThickness(event, floor.id, side)}
                  class="{field} w-16" />
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <p id="floor-wall-height-help" class="text-xs text-gray-500 dark:text-gray-400">{$t('floors.wallHeightHelp')}</p>
  <p id="floor-slab-help" class="text-xs text-gray-500 dark:text-gray-400">{$t('floors.slabHelp')}</p>
  <p id="floor-slab-material-help" class="text-xs text-gray-500 dark:text-gray-400">{$t('floors.slabMaterialHelp')}</p>
</section>
