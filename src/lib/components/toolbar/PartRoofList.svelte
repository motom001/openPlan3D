<script lang="ts">
  /**
   * Part roofs in the roof dialog (#342): every part of a floor with nothing above, by room, with
   * its kind (flat by default), pitch, the side its water runs to and its overhang. Each change is
   * one undo step; "No roof" leaves the part open, "Flat" is the default again.
   */
  import { t } from '$lib/i18n';
  import { currentProject } from '$lib/stores/project';
  import { roofDialogFocus, setPartRoof } from '$lib/stores/roofs';
  import { sameBuildingFloors } from '$lib/utils/buildings';
  import { partRoofRooms, PART_ROOF_DEFAULT } from '$lib/utils/partRoofs';
  import { MAX_PITCH, newRoof, type Roof, type RoofShape } from '$lib/utils/roof';
  import { roofTerraceOver } from '$lib/stores/outdoorAreas';

  /** Called once a part was made a roof terrace (#337), so the dialog can close. */
  let { onterrace }: { onterrace?: () => void } = $props();

  const SHAPES: RoofShape[] = ['flat', 'shed', 'gable', 'hip'];
  const SIDES = ['top', 'bottom', 'left', 'right'] as const;

  const rows = $derived($currentProject
    ? [...sameBuildingFloors($currentProject.floors, $currentProject.activeFloorId)]
      .sort((a, b) => b.level - a.level)
      .flatMap(floor => partRoofRooms($currentProject!.floors, floor).map(r => ({ ...r, floorId: floor.id, floorName: floor.name, upperName: upperOf(floor)?.name ?? '' })))
    : []);

  function upperOf(floor: { id: string; level: number }) {
    return [...sameBuildingFloors($currentProject!.floors, floor.id)].filter(f => f.level > floor.level && f.walls.length > 0)
      .sort((a, b) => a.level - b.level)[0];
  }
  function chooseShape(floorId: string, roomId: string, roof: Roof | null, value: string) {
    if (!value) { setPartRoof(floorId, roomId, null); return; }
    const shape = value as RoofShape;
    if (shape === 'flat' && !roof?.fall) { setPartRoof(floorId, roomId, undefined); return; }
    const base = roof ?? PART_ROOF_DEFAULT;
    setPartRoof(floorId, roomId, { ...newRoof(shape), overhang: base.overhang, ...(base.fall && (shape === 'flat' || shape === 'shed') ? { fall: base.fall } : {}), shape });
  }
  function change(floorId: string, roomId: string, roof: Roof, next: Partial<Roof>) {
    const merged: Roof = { ...roof, ...next };
    if (next.fall === undefined && 'fall' in next) delete merged.fall;
    setPartRoof(floorId, roomId, merged);
  }
  const number = (value: string, min: number, max: number) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : undefined;
  };
  // The part pressed in the plan comes into view.
  function focused(node: HTMLElement, key: string) {
    const check = (k: string) => { if ($roofDialogFocus && `${$roofDialogFocus.floorId}:${$roofDialogFocus.roomId}` === k) node.scrollIntoView({ block: 'nearest' }); };
    check(key);
    return { update: check };
  }

  const field = 'w-full rounded border border-gray-300 px-2 py-1 text-sm text-gray-800 dark:bg-gray-700 dark:text-gray-100';
  const label = 'block text-xs text-gray-500 dark:text-gray-400 mb-1';
</script>

{#if rows.length}
  <section class="col-span-2 border-t border-gray-200 dark:border-gray-700 pt-3" data-part-roofs>
    <h3 class="text-sm font-semibold text-gray-700 dark:text-gray-200">{$t('roof.parts')}</h3>
    <p class="text-xs text-gray-500 dark:text-gray-400 mb-2">{$t('roof.partsHint')}</p>
    {#each rows as row (`${row.floorId}:${row.roomId}`)}
      {@const key = `${row.floorId}:${row.roomId}`}
      {@const roof = row.roof}
      <fieldset class="grid grid-cols-2 gap-2 rounded border px-2 py-2 mb-2 {$roofDialogFocus && `${$roofDialogFocus.floorId}:${$roofDialogFocus.roomId}` === key ? 'border-amber-400 bg-amber-50 dark:bg-amber-900/20' : 'border-gray-200 dark:border-gray-700'}"
        data-part-roof={key} use:focused={key}>
        <legend class="px-1 text-xs font-medium text-gray-700 dark:text-gray-200">{$t('roof.partOf', { room: row.roomName || $t('roof.partRoom'), floor: row.floorName })}</legend>
        <label class="col-span-2"><span class={label}>{$t('roof.shape')}</span>
          <select class={field} value={roof?.shape ?? ''} onchange={(e) => chooseShape(row.floorId, row.roomId, roof, e.currentTarget.value)}>
            <option value="">{$t('roof.partNone')}</option>
            {#each SHAPES as shape (shape)}<option value={shape}>{$t(`roof.shapes.${shape}`)}</option>{/each}
          </select></label>
        {#if roof}
          {#if roof.shape !== 'flat'}
            <label><span class={label}>{$t('roof.pitch')}</span>
              <input class={field} type="number" min="0" max={MAX_PITCH} step="1" value={roof.pitch}
                onchange={(e) => { const pitch = number(e.currentTarget.value, 0, MAX_PITCH); if (pitch !== undefined) change(row.floorId, row.roomId, roof, { pitch }); }} /></label>
          {/if}
          {#if roof.shape === 'flat' || roof.shape === 'shed'}
            <label><span class={label}>{$t('roof.fall')}</span>
              <select class={field} value={roof.fall ?? ''} onchange={(e) => change(row.floorId, row.roomId, roof, { fall: (e.currentTarget.value || undefined) as Roof['fall'] })}>
                <option value="">{$t(roof.shape === 'flat' ? 'roof.fallNone' : 'roof.fallDefault')}</option>
                {#each SIDES as side (side)}<option value={side}>{$t(`roof.gutterSide.${side}`)}</option>{/each}
              </select></label>
          {/if}
          <label><span class={label}>{$t('roof.overhang')}</span>
            <input class={field} type="number" min="0" max="300" step="5" value={roof.overhang ?? PART_ROOF_DEFAULT.overhang}
              onchange={(e) => { const overhang = number(e.currentTarget.value, 0, 300); if (overhang !== undefined) change(row.floorId, row.roomId, roof, { overhang }); }} /></label>
        {/if}
        {#if !roof || roof.shape === 'flat'}
          <button type="button" data-roof-terrace class="col-span-2 text-left text-xs text-blue-600 hover:text-blue-800 underline"
            title={$t('roof.useAsTerraceHint', { floor: row.upperName })}
            onclick={() => { roofTerraceOver(row.floorId, row.roomId); onterrace?.(); }}>{$t('roof.useAsTerrace')}</button>
        {/if}
      </fieldset>
    {/each}
  </section>
{/if}
