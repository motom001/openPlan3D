<script lang="ts">
  import { t } from '$lib/i18n';
  import type { Wall } from '$lib/models/types';
  import { activeFloor, updateWall } from '$lib/stores/project';
  import { projectSettings } from '$lib/stores/settings';
  import { followedWallHeight, followsRoomHeight } from '$lib/utils/roomHeights';

  /** Whether the wall follows the room height, and the way back to it once it has its own. */
  let { wall }: { wall: Wall } = $props();
  const imperial = $derived($projectSettings.units === 'imperial');
  const roomHeight = $derived($activeFloor ? followedWallHeight($activeFloor, wall.id) : undefined);
  // A following wall still off its room height (an older plan) is offered the way back too.
  const follows = $derived(followsRoomHeight(wall) && roomHeight !== undefined && Math.abs(wall.height - roomHeight) < 0.01);
  const shown = $derived(roomHeight === undefined ? '' : `${Math.round(roomHeight / (imperial ? 2.54 : 1) * 10) / 10} ${imperial ? 'in' : 'cm'}`);
</script>

{#if roomHeight !== undefined}
  {#if follows}
    <p class="text-xs text-gray-500" data-testid="wall-height-follows">{$t('wallProperties.followsRoomHeight', { height: shown })}</p>
  {:else}
    <div class="flex flex-wrap items-center gap-x-2 text-xs text-gray-500" data-testid="wall-height-own">
      <span>{$t('wallProperties.ownHeight')}</span>
      <button type="button" class="text-blue-600 hover:text-blue-800 underline"
        onclick={() => updateWall(wall.id, { ownHeight: undefined, height: roomHeight })}>
        {$t('wallProperties.followRoomHeight', { height: shown })}
      </button>
    </div>
  {/if}
{/if}
