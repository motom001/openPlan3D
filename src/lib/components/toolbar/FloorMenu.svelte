<script lang="ts">
  /**
   * The floor, in one place (#189): a list to switch it, and one menu beside it to rename, add
   * above or below, set heights and remove. It sits top left after the plan's name, in 2D and 3D.
   * Phones reach the same actions in the top bar's overflow menu.
   */
  import { onMount } from 'svelte';
  import { t } from '$lib/i18n';
  import { focusInlineEditor } from '$lib/utils/inlineEditorFocus';
  import { MAX_FLOOR_NAME_LENGTH, orderedFloors } from '$lib/utils/floors';
  import { currentProject, addFloor, removeFloor, renameFloor, setActiveFloor, type FloorPosition, type FloorSeed } from '$lib/stores/project';
  import FloorsDialog from './FloorsDialog.svelte'; import RoofDialog from './RoofDialog.svelte';
  import BuildingMenu from './BuildingMenu.svelte';
  import { addBuilding, editSite } from '$lib/stores/buildings';
  import SiteMenu from './SiteMenu.svelte';
  import { BUILDING_TEMPLATES } from '$lib/utils/buildingTemplates';
  import { activeBuildingFloors, hasSeveralBuildings, onSite } from '$lib/utils/buildings';
  import { hostMarks } from '$lib/stores/hostMarks';
  import { alignActiveFloorToOutline } from '$lib/stores/project';

  // Plain copies: the store renames a floor in place, and a keyed list would keep the old name.
  const floors = $derived(orderedFloors(activeBuildingFloors($currentProject)).map(({ floor }) => ({ id: floor.id, name: floor.name })));
  const activeFloorId = $derived($currentProject?.activeFloorId ?? '');

  // The host's outline of the house on this floor (DomusVox), when the floor has walls to move into it.
  const outline = $derived.by(() => {
    const floor = $currentProject?.floors.find(f => f.id === activeFloorId);
    if (!floor?.walls.length) return null;
    return $hostMarks.marks.find(m => m.tone === 'frame' && m.closed && m.level === floor.level && m.id.startsWith('house'))
      ?? $hostMarks.marks.find(m => m.tone === 'frame' && m.closed && m.level === floor.level) ?? null;
  });

  let open = $state(false);
  let heightsOpen = $state(false); let roofOpen = $state(false);
  let renaming = $state(false);
  let name = $state('');
  let root: HTMLDivElement | undefined = $state();

  function add(seed: FloorSeed, position: FloorPosition) {
    addFloor(undefined, seed, position);
    open = false;
  }

  function startRename() {
    name = floors.find(f => f.id === activeFloorId)?.name ?? '';
    renaming = true;
  }

  /** Blank names are ignored by the store, so clearing the field and leaving it keeps the old name. */
  function commitRename() {
    if (!renaming) return;
    renaming = false;
    renameFloor(activeFloorId, name);
    open = false;
  }

  function renameKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
    else if (e.key === 'Escape') {
      // Cancel: restore the saved name so the blur's commit changes nothing; keep the Escape here.
      e.stopPropagation();
      name = floors.find(f => f.id === activeFloorId)?.name ?? name;
      (e.target as HTMLInputElement).blur();
    }
  }

  function remove() {
    if (floors.length > 1) removeFloor(activeFloorId);
    open = false;
  }

  onMount(() => {
    const outside = (e: MouseEvent) => { if (open && root && !root.contains(e.target as Node)) open = false; };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape' && open && !renaming) open = false; };
    document.addEventListener('click', outside, true);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('click', outside, true);
      document.removeEventListener('keydown', escape, true);
    };
  });

  const item = 'w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left';
  const seeds: { seed: FloorSeed; label: 'floorControls.exterior' | 'floorControls.all' | 'floorControls.empty'; note?: 'floorControls.footprint' | 'floorControls.partitions' }[] = [
    { seed: 'outer', label: 'floorControls.exterior', note: 'floorControls.footprint' },
    { seed: 'copy', label: 'floorControls.all', note: 'floorControls.partitions' },
    { seed: 'empty', label: 'floorControls.empty' },
  ];
</script>

