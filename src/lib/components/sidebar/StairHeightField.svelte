<script lang="ts">
  import { t } from '$lib/i18n';
  import type { Stair } from '$lib/models/types';
  import { currentProject, updateStair, beginUndoGroup, endUndoGroup } from '$lib/stores/project';
  import { projectSettings } from '$lib/stores/settings';
  import { MAX_STAIR_HEIGHT, MIN_STAIR_HEIGHT, customStairHeight, stairReachesFloor, stairRise, stairRises, suggestedRiserCount } from '$lib/utils/stairLevels';

  /** The selected stair, which is on the active floor. */
  let { stair }: { stair: Stair } = $props();

  const imperial = $derived($projectSettings.units === 'imperial');
  const unit = $derived(imperial ? 'in' : 'cm');
  // The same rounding as the panel's other dimension fields.
  const display = (cm: number) => imperial ? Math.round(cm / 2.54 * 10) / 10 : Math.round(cm * 1000) / 1000;
  const short = (cm: number) => `${Math.round((imperial ? cm / 2.54 : cm) * 10) / 10} ${unit}`;

  const floors = $derived($currentProject?.floors ?? []);
  const floorId = $derived($currentProject?.activeFloorId ?? '');
  const automatic = $derived(stairRise({ direction: stair.direction }, stairRises(floors, floorId)));
  const custom = $derived(customStairHeight(stair));
  const rise = $derived(custom ?? automatic);
  const automaticHint = $derived.by(() => {
    const down = stair.direction === 'down', length = short(automatic);
    if (stairReachesFloor(floors, floorId, stair.direction)) return $t(down ? 'stairProperties.heightAutoBelow' : 'stairProperties.heightAutoAbove', { length });
    return $t(down ? 'stairProperties.heightAutoNoBelow' : 'stairProperties.heightAutoNoAbove', { length });
  });

  const suggested = $derived(suggestedRiserCount(rise, stair.riserCount));

  /** Applies the suggested riser count as one undo step. */
  function useSuggested() {
    if (suggested === null) return;
    beginUndoGroup();
    updateStair(stair.id, { riserCount: suggested });
    endUndoGroup('Edit');
  }

  let outOfRange = $state(false);
  const inRange = (cm: number) => Math.min(MAX_STAIR_HEIGHT, Math.max(MIN_STAIR_HEIGHT, cm));

  /** A blank or out-of-range draft leaves the stair alone; blur restores the height in use. */
  function onHeight(e: Event) {
    const input = e.target as HTMLInputElement, typed = input.valueAsNumber;
    const cm = imperial ? typed * 2.54 : typed;
    // Inch limits are shown rounded, so accept the rounded limit itself.
    const valid = input.value.trim() !== '' && Number.isFinite(cm) && typed >= display(MIN_STAIR_HEIGHT) && typed <= display(MAX_STAIR_HEIGHT);
    outOfRange = input.value.trim() !== '' && !valid && e.type !== 'blur';
    // Leaving the automatic value as it is does not pin it.
    if (valid && typed !== display(rise)) updateStair(stair.id, { height: inRange(cm) });
    else if (!valid && e.type === 'blur') input.value = String(display(rise));
  }

  /** Its own undo step, however soon after typing a height. */
  function setAutomatic(on: boolean) {
    outOfRange = false;
    beginUndoGroup();
    updateStair(stair.id, { height: on ? undefined : inRange(automatic) });
    endUndoGroup('Edit');
  }
</script>

<div data-stair-height>
  <label class="block">
    <span class="text-xs text-gray-500">{$t('stairProperties.height')} ({unit})</span>
    <input type="number" value={display(rise)} min={display(MIN_STAIR_HEIGHT)} max={display(MAX_STAIR_HEIGHT)} step="any"
      oninput={onHeight} onblur={onHeight} aria-invalid={outOfRange} aria-describedby="stair-height-help"
      class="w-full px-2 py-1 border rounded text-sm {outOfRange ? 'border-red-400' : 'border-gray-200'}" />
  </label>
  <label class="mt-1 flex items-center gap-1.5 text-xs text-gray-600">
    <input type="checkbox" checked={custom === undefined} onchange={(e) => setAutomatic((e.target as HTMLInputElement).checked)} />
    {$t('stairProperties.heightAutomatic')}
  </label>
  <div id="stair-height-help" class="mt-1 space-y-0.5 text-xs text-gray-500">
    {#if outOfRange}
      <p class="text-red-600" role="alert">{$t('stairProperties.heightRange', { min: short(MIN_STAIR_HEIGHT), max: short(MAX_STAIR_HEIGHT) })}</p>
    {/if}
    <p data-stair-height-automatic>{automaticHint}</p>
    <p data-stair-riser-height>{$t('stairProperties.riserHeight', { length: short(rise / Math.max(1, stair.riserCount)), count: stair.riserCount })}</p>
    {#if suggested !== null}
      <div data-stair-riser-hint class="rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-amber-800" role="status">
        <p>{$t('stairProperties.riserUnusual')}</p>
        <button type="button" onclick={useSuggested} class="mt-1 rounded border border-amber-400 bg-white px-2 py-0.5 text-amber-900 hover:bg-amber-100">
          {$t('stairProperties.riserSuggest', { count: suggested, length: short(rise / suggested) })}
        </button>
      </div>
    {/if}
  </div>
</div>
