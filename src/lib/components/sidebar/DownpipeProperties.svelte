<script lang="ts">
  import { t, locale } from '$lib/i18n';
  import type { FurnitureItem } from '$lib/models/types';
  import { updateFurniture } from '$lib/stores/project';
  import { DRAIN_TARGETS } from '$lib/utils/gutters';
  import { furnitureName } from '$lib/i18n/furnitureNames';
  import { DOWNPIPE_SIZES } from '$lib/utils/rainwater';

  // Where a downpipe empties (#242): a rain barrel, a drain, a pond on the same floor, or the ground.
  let { item, furniture }: { item: FurnitureItem; furniture: FurnitureItem[] } = $props();
  const targets = $derived(furniture.filter(f => (DRAIN_TARGETS as readonly string[]).includes(f.catalogId)));
  // Its outer diameter in mm (#343); the catalogue's 10 cm unless set.
  const diameter = $derived(Math.round((item.width ?? 10) * 10));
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

<label class="block mt-2" data-testid="downpipe-diameter">
  <span class="text-xs text-gray-500">{$t('downpipe.diameter')}</span>
  <select value={DOWNPIPE_SIZES.includes(diameter as never) ? diameter : ''} onchange={e => { const mm = Number((e.target as HTMLSelectElement).value); if (mm) updateFurniture(item.id, { width: mm / 10, depth: mm / 10 }); }}
    class="w-full px-2 py-1 border border-gray-200 rounded text-sm">
    {#if !DOWNPIPE_SIZES.includes(diameter as never)}<option value="">{diameter} mm</option>{/if}
    {#each DOWNPIPE_SIZES as mm (mm)}<option value={mm}>{mm} mm</option>{/each}
  </select>
</label>
