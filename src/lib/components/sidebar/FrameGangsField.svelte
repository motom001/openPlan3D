<script lang="ts">
  import { t } from '$lib/i18n';
  import type { FurnitureItem } from '$lib/models/types';
  import { updateFurniture } from '$lib/stores/project';
  import { frameSize, gangsOf, MAX_GANGS } from '$lib/utils/frameGangs';

  /** How many sockets or switches sit in the piece's frame, side by side or upright (frameGangs.ts). */
  let { item }: { item: FurnitureItem } = $props();
  const gangs = $derived(gangsOf(item));

  function onCount(e: Event) {
    const value = Number((e.target as HTMLInputElement).value);
    if (Number.isFinite(value) && value >= 1 && value <= MAX_GANGS) updateFurniture(item.id, frameSize(item, value, gangs.upright));
  }

  function onUpright(e: Event) {
    updateFurniture(item.id, frameSize(item, gangs.count, (e.target as HTMLSelectElement).value === 'upright'));
  }
</script>

<div class="grid grid-cols-2 gap-2" data-testid="frame-gangs">
  <label class="block">
    <span class="text-xs text-gray-500">{$t('frameGangs.count')}</span>
    <input type="number" inputmode="numeric" min="1" max={MAX_GANGS} step="1" value={gangs.count} onchange={onCount}
      class="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
  </label>
  <label class="block">
    <span class="text-xs text-gray-500">{$t('frameGangs.direction')}</span>
    <select value={gangs.upright ? 'upright' : 'across'} onchange={onUpright} class="w-full px-2 py-1 border border-gray-200 rounded text-sm">
      <option value="across">{$t('frameGangs.across')}</option>
      <option value="upright">{$t('frameGangs.upright')}</option>
    </select>
  </label>
</div>
