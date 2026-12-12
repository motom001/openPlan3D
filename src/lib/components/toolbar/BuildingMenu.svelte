<script lang="ts">
  /**
   * The building, the second step of the breadcrumb (#335): its name opens what concerns the whole
   * building, its floors (table), roof, links and removal. Buildings are switched and added in the
   * plot menu, one step to the left; a plan of one building shows it as "Main building".
   * Locked buildings show why, and can be unlocked here.
   */
  import { onMount } from 'svelte';
  import RoofDialog from './RoofDialog.svelte';
  import { roofDialogFocus } from '$lib/stores/roofs';
  import FloorsDialog from './FloorsDialog.svelte';
  import { t } from '$lib/i18n';
  import { focusInlineEditor } from '$lib/utils/inlineEditorFocus';
  import { MAX_FLOOR_NAME_LENGTH } from '$lib/utils/floors';
  import { currentProject } from '$lib/stores/project';
  import { activeBuilding } from '$lib/utils/buildings';
  import { renameBuilding, removeBuilding, linkBuilding, unlockBuilding } from '$lib/stores/buildings';

  const buildings = $derived(($currentProject?.buildings ?? []).map(b => ({ id: b.id, name: b.name, locked: b.locked === true })));
  const active = $derived(activeBuilding($currentProject));
  const label = $derived(active?.name ?? $t('buildings.firstName'));
  let roofOpen = $state(false);
  // A press on a part roof in the plan opens the roof dialog there (#342).
  $effect(() => { if ($roofDialogFocus) roofOpen = true; });
  let floorsOpen = $state(false);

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
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape' && open && !renaming) open = false; };
    document.addEventListener('click', outside, true);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('click', outside, true);
      document.removeEventListener('keydown', escape, true);
    };
  });

  const item = 'w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left disabled:opacity-40';
  // Buildings the host handed over locked: the reason and a way to unlock them, in the same menu.
  const lockedOnes = $derived(buildings.filter(b => b.locked));
</script>

<div class="relative flex min-w-0 items-center" bind:this={root} data-building-menu>
  <!-- The name says which building; the tooltip says what the menu holds. -->
  <button
    onclick={() => { open = !open; renaming = false; }}
    class="flex max-w-[10rem] max-2xl:max-w-[8rem] max-[1439px]:max-w-[6rem] max-2xl:pointer-coarse:max-w-[4rem] max-xl:max-w-[4.5rem] max-lg:max-w-[3rem] min-w-8 whitespace-nowrap items-center gap-1 rounded px-2 py-1 text-xs transition-colors {open ? 'bg-white/20 text-white' : 'text-white/80 hover:text-white hover:bg-white/10'}"
    title={$t('buildings.options')}
    aria-expanded={open}
    aria-haspopup="true"
    data-building-crumb
  >
    <span class="truncate">{label}</span>
    <svg class="shrink-0" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
  </button>
  {#if open}
    <div data-popup="menu" class="absolute left-0 top-full mt-1 bg-white rounded-lg shadow-lg border border-gray-200 py-1 w-60 z-50 max-h-[70vh] overflow-y-auto">
      <div class="px-3 pt-1 pb-1 text-xs text-gray-500 truncate">{label}</div>
      <!-- Storey height, elevation and slab of every floor (#27), and the one roof per building (#276). -->
      <button class={item} title={$t('floorsDialog.hint')} onclick={() => { floorsOpen = true; open = false; }}>{$t('floorsDialog.title')}…</button>
      <button class={item} data-roof disabled={active?.locked} onclick={() => { roofOpen = true; open = false; }}>{$t('roof.menu')}…</button>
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
      {#if active}
        <hr class="my-1 border-gray-100" />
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
          <button class={item} disabled={active.locked} onclick={() => { name = active?.name ?? ''; renaming = true; }}>{$t('buildings.rename')}</button>
        {/if}
      {/if}
      {#if lockedOnes.length}
        <hr class="my-1 border-gray-100" />
        <p class="px-3 py-1 text-xs text-gray-500" data-locked-reason>{$t('buildings.lockedReason')}</p>
        {#each lockedOnes as b (b.id)}
          <button class={item} data-unlock-building={b.id} onclick={() => { unlockBuilding(b.id); open = false; }}>{$t('buildings.unlock', { name: b.name })}</button>
        {/each}
      {/if}
      {#if active}
        <hr class="my-1 border-gray-100" />
        <button class="{item} text-red-700!" disabled={active.locked || buildings.length <= 1}
          onclick={() => { if (active) removeBuilding(active.id); open = false; }}>{$t('buildings.remove')}</button>
      {/if}
    </div>
  {/if}
</div>
<RoofDialog bind:open={roofOpen} />
<FloorsDialog bind:open={floorsOpen} />
