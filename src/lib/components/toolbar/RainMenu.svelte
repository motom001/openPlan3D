<script lang="ts">
  /** „Let it rain“ in the plot menu (#244): pick a strength, read where the water ends up. */
  import { t, locale } from '$lib/i18n';
  import { currentProject } from '$lib/stores/project';
  import { rain, startRain, stopRain } from '$lib/stores/rain';
  import { RAIN_STRENGTHS, sideOfPlot, type RainStrength } from '$lib/utils/rainFlow';
  import { terrainPoints } from '$lib/utils/terrain';

  const strengths = Object.keys(RAIN_STRENGTHS) as RainStrength[];
  const enoughGround = $derived(terrainPoints($currentProject).length >= 3);
  const litres = (value: number) => Math.round(value).toLocaleString($locale);
  const top = $derived($rain?.sinks[0]);
  const where = $derived(top && $currentProject ? sideOfPlot($currentProject, top.at) : undefined);
</script>

<div data-rain>
  <div class="px-3 pt-1 pb-1 text-xs text-gray-500">{$t('rain.title')}</div>
  {#if !enoughGround}
    <p class="px-3 pb-2 text-xs text-gray-500">{$t('rain.noGround')}</p>
  {:else}
    <div class="flex flex-wrap gap-1 px-3 pb-2" role="group" aria-label={$t('rain.title')}>
      {#each strengths as strength (strength)}
        <button class="rounded border px-2 py-1 text-xs {$rain?.strength === strength ? 'border-blue-600 bg-blue-50 text-blue-800' : 'border-gray-200 text-gray-700 hover:bg-gray-100'}"
          aria-pressed={$rain?.strength === strength} data-rain-strength={strength}
          onclick={() => startRain(strength)}>{$t(`rain.${strength}`)} · {RAIN_STRENGTHS[strength]} mm/h</button>
      {/each}
      {#if $rain}<button class="rounded border border-gray-200 px-2 py-1 text-xs text-gray-700 hover:bg-gray-100" data-rain-stop onclick={stopRain}>{$t('rain.stop')}</button>{/if}
    </div>
    {#if $rain}
      <div class="px-3 pb-2 space-y-1 text-xs text-gray-700" data-rain-result aria-live="polite">
        {#if top && where}<p>{$t('rain.collects', { where: $t(`rain.where.${where}`), litres: litres(top.litres) })}</p>{/if}
        {#if $rain.leaves > 0}<p>{$t('rain.leaves', { litres: litres($rain.leaves) })}</p>{/if}
        {#each $rain.barrels as barrel (barrel.id)}
          {#if barrel.fullAfterMinutes !== undefined}<p>{$t('rain.barrel', { capacity: litres(barrel.capacity), minutes: barrel.fullAfterMinutes })}</p>{/if}
        {/each}
        <p class="text-gray-500">{$t('rain.hint')}</p>
      </div>
    {/if}
  {/if}
</div>
