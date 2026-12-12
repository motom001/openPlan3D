<script lang="ts">
  /**
   * Where you are, read left to right (#335, #347): Plot › Building › Floor, then the layers shown.
   * Each step opens the menu of what it holds: the plot switches and adds buildings, the building
   * holds its floors table and roof, the floor its own actions. While the plot is edited, the
   * building and floor steps are left out. Phones reach the same in the top bar's overflow menu.
   *
   * Kept apart from TopBar.svelte so the top bar's upstream layout and this fork's plot levels
   * change in different files (idea for laanlabs: one component per breadcrumb step).
   */
  import { t } from '$lib/i18n';
  import { currentProject } from '$lib/stores/project';
  import { onSite } from '$lib/utils/buildings';
  import SiteCrumb from './SiteCrumb.svelte';
  import BuildingMenu from './BuildingMenu.svelte';
  import FloorMenu from './FloorMenu.svelte';
  import LayersMenu from './LayersMenu.svelte';

  const site = $derived(onSite($currentProject));
</script>

{#snippet step()}<span class="text-white/40 text-sm" aria-hidden="true">›</span>{/snippet}

<nav aria-label={$t('crumbs.label')} class="flex min-w-0 items-center gap-0.5" data-plan-breadcrumb>
  <SiteCrumb />
  {#if !site}
    {@render step()}
    <BuildingMenu />
    {@render step()}
    <FloorMenu />
  {/if}
</nav>
<div class="h-5 w-px bg-white/20 mx-0.5"></div>
<LayersMenu />
