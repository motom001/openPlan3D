<script lang="ts">
  /** Garden areas in the plot menu (#243): add one per kind, name it, pick a watering zone's valve, remove it. */
  import { t, locale } from '$lib/i18n';
  import { currentProject } from '$lib/stores/project';
  import { siteFloor } from '$lib/utils/buildings';
  import { furnitureName } from '$lib/i18n/furnitureNames';
  import { addGardenArea, areaSquareMetres, gardenAreas, GARDEN_AREA_KINDS, removeGardenArea, updateGardenArea, type GardenAreaKind } from '$lib/utils/gardenAreas';

  const areas = $derived(gardenAreas($currentProject));
  // Anything placed on the plot can be the valve: a watering controller from a host's package, a valve box …
  const items = $derived(siteFloor($currentProject)?.furniture ?? []);
  const itemLabel = (id: string) => {
    const item = items.find(f => f.id === id);
    return item ? item.details?.note?.split('\n')[0] || furnitureName(item.catalogId, $locale) : id;
  };
  function add(kind: GardenAreaKind) {
    const count = areas.filter(a => a.kind === kind).length + 1;
    addGardenArea(kind, `${$t(`gardenArea.kind.${kind}`)} ${count}`);
  }
  const field = 'w-full rounded border border-gray-300 px-2 py-1 text-sm text-gray-800';
</script>

<div data-garden-areas>
  <div class="px-3 pt-1 pb-1 text-xs text-gray-500">{$t('gardenArea.title')}</div>
  <p class="px-3 pb-2 text-xs text-gray-500">{$t('gardenArea.hint')}</p>
  {#each areas as area (area.id)}
    <div class="mx-3 mb-2 rounded border border-gray-200 p-2 space-y-1" data-garden-area={area.id}>
      <div class="flex items-center gap-2">
        <input class={field} aria-label={$t('gardenArea.name')} value={area.name}
          onchange={(e) => updateGardenArea(area.id, { name: e.currentTarget.value.trim() })} />
        <span class="shrink-0 text-xs text-gray-500">{areaSquareMetres(area.points).toLocaleString($locale, { maximumFractionDigits: 1 })} m²</span>
        <button class="rounded px-1 text-gray-400 hover:text-red-700" aria-label={$t('gardenArea.remove', { name: area.name })} onclick={() => removeGardenArea(area.id)}>✕</button>
      </div>
      <select class={field} aria-label={$t('gardenArea.kind')} value={area.kind} onchange={(e) => updateGardenArea(area.id, { kind: e.currentTarget.value as GardenAreaKind })}>
        {#each GARDEN_AREA_KINDS as kind (kind)}<option value={kind}>{$t(`gardenArea.kind.${kind}`)}</option>{/each}
      </select>
      {#if area.kind === 'watering'}
        <select class={field} aria-label={$t('gardenArea.valve')} value={area.valveId ?? ''} onchange={(e) => updateGardenArea(area.id, { valveId: e.currentTarget.value || undefined })}>
          <option value="">{$t('gardenArea.noValve')}</option>
          {#each items as item (item.id)}<option value={item.id}>{itemLabel(item.id)}</option>{/each}
        </select>
      {/if}
    </div>
  {/each}
  <div class="flex flex-wrap gap-1 px-3 pb-2">
    {#each GARDEN_AREA_KINDS as kind (kind)}
      <button class="rounded border border-gray-200 px-2 py-1 text-xs text-gray-700 hover:bg-gray-100" data-add-garden-area={kind} onclick={() => add(kind)}>+ {$t(`gardenArea.kind.${kind}`)}</button>
    {/each}
  </div>
</div>
