<script lang="ts">
  /**
   * The living area of a room with sloped ceilings (#348), after WoFlV § 4: the floor under 2 m
   * clear height counts at half, under 1 m not at all. Shown below the room's area when the roof
   * slopes into it.
   */
  import { t } from '$lib/i18n';
  import type { Floor, Point } from '$lib/models/types';
  import { formatArea, projectSettings } from '$lib/stores/settings';
  import { slopedArea } from '$lib/utils/slopedCeilings';

  let { floor, polygon }: { floor: Floor; polygon: Point[] | null } = $props();
  const area = $derived(polygon ? slopedArea(floor, polygon) : null);
  const units = $derived($projectSettings.units);
</script>

{#if area}
  <div data-living-area>
    <span class="text-xs text-gray-500">{$t('roomProperties.livingArea')}</span>
    <p class="text-sm text-gray-700">{formatArea(area.living, units)}</p>
    <p class="text-xs text-gray-400">{$t('roomProperties.livingAreaHelp', { full: formatArea(area.full, units), half: formatArea(area.half, units), none: formatArea(area.none, units) })}</p>
  </div>
{/if}
