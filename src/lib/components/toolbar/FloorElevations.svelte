<script lang="ts">
  /**
   * Every floor of the active building in one table (#27): a row per floor, top floor first, with its
   * room height, elevation (automatic unless entered), and its floor build-up and the ceiling below as two
   * buttons with a layer bar (#354). A click opens the layers beside the table; the ceiling thickness, what the
   * ceiling is built of and the floor insulation follow from them. Each field keeps its full name for screen readers.
   */
  import { locale, t } from '$lib/i18n';
  import { currentProject, updateFloorElevation, updateFloorSlabThickness, updateFloorWallHeight, DEFAULT_WALL_HEIGHT } from '$lib/stores/project';
  import type { BuildUpLayer } from '$lib/models/types';
  import { CEILING_DEPTH, defaultFloorElevation, floorElevations } from '$lib/utils/floors';
  import { activeBuildingFloors } from '$lib/utils/buildings';
  import { layerBar, partOf, sumOf } from '$lib/utils/buildUp';
  import BuildUpPanel from './BuildUpPanel.svelte';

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
  /** The floor and part whose layers are open beside the table. */
  let open = $state<{ floorId: string; part: BuildUpLayer['part'] } | null>(null);
  const openRow = $derived(open ? rows.findIndex(row => row.floor.id === open!.floorId) : -1);

  const num = (value: number) => value.toLocaleString($locale, { maximumFractionDigits: 2 });
  /** What a part's button says: the sum and the layers, or the old thickness while there are no layers. */
  function summary(floor: (typeof rows)[number]['floor'], part: BuildUpLayer['part']) {
    const layers = partOf(floor.buildUp, part);
    if (layers.length) return { sum: $t('buildUp.cm', { value: num(sumOf(layers)) }), text: layers.map(l => $t(`buildUpMaterial.${l.material}`)).join(', '), bar: layerBar(layers) };
    if (floor.buildUp?.length || part === 'floor') return { sum: $t('buildUp.notSet'), text: '', bar: layerBar([]) };
    return { sum: floor.slabThickness ? $t('buildUp.cm', { value: num(floor.slabThickness) }) : $t('buildUp.automatic', { value: String(CEILING_DEPTH) }), text: $t('buildUp.notSet'), bar: layerBar([]) };
  }

  const field = 'rounded-md border border-gray-300 dark:border-gray-600 px-2 py-1 text-sm bg-white dark:bg-gray-700 dark:text-gray-100';
  const short = `${field} w-20`;
  const reset = 'text-xs text-blue-700 dark:text-blue-300 underline';
</script>

<section aria-label={$t('floors.title')} class="space-y-3 border-t border-gray-200 dark:border-gray-700 pt-4">
  <h3 class="text-sm font-semibold text-gray-800 dark:text-gray-100">{$t('floors.title')}</h3>
  <p id="floor-elevation-help" class="text-xs text-gray-500 dark:text-gray-400">{$t('floors.help')}</p>
  <div class="flex flex-wrap items-start gap-4">
  <div class="overflow-x-auto min-w-0">
    <table class="text-sm text-gray-700 dark:text-gray-300 border-separate border-spacing-x-2 border-spacing-y-1">
      <thead>
        <tr class="text-left text-xs font-semibold text-gray-500 dark:text-gray-400 align-bottom">
          <th scope="col">{$t('floors.col.floor')}</th>
          <th scope="col">{$t('floors.col.roomHeight')}</th>
          <th scope="col">{$t('floors.col.elevation')}</th>
          <th scope="col">{$t('floors.col.slab')}</th>
          <th scope="col">{$t('floors.col.floorBuildUp')}</th>
          <th scope="col">{$t('floors.col.ceilingBuildUp')}</th>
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
              <!-- With layers, the thickness is their sum (#354) and is changed in the layers. -->
              <input type="number" min="0.01" step="any" value={floor.slabThickness ?? ''} readonly={!!floor.buildUp?.length} placeholder={String(CEILING_DEPTH)}
                aria-label={$t('floors.thickness', { name: floor.name })} aria-describedby="floor-slab-help"
                oninput={(event) => editThickness(event, floor.id)} onblur={(event) => editThickness(event, floor.id)} class="{short} read-only:opacity-60 read-only:cursor-default" />
              {#if floor.buildUp?.length}
                <span class="block text-xs text-gray-500 dark:text-gray-400">{$t('floors.fromLayers')}</span>
              {:else if floor.slabThickness === undefined}
                <span class="block text-xs text-gray-500 dark:text-gray-400">{$t('floors.auto')}</span>
              {:else}
                <button type="button" aria-label={$t('floors.resetThickness', { name: floor.name })}
                  onclick={() => updateFloorSlabThickness(floor.id)} class="block {reset}">
                  {$t('floors.backToAuto', { value: CEILING_DEPTH })}
                </button>
              {/if}
            </td>
            {#each ['floor', 'ceiling'] as const as part (part)}
              {@const info = summary(floor, part)}
              {@const on = open?.floorId === floor.id && open?.part === part}
              <td>
                <button type="button" onclick={() => { open = on ? null : { floorId: floor.id, part }; }} aria-expanded={on}
                  aria-label={$t(part === 'floor' ? 'floors.openFloorBuildUp' : 'floors.openCeilingBuildUp', { name: floor.name })}
                  data-build-up-button={part}
                  class="flex w-48 min-h-11 items-center gap-2 rounded-lg bg-white dark:bg-gray-700 px-2 py-1 text-left {on ? 'border-2 border-blue-600 ring-2 ring-blue-200' : 'border border-gray-300 dark:border-gray-600'}">
                  <span class="h-8 w-3.5 shrink-0 rounded-sm border border-gray-400" style="background: {info.bar}" aria-hidden="true"></span>
                  <span class="flex min-w-0 flex-col">
                    <span class="text-xs font-semibold text-gray-800 dark:text-gray-100">{info.sum}</span>
                    {#if info.text}<span class="truncate text-xs text-gray-500 dark:text-gray-400">{info.text}</span>{/if}
                  </span>
                </button>
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  {#if open && openRow >= 0}
    <BuildUpPanel floorId={rows[openRow].floor.id} name={rows[openRow].floor.name} below={rows[openRow + 1]?.floor.name ?? null}
      layers={rows[openRow].floor.buildUp ?? []} part={open.part} onclose={() => { open = null; }} />
  {/if}
  </div>
  <p id="floor-wall-height-help" class="text-xs text-gray-500 dark:text-gray-400">{$t('floors.wallHeightHelp')}</p>
  <p id="floor-slab-help" class="text-xs text-gray-500 dark:text-gray-400">{$t('floors.slabHelp')}</p>
  <p class="text-xs text-gray-500 dark:text-gray-400">{$t('floors.buildUpHelp')}</p>
</section>
