<script lang="ts">
  /**
   * The hint on an empty plan. A floor: start with walls (W). The plot's own level (#336): lay out
   * the plot, and no hint once it has a boundary or an area. Kept apart from FloorPlanCanvas.svelte so the
   * canvas and its words change in different files.
   */
  import { t } from '$lib/i18n';
  import { currentProject } from '$lib/stores/project';
  import { onSite } from '$lib/utils/buildings';
  import { gardenAreas } from '$lib/utils/gardenAreaModel';

  const site = $derived(onSite($currentProject));
  /** The plot is still bare: no boundary and no garden area yet. */
  const bare = $derived(($currentProject?.site?.boundary.length ?? 0) < 3 && !gardenAreas($currentProject).length);
  const [beforeKey, afterKey = ''] = $derived($t('canvasHints.draw').split('{key}'));
</script>

{#if !site || bare}
  <div class="absolute inset-0 flex items-center justify-center pointer-events-none" data-empty-plan-hint>
    <div class="text-center opacity-60">
      <div class="text-5xl mb-3" aria-hidden="true">{site ? '🌳' : '🏠'}</div>
      {#if site}
        <div class="text-sm font-medium text-gray-500">{$t('canvasHints.siteStart')}</div>
        <div class="text-xs text-gray-400 mt-1">{$t('canvasHints.siteSteps')}</div>
      {:else}
        <div class="text-sm font-medium text-gray-500">{$t('canvasHints.start')}</div>
        <div class="text-xs text-gray-400 mt-1">{beforeKey}<span class="font-mono bg-gray-100 px-1 rounded">W</span>{afterKey}</div>
      {/if}
    </div>
  </div>
{/if}
