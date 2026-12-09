<script lang="ts">
  /** The look (#203) and the parts to switch on or off (#237) of a placed custom model. */
  import type { FurnitureItem } from '$lib/models/types';
  import { t } from '$lib/i18n';
  import { currentProject, updateFurniture } from '$lib/stores/project';
  import { hostCatalog, switchHostVariant } from '$lib/services/hostCatalog';
  import { modelLooks } from '$lib/utils/modelVariants';

  let { furniture }: { furniture: FurnitureItem } = $props();

  const model = $derived(furniture.customModelId
    ? $currentProject?.customModels?.find(m => m.id === furniture.customModelId) : undefined);
  const optionalParts = $derived(model?.optionalParts ?? []);
  const hostItem = $derived(model?.variant ? $hostCatalog.items.find(item => item.id === model!.variant!.group) : undefined);
  const looks = $derived(modelLooks($currentProject?.customModels, model?.id, hostItem?.variants));
  let lookError = $state('');
  async function onLook(key: string) {
    if (key === looks.current) return;
    const look = looks.looks.find(l => l.key === key);
    lookError = '';
    if (look?.modelId) updateFurniture(furniture.id, { customModelId: look.modelId });
    else if (hostItem) {
      try { await switchHostVariant(furniture.id, hostItem, key); }
      catch (error) { lookError = error instanceof Error ? error.message : String(error); }
    }
  }
  function onPart(node: string, on: boolean) {
    updateFurniture(furniture.id, { parts: { ...furniture.parts, [node]: on } });
  }
</script>

<!-- The look of a model that comes in several (closed, mirror or glass fronts) -->
{#if looks.looks.length}
  <div role="radiogroup" aria-label={$t('furnitureProperties.variant')}>
    <span class="block text-xs text-gray-500 mb-1">{$t('furnitureProperties.variant')}</span>
    <div class="flex flex-wrap gap-1 mb-1">
      {#each looks.looks as look (look.key)}
        <button
          type="button" role="radio" aria-checked={looks.current === look.key}
          class="px-2 py-0.5 text-xs rounded border {looks.current === look.key ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-gray-200 hover:border-gray-300'}"
          onclick={() => onLook(look.key)}
        >{look.name}</button>
      {/each}
    </div>
    {#if lookError}<span class="block text-[10px] text-red-600" role="alert">{lookError}</span>{/if}
  </div>
{/if}
<!-- Parts to switch on or off (a stool's backrest) -->
{#if optionalParts.length}
  <fieldset>
    <legend class="block text-xs text-gray-500 mb-1">{$t('furnitureProperties.parts')}</legend>
    {#each optionalParts as part (part.node)}
      {@const on = furniture.parts && Object.hasOwn(furniture.parts, part.node) ? furniture.parts[part.node] : part.on}
      <label class="flex items-center gap-2 text-sm mb-1">
        <input type="checkbox" role="switch" checked={on} onchange={(e) => onPart(part.node, (e.target as HTMLInputElement).checked)} />
        {part.name}
      </label>
    {/each}
  </fieldset>
{/if}
