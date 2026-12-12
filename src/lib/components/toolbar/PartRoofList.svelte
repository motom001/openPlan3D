<script lang="ts">
  /**
   * Part roofs in the roof dialog (#342): every part of a floor with nothing above, by room, with
   * its kind (flat by default), pitch, the side its water runs to and its overhang. Each change is
   * one undo step; "No roof" leaves the part open, "Flat" is the default again.
   */
  import { t } from '$lib/i18n';
  import { currentProject } from '$lib/stores/project';
  import { roofDialogFocus } from '$lib/stores/roofs';
  import { sameBuildingFloors } from '$lib/utils/buildings';
  import { partRoofRooms } from '$lib/utils/partRoofs';
  import PartRoofFields from '../roof/PartRoofFields.svelte';

  /** Called once a part was made a roof terrace (#337), so the dialog can close. */
  let { onterrace }: { onterrace?: () => void } = $props();

  const rows = $derived($currentProject
    ? [...sameBuildingFloors($currentProject.floors, $currentProject.activeFloorId)]
      .sort((a, b) => b.level - a.level)
      .flatMap(floor => partRoofRooms($currentProject!.floors, floor).map(r => ({ ...r, floorId: floor.id, floorName: floor.name, upperName: upperOf(floor)?.name ?? '' })))
    : []);

  function upperOf(floor: { id: string; level: number }) {
    return [...sameBuildingFloors($currentProject!.floors, floor.id)].filter(f => f.level > floor.level && f.walls.length > 0)
      .sort((a, b) => a.level - b.level)[0];
  }
  // The part pressed in the plan comes into view.
  function focused(node: HTMLElement, key: string) {
    const check = (k: string) => { if ($roofDialogFocus && `${$roofDialogFocus.floorId}:${$roofDialogFocus.roomId}` === k) node.scrollIntoView({ block: 'nearest' }); };
    check(key);
    return { update: check };
  }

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
        <PartRoofFields floorId={row.floorId} roomId={row.roomId} {roof} upperName={row.upperName} {onterrace} />
      </fieldset>
    {/each}
  </section>
{/if}