<div class="relative flex items-center gap-1" bind:this={root} data-floor-menu>
  <!-- The buildings on the plot (#203), left of their floors; hidden while there is only one. -->
  <BuildingMenu />
  <!-- The plot has one level (#204): no floor list or floor menu while it is edited. -->
  {#if !onSite($currentProject)}
  <!-- The number of floors is written out inside the list, not as a cryptic "5F" beside it (#136). -->
  <select aria-label={$t('floorControls.current')} value={activeFloorId} onchange={(e) => setActiveFloor(e.currentTarget.value)}
    class="w-32 max-xl:w-24 max-lg:w-20 rounded bg-slate-700 px-2 py-1 text-xs text-white" title={$t('floorControls.switch')}>
    <optgroup label={$t(floors.length === 1 ? 'floorControls.countOne' : 'floorControls.count', { count: floors.length })}>
      {#each floors as fl (fl.id)}<option value={fl.id}>{fl.name}</option>{/each}
    </optgroup>
  </select>
  <button
    onclick={() => { open = !open; renaming = false; }}
    class="p-1 rounded transition-colors {open ? 'bg-white/20 text-white' : 'text-white/70 hover:text-white hover:bg-white/10'}"
    title={$t('floorControls.options')}
    aria-label={$t('floorControls.options')}
    aria-expanded={open}
  >
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
  </button>
  {#if open}
    <div data-popup="menu" class="absolute left-0 top-full mt-1 bg-white rounded-lg shadow-lg border border-gray-200 py-1 w-64 z-50 max-h-[70vh] overflow-y-auto">
      {#if renaming}
        <input
          use:focusInlineEditor={{ select: true }}
          type="text"
          maxlength={MAX_FLOOR_NAME_LENGTH}
          aria-label={$t('floorControls.name')}
          bind:value={name}
          onblur={commitRename}
          onkeydown={renameKeydown}
          class="mx-3 my-1 w-[calc(100%-1.5rem)] rounded border border-gray-300 px-2 py-1 text-sm text-gray-800 outline-none focus:border-blue-400"
        />
      {:else}
        <button class={item} onclick={startRename}>{$t('floorControls.rename')}</button>
      {/if}
      <hr class="my-1 border-gray-100" />
      <div class="px-3 pt-1 pb-1 text-xs text-gray-500">{$t('floorControls.top')}</div>
      {#each seeds as choice (choice.seed)}
        <button class={item} onclick={() => add(choice.seed, 'top')}>
          {$t(choice.label)} {#if choice.note}<span class="text-gray-400">{$t(choice.note)}</span>{/if}
        </button>
      {/each}
      <hr class="my-1 border-gray-100" />
      <div class="px-3 pt-1 pb-1 text-xs text-gray-500">{$t('floorControls.below')}</div>
      {#each seeds as choice (choice.seed)}
        <button class={item} aria-label={$t('floorControls.belowChoice', { action: $t('floorControls.below'), choice: $t(choice.label) })} onclick={() => add(choice.seed, 'below')}>
          {$t(choice.label)} {#if choice.note}<span class="text-gray-400">{$t(choice.note)}</span>{/if}
        </button>
      {/each}
      {#if outline}
        <hr class="my-1 border-gray-100" />
        <button class={item} title={$t('floorControls.alignOutlineHint')} data-align-outline onclick={() => { if (outline) alignActiveFloorToOutline(outline.points); open = false; }}>{$t('floorControls.alignOutline')}</button>
      {/if}
      <hr class="my-1 border-gray-100" />
      <!-- Storey height, elevation and slab of every floor (#27). -->
      <button class={item} title={$t('floorsDialog.hint')} onclick={() => { heightsOpen = true; open = false; }}>{$t('floorsDialog.title')}…</button>
      <!-- One roof per building, on its top floor (#276); with several buildings it is in the building menu. -->
      {#if !hasSeveralBuildings($currentProject)}<button class={item} data-roof onclick={() => { roofOpen = true; open = false; }}>{$t('roof.menu')}…</button>{/if}
      <hr class="my-1 border-gray-100" />
      <button class="{item} text-red-700! disabled:opacity-40" disabled={floors.length <= 1} onclick={remove}>{$t('floorControls.remove')}</button>
      <hr class="my-1 border-gray-100" />
      <button class={item} data-edit-site onclick={() => { open = false; editSite($t('site.label'), $t('buildings.firstName')); }}>{$t('site.edit')}</button>
      <div class="px-3 pt-1 pb-1 text-xs text-gray-500">{$t('buildings.add')}</div>
      {#each BUILDING_TEMPLATES as template (template)}
        <button class={item} data-add-building={template} onclick={() => { open = false; addBuilding(template === 'empty' ? $t('buildings.newName', { number: ($currentProject?.buildings?.length || 1) + 1 }) : $t(`buildingTemplates.${template}`), $t('buildings.firstName'), template); }}>{$t(`buildingTemplates.${template}`)}</button>
      {/each}
    </div>
  {/if}
  {:else}
    <!-- The plot's own level (#204): boundary, ground heights, new buildings. -->
    <SiteMenu />
  {/if}
</div>

<FloorsDialog bind:open={heightsOpen} /><RoofDialog bind:open={roofOpen} />
