<script lang="ts">
  /**
   * The build-up of one floor (#354): a section to scale and the layers, top first, from the floor surface down
   * to the ceiling of the room below. The part the person clicked (floor or ceiling below) is framed; every layer
   * can be changed, moved within its part, removed, or replaced by a template.
   */
  import { locale, t } from '$lib/i18n';
  import { BUILD_UP_MATERIALS, type BuildUpLayer, type BuildUpMaterial } from '$lib/models/types';
  import { BUILD_UP_LOOK, BUILD_UP_TEMPLATES, buildUpTemplate, ordered, sumOf } from '$lib/utils/buildUp';
  import { setFloorBuildUp } from '$lib/stores/floorBuildUp';

  let { floorId, name, below, layers, part, onclose }: {
    floorId: string; name: string; below: string | null; layers: BuildUpLayer[]; part: BuildUpLayer['part']; onclose: () => void;
  } = $props();

  const list = $derived(ordered(layers));
  const total = $derived(sumOf(list));
  const num = (value: number) => value.toLocaleString($locale, { maximumFractionDigits: 2 });

  const put = (next: BuildUpLayer[]) => setFloorBuildUp(floorId, next);
  const change = (index: number, update: Partial<BuildUpLayer>) => put(list.map((l, i) => i === index ? { ...l, ...update } : l));
  function move(index: number, by: -1 | 1) {
    const other = index + by;
    if (other < 0 || other >= list.length || list[other].part !== list[index].part) return;
    const next = [...list]; [next[index], next[other]] = [next[other], next[index]]; put(next);
  }
  function add() {
    const material: BuildUpMaterial = part === 'floor' ? 'cement_screed' : 'plaster';
    put([...list, { material, thickness: BUILD_UP_LOOK[material].thickness, part }]);
  }
  function thickness(event: Event, index: number) {
    const input = event.currentTarget as HTMLInputElement, value = input.valueAsNumber;
    if (Number.isFinite(value) && value > 0) change(index, { thickness: value });
    else input.value = String(list[index]?.thickness ?? '');
  }

  const field = 'rounded-md border border-gray-300 dark:border-gray-600 px-1.5 py-1 text-xs bg-white dark:bg-gray-700 dark:text-gray-100';
  const small = 'w-7 h-7 shrink-0 rounded border border-gray-200 dark:border-gray-600 text-xs disabled:opacity-30';
</script>

<section aria-label={$t(part === 'floor' ? 'buildUp.floorTitle' : 'buildUp.ceilingTitle', { name })} data-build-up-panel
  class="w-[440px] max-w-full shrink-0 space-y-3 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
  <div class="flex items-start justify-between gap-2">
    <div>
      <p class="text-xs text-gray-500 dark:text-gray-400">{$t('buildUp.between', { above: name, below: below ?? $t('buildUp.ground') })}</p>
      <h3 class="text-base font-bold text-gray-800 dark:text-gray-100">{$t(part === 'floor' ? 'buildUp.floorTitle' : 'buildUp.ceilingTitle', { name })}</h3>
    </div>
    <button type="button" onclick={onclose} aria-label={$t('buildUp.close')} class="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 text-lg leading-none">✕</button>
  </div>

  <div class="flex gap-3 items-stretch">
    <div role="img" aria-label={$t('buildUp.section')} class="w-20 shrink-0 flex flex-col overflow-hidden rounded border border-gray-400" style="min-height: 60px">
      {#if !list.length}<span class="block flex-1" style="background: repeating-linear-gradient(135deg, #e5e7eb 0 3px, #f9fafb 3px 6px)"></span>{/if}
      {#each list as layer, i (i)}
        <span class="block shrink-0 border-b border-black/25" style="height: {Math.max(3, layer.thickness / (total || 1) * 200)}px; background: {BUILD_UP_LOOK[layer.material].color}; opacity: {layer.part === part ? 1 : 0.45}"></span>
      {/each}
    </div>
    <div class="flex flex-1 flex-col gap-1 text-xs text-gray-500 dark:text-gray-400">
      <span>{$t('buildUp.top', { name })}</span>
      <span class="flex-1"></span>
      <span>{below ? $t('buildUp.bottom', { name: below }) : $t('buildUp.bottomGround')}</span>
      <span class="text-sm font-semibold text-gray-800 dark:text-gray-100" data-build-up-total>{$t('buildUp.total', { value: num(total) })}</span>
    </div>
  </div>

  <ol class="space-y-1.5">
    {#each list as layer, i (i)}
      {@const own = layer.part === part}
      <li class="flex items-center gap-1.5 rounded-lg px-1.5 py-1 {own ? 'border-2 border-blue-600 bg-blue-50' : 'border border-gray-200 dark:border-gray-700'}" data-build-up-layer={layer.part}>
        <span class="w-3.5 h-3.5 shrink-0 rounded-sm border border-gray-400" style="background: {BUILD_UP_LOOK[layer.material].color}" aria-hidden="true"></span>
        <select value={layer.material} aria-label={$t('buildUp.material', { index: String(i + 1) })}
          onchange={(event) => change(i, { material: event.currentTarget.value as BuildUpMaterial })} class="{field} min-w-0 flex-1">
          {#each BUILD_UP_MATERIALS as material (material)}<option value={material}>{$t(`buildUpMaterial.${material}`)}</option>{/each}
        </select>
        <input type="number" min="0.01" step="any" value={layer.thickness} aria-label={$t('buildUp.thickness', { index: String(i + 1) })}
          onchange={(event) => thickness(event, i)} class="{field} w-16 text-right" />
        <span class="text-xs text-gray-500 dark:text-gray-400">cm</span>
        <button type="button" class={small} disabled={i === 0 || list[i - 1].part !== layer.part} onclick={() => move(i, -1)} aria-label={$t('buildUp.up', { index: String(i + 1) })}>↑</button>
        <button type="button" class={small} disabled={i === list.length - 1 || list[i + 1].part !== layer.part} onclick={() => move(i, 1)} aria-label={$t('buildUp.down', { index: String(i + 1) })}>↓</button>
        <button type="button" class="{small} text-red-700" onclick={() => put(list.filter((_, j) => j !== i))} aria-label={$t('buildUp.remove', { index: String(i + 1) })}>✕</button>
      </li>
    {/each}
  </ol>

  <div class="flex flex-wrap gap-2">
    <button type="button" onclick={add} class="min-h-8 rounded-md border border-dashed border-gray-400 px-3 text-xs text-gray-700 dark:text-gray-200">{$t('buildUp.add')}</button>
  </div>
  <div class="space-y-1">
    <p class="text-xs font-semibold text-gray-500 dark:text-gray-400">{$t('buildUp.templates')}</p>
    <div class="flex flex-wrap gap-1.5">
      {#each BUILD_UP_TEMPLATES as template (template)}
        <button type="button" onclick={() => put(buildUpTemplate(template))} data-build-up-template={template}
          class="min-h-8 rounded-full border border-gray-300 dark:border-gray-600 bg-gray-50 px-2.5 text-xs text-gray-700 dark:text-gray-200">{$t(`buildUpTemplate.${template}`)}</button>
      {/each}
    </div>
  </div>
  <p class="text-xs text-gray-500 dark:text-gray-400">{$t('buildUp.note')}</p>
</section>
