<script lang="ts">
  /**
   * The menu of the plot's own level (#204), in place of the floor menu: start the boundary, the
   * ground's height points, and new buildings. Points are set by double-clicking bare ground on the
   * plan and dragged there; their heights are typed here, in metres above the plan's zero.
   */
  import { onMount } from 'svelte';
  import { t } from '$lib/i18n';
  import { currentProject } from '$lib/stores/project';
  import { addBuilding } from '$lib/stores/buildings';
  import { startBoundary } from '$lib/utils/boundaryEditing';
  import { BUILDING_TEMPLATES } from '$lib/utils/buildingTemplates';
  import { terrainPoints } from '$lib/utils/terrain';
  import { removeTerrainPoint, setTerrainHeight } from '$lib/utils/terrainEditing';
  import GardenAreasMenu from './GardenAreasMenu.svelte';
  import RainMenu from './RainMenu.svelte';

  const points = $derived(terrainPoints($currentProject));
  const noBoundary = $derived(($currentProject?.site?.boundary.length ?? 0) < 3);

  let open = $state(false);
  let root: HTMLDivElement | undefined = $state();

  onMount(() => {
    const outside = (e: MouseEvent) => { if (open && root && !root.contains(e.target as Node)) open = false; };
    document.addEventListener('click', outside, true);
    return () => document.removeEventListener('click', outside, true);
  });

  const item = 'w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left';
  const metres = (cm: number) => (cm / 100).toFixed(2);
</script>

<div class="relative flex items-center gap-1" bind:this={root} data-site-menu>
  {#if noBoundary}
    <!-- A plot without a boundary starts from a rectangle around everything; its corners are then dragged. -->
    <button class="rounded px-2 py-1 text-xs text-white/80 hover:bg-white/10 hover:text-white" data-start-boundary onclick={startBoundary}>{$t('site.startBoundary')}</button>
  {/if}
  <button
    onclick={() => { open = !open; }}
    class="p-1 rounded transition-colors {open ? 'bg-white/20 text-white' : 'text-white/70 hover:text-white hover:bg-white/10'}"
    title={$t('site.options')}
    aria-label={$t('site.options')}
    aria-expanded={open}
  >
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
  </button>
  {#if open}
    <div data-popup="menu" class="absolute left-0 top-full mt-1 bg-white rounded-lg shadow-lg border border-gray-200 py-1 w-72 z-50 max-h-[70vh] overflow-y-auto">
      <div class="px-3 pt-1 pb-1 text-xs text-gray-500">{$t('terrain.title')}</div>
      <p class="px-3 pb-2 text-xs text-gray-500">{$t('terrain.hint')}</p>
      {#each points as point, i (point.id)}
        <div class="flex items-center gap-2 px-3 py-1" data-terrain-point={point.id}>
          <label class="flex-1 text-sm text-gray-700" for="terrain-{point.id}">{$t('terrain.point', { number: i + 1 })}</label>
          <input id="terrain-{point.id}" type="number" step="0.05" class="w-20 rounded border border-gray-300 px-2 py-1 text-sm text-gray-800"
            value={metres(point.z)} onchange={(e) => setTerrainHeight(point.id, Number(e.currentTarget.value) * 100)} />
          <span class="text-xs text-gray-500">m</span>
          <button class="rounded px-1 text-gray-400 hover:text-red-700" aria-label={$t('terrain.remove', { number: i + 1 })}
            onclick={() => removeTerrainPoint(point.id)}>✕</button>
        </div>
      {/each}
      <hr class="my-1 border-gray-100" />
      <GardenAreasMenu />
      <RainMenu />
      <hr class="my-1 border-gray-100" />
      <div class="px-3 pt-1 pb-1 text-xs text-gray-500">{$t('buildings.add')}</div>
      {#each BUILDING_TEMPLATES as template (template)}
        <button class={item} data-add-building={template} onclick={() => { open = false; addBuilding(template === 'empty' ? $t('buildings.newName', { number: ($currentProject?.buildings?.length || 1) + 1 }) : $t(`buildingTemplates.${template}`), $t('buildings.firstName'), template); }}>{$t(`buildingTemplates.${template}`)}</button>
      {/each}
    </div>
  {/if}
</div>
