<script lang="ts">
  import { t, locale } from '$lib/i18n';
  import type { FurnitureItem } from '$lib/models/types';
  import { updateFurniture } from '$lib/stores/project';
  import { DRAIN_TARGETS } from '$lib/utils/gutters';
  import { furnitureName } from '$lib/i18n/furnitureNames';

  // Where a downpipe empties (#242): a rain barrel, a drain, a pond on the same floor, or the ground.
  let { item, furniture }: { item: FurnitureItem; furniture: FurnitureItem[] } = $props();
  const targets = $derived(furniture.filter(f => (DRAIN_TARGETS as readonly string[]).includes(f.catalogId)));
  const label = (f: FurnitureItem) => f.details?.note?.split('\n')[0] || furnitureName(f.catalogId, $locale);
</script>

<label class="block" data-testid="downpipe-drains-to">
  <span class="text-xs text-gray-500">{$t('downpipe.drainsTo')}</span>
  <select value={item.drainsTo ?? ''} onchange={e => updateFurniture(item.id, { drainsTo: (e.target as HTMLSelectElement).value || undefined })}
    class="w-full px-2 py-1 border border-gray-200 rounded text-sm">
    <option value="">{$t('downpipe.ground')}</option>
    {#each targets as target, i (target.id)}<option value={target.id}>{label(target)} {targets.length > 1 ? i + 1 : ''}</option>{/each}
  </select>
  <span class="block mt-1 text-xs text-gray-500">{$t('downpipe.hint')}</span>
</label>
