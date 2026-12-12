<script lang="ts">
  /**
   * "Plot", the first step of the breadcrumb (#335): a click edits the plot as its level of its own
   * (#204); the arrow opens its menu. The menu is the one place to switch and add buildings, and,
   * while the plot is edited, holds its boundary, ground heights, garden areas and rain.
   */
  import { onMount } from 'svelte';
  import { t } from '$lib/i18n';
  import { currentProject } from '$lib/stores/project';
  import { addBuilding, editSite, setActiveBuilding } from '$lib/stores/buildings';
  import { startBoundary } from '$lib/utils/boundaryEditing';
  import { activeBuilding, onSite } from '$lib/utils/buildings';
  import { terrainPoints } from '$lib/utils/terrain';
  import { removeTerrainPoint, setTerrainHeight } from '$lib/utils/terrainEditing';
  import GardenAreasMenu from './GardenAreasMenu.svelte';
  import RainMenu from './RainMenu.svelte';

  const editing = $derived(onSite($currentProject));
  const points = $derived(terrainPoints($currentProject));
  const noBoundary = $derived(($currentProject?.site?.boundary.length ?? 0) < 3);
  // A plan of one building lists it by the name it gets once a second one is added.
  const buildings = $derived(($currentProject?.buildings?.length ? $currentProject.buildings : [{ id: '', name: $t('buildings.firstName'), locked: false }])
    .map(b => ({ id: b.id, name: b.name, locked: b.locked === true })));
  const activeId = $derived(editing ? undefined : activeBuilding($currentProject)?.id ?? '');

  let open = $state(false);
  let root: HTMLDivElement | undefined = $state();

  onMount(() => {
    const outside = (e: MouseEvent) => { if (open && root && !root.contains(e.target as Node)) open = false; };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape' && open) open = false; };
    document.addEventListener('click', outside, true);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('click', outside, true);
      document.removeEventListener('keydown', escape, true);
    };
  });

  function goToSite() {
    open = false;
    editSite($t('site.label'), $t('buildings.firstName'));
  }
  function pick(id: string) {
    open = false;
    if (id) setActiveBuilding(id);
  }
  function add() {
    open = false;
    addBuilding($t('buildings.newName', { number: ($currentProject?.buildings?.length || 1) + 1 }), $t('buildings.firstName'));
  }

  const item = 'w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left';
  const metres = (cm: number) => (cm / 100).toFixed(2);
</script>

<div class="relative flex items-center" bind:this={root} data-site-crumb>
  <button
    onclick={goToSite}
    class="flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-l px-2 py-1 text-xs transition-colors hover:bg-white/10 {editing ? 'font-semibold text-white' : 'text-white/70 hover:text-white'}"
    title={$t('site.goHint')}
    aria-current={editing ? 'location' : undefined}
    data-edit-site
  >
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20h18"/><path d="M5 20V9l4-3 4 3v11"/><path d="M15 20v-6h5v6"/></svg>
    <span class="sr-only min-[1800px]:not-sr-only">{$t('site.label')}</span>
  </button>
  <button
    onclick={() => { open = !open; }}
    class="rounded-r p-1 transition-colors {open ? 'bg-white/20 text-white' : 'text-white/70 hover:text-white hover:bg-white/10'}"
    title={$t('site.options')}
    aria-label={$t('site.options')}
    aria-expanded={open}
  >
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
  </button>
  {#if open}
    <div data-popup="menu" class="absolute left-0 top-full mt-1 bg-white rounded-lg shadow-lg border border-gray-200 py-1 w-72 z-50 max-h-[70vh] overflow-y-auto">
      <!-- Buildings are switched here only (#335): the building step of the breadcrumb has no list. -->
      <div class="px-3 pt-1 pb-1 text-xs text-gray-500" id="site-buildings-label">{$t('site.buildingsTitle')}</div>
      <div role="group" aria-labelledby="site-buildings-label" data-site-buildings>
        {#each buildings as b (b.id)}
          <button class="{item} flex items-center gap-2 disabled:opacity-40" aria-pressed={b.id === activeId}
            disabled={b.locked && b.id !== activeId} onclick={() => pick(b.id)} data-pick-building={b.id}>
            <span class="w-4 shrink-0 text-blue-600" aria-hidden="true">{b.id === activeId ? '✓' : ''}</span>
            <span class="truncate">{b.locked ? $t('buildings.locked', { name: b.name }) : b.name}</span>
          </button>
        {/each}
      </div>
      <button class="{item} pl-9 text-blue-700!" data-add-building="empty" onclick={add}>{$t('buildings.add')}</button>
      {#if editing}
        <hr class="my-1 border-gray-100" />
        {#if noBoundary}
          <!-- A plot without a boundary starts from a rectangle around everything; its corners are then dragged. -->
          <button class={item} data-start-boundary onclick={() => { open = false; startBoundary(); }}>{$t('site.startBoundary')}</button>
          <hr class="my-1 border-gray-100" />
        {/if}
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
      {/if}
    </div>
  {/if}
</div>
