<script lang="ts">
  // The selected roof (#348): the building's roof, or a part roof (#342), edited like any element.
  import { t } from '$lib/i18n';
  import { currentProject } from '$lib/stores/project';
  import { selectedRoof } from '$lib/stores/roofs';
  import { partRoofRooms } from '$lib/utils/partRoofs';
  import RoofFields from '../../roof/RoofFields.svelte';
  import PartRoofFields from '../../roof/PartRoofFields.svelte';

  const floor = $derived($currentProject?.floors.find(f => f.id === $selectedRoof?.floorId));
  const part = $derived(floor && $selectedRoof?.roomId ? partRoofRooms($currentProject!.floors, floor).find(r => r.roomId === $selectedRoof!.roomId) : undefined);
</script>

{#if floor}
  <h3 class="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2" data-roof-properties>
    <span class="w-6 h-6 bg-gray-200 rounded flex items-center justify-center text-xs" aria-hidden="true">⌂</span>
    {part ? $t('roof.partOf', { room: part.roomName || $t('roof.partRoom'), floor: floor.name }) : $t('roof.title')}
  </h3>
  <div class="grid grid-cols-2 gap-3">
    {#if part}
      <PartRoofFields floorId={floor.id} roomId={part.roomId} roof={part.roof} />
    {:else}
      <p class="col-span-2 text-xs text-gray-500">{$t('roof.hint', { floor: floor.name })}</p>
      <RoofFields {floor} />
    {/if}
  </div>
{/if}
