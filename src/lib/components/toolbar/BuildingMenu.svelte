<script lang="ts">
  /**
   * The buildings on the plot (#203): a list to switch the building being edited, left of its floors,
   * and a menu to rename or remove it. Hidden while the plan is one building; "Add building" sits in
   * the floor menu. Locked buildings are listed but cannot be chosen.
   */
  import { onMount } from 'svelte';
  import RoofDialog from './RoofDialog.svelte';
  import { t } from '$lib/i18n';
  import { focusInlineEditor } from '$lib/utils/inlineEditorFocus';
  import { MAX_FLOOR_NAME_LENGTH } from '$lib/utils/floors';
  import { currentProject } from '$lib/stores/project';
  import { activeBuilding, activeKey, hasSeveralBuildings, onSite } from '$lib/utils/buildings';
  import { setActiveBuilding, renameBuilding, removeBuilding, linkBuilding, unlockBuilding } from '$lib/stores/buildings';

  const buildings = $derived(($currentProject?.buildings ?? []).map(b => ({ id: b.id, name: b.name, locked: b.locked === true })));
  // The plot comes first once it has a level of its own (#204).
  const site = $derived($currentProject?.site && $currentProject.floors.some(f => f.buildingId === $currentProject!.site!.id) ? $currentProject.site.id : undefined);
  const editingSite = $derived(onSite($currentProject));
  const shown = $derived(hasSeveralBuildings($currentProject));
  let roofOpen = $state(false);
  const active = $derived(activeBuilding($currentProject));

  // A link building (#204) joins two of the others; both choices together make the link.
  const others = $derived(buildings.filter(b => b.id !== active?.id));
  const activeEntry = $derived($currentProject?.buildings?.find(b => b.id === active?.id));
  let linkA = $state(''), linkB = $state('');
  $effect(() => { linkA = activeEntry?.links?.[0] ?? ''; linkB = activeEntry?.links?.[1] ?? ''; });
  function chooseLink() {
    if (!active) return;
    if (!linkA || !linkB) { if (activeEntry?.links) linkBuilding(active.id, undefined); return; }
    linkBuilding(active.id, [linkA, linkB]);
  }

  let open = $state(false);
  let renaming = $state(false);
  let name = $state('');
  let root: HTMLDivElement | undefined = $state();

  function commitRename() {
    if (!renaming || !active) return;
    renaming = false;
    renameBuilding(active.id, name);
    open = false;
  }

  function renameKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
    else if (e.key === 'Escape') {
      e.stopPropagation();
      name = active?.name ?? name;
      (e.target as HTMLInputElement).blur();
    }
  }

  onMount(() => {
    const outside = (e: MouseEvent) => { if (open && root && !root.contains(e.target as Node)) open = false; };
    document.addEventListener('click', outside, true);
    return () => document.removeEventListener('click', outside, true);
  });

  const item = 'w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left';
  // Buildings the host handed over locked: the reason and a way to unlock them, in the same menu.
  const lockedOnes = $derived(buildings.filter(b => b.locked));
</script>

{#if shown}
  <div class="relative flex items-center gap-1" bind:this={root} data-building-menu>
    <select aria-label={$t('buildings.current')} value={activeKey($currentProject)} onchange={(e) => setActiveBuilding(e.currentTarget.value)}
      class="w-32 max-xl:w-24 max-lg:w-20 rounded bg-slate-700 px-2 py-1 text-xs text-white" title={$t('buildings.switch')}>
      {#if site}<option value={site}>{$t('site.label')}</option>{/if}
      <optgroup label={$t('buildings.count', { count: buildings.length })}>
        {#each buildings as b (b.id)}
          <option value={b.id} disabled={b.locked && b.id !== active?.id}>{b.locked ? $t('buildings.locked', { name: b.name }) : b.name}</option>
        {/each}
      </optgroup>
    </select>
    {#if !editingSite}<button
      onclick={() => { open = !open; renaming = false; }}
      class="p-1 rounded transition-colors {open ? 'bg-white/20 text-white' : 'text-white/70 hover:text-white hover:bg-white/10'}"
      title={$t('buildings.options')}
      aria-label={$t('buildings.options')}
      aria-expanded={open}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
    </button>{/if}
    {#if open}
      <div data-popup="menu" class="absolute left-0 top-full mt-1 bg-white rounded-lg shadow-lg border border-gray-200 py-1 w-56 z-50">
        {#if renaming}
          <input
            use:focusInlineEditor={{ select: true }}
            type="text"
            maxlength={MAX_FLOOR_NAME_LENGTH}
            aria-label={$t('buildings.name')}
            bind:value={name}
            onblur={commitRename}
            onkeydown={renameKeydown}
            class="mx-3 my-1 w-[calc(100%-1.5rem)] rounded border border-gray-300 px-2 py-1 text-sm text-gray-800 outline-none focus:border-blue-400"
          />
        {:else}
          <button class={item} disabled={!active || active.locked} onclick={() => { name = active?.name ?? ''; renaming = true; }}>{$t('buildings.rename')}</button>
        {/if}
        {#if others.length >= 2}
          <div class="px-3 py-2 text-xs text-gray-500" data-building-links>
            <span id="building-links-label">{$t('buildings.links')}</span>
            {#each [0, 1] as side (side)}
              <select aria-labelledby="building-links-label" disabled={active?.locked}
                class="mt-1 w-full rounded border border-gray-300 px-2 py-1 text-sm text-gray-800"
                value={side === 0 ? linkA : linkB}
                onchange={(e) => { if (side === 0) linkA = e.currentTarget.value; else linkB = e.currentTarget.value; chooseLink(); }}>
                <option value="">{$t('buildings.linkNone')}</option>
                {#each others as b (b.id)}<option value={b.id}>{b.name}</option>{/each}
              </select>
            {/each}
          </div>
        {/if}
        <button class={item} data-roof disabled={!active || active.locked} onclick={() => { roofOpen = true; open = false; }}>{$t('roof.menu')}…</button>
        {#if lockedOnes.length}
          <hr class="my-1 border-gray-100" />
          <p class="px-3 py-1 text-xs text-gray-500" data-locked-reason>{$t('buildings.lockedReason')}</p>
          {#each lockedOnes as b (b.id)}
            <button class={item} data-unlock-building={b.id} onclick={() => { unlockBuilding(b.id); open = false; }}>{$t('buildings.unlock', { name: b.name })}</button>
          {/each}
        {/if}
        <hr class="my-1 border-gray-100" />
        <button class="{item} text-red-700! disabled:opacity-40" disabled={!active || active.locked || buildings.length <= 1}
          onclick={() => { if (active) removeBuilding(active.id); open = false; }}>{$t('buildings.remove')}</button>
      </div>
    {/if}
  </div>
{/if}
<RoofDialog bind:open={roofOpen} />
