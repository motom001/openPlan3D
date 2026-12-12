<script lang="ts">
  /**
   * Under the line tool (#340): what the next line is, as buttons in its colour, and where it runs.
   * The bar over the plan repeats the choice; both change the same stores.
   */
  import { t, type TranslationKey } from '$lib/i18n';
  import { serviceLineKind } from '$lib/stores/project';
  import { chooseServiceLine, serviceLineMedium, serviceLineRun } from '$lib/stores/serviceLineDrawing';
  import { placingRiser } from '$lib/stores/risers';
  import { MORE_SERVICE_LINE_CHOICES, SERVICE_LINE_CHOICES, SERVICE_LINE_RUNS, serviceLineChoiceId, serviceLineChoiceKey, serviceLineColor, type ServiceLineChoice } from '$lib/utils/serviceLines';

  const current = $derived(serviceLineChoiceId({ kind: $serviceLineKind, medium: $serviceLineMedium }));
  const rare = $derived(MORE_SERVICE_LINE_CHOICES.some(c => c.id === current));
  const chip = 'flex items-center gap-1.5 rounded-lg border-2 px-1.5 py-1.5 text-xs font-medium text-left min-w-0';
</script>

{#snippet option(c: ServiceLineChoice)}
  <button class="{chip} {current === c.id ? 'border-blue-400 bg-blue-50 text-slate-800' : 'border-gray-100 text-gray-600 hover:border-gray-200'}"
    aria-pressed={current === c.id} data-line-choice={c.id} onclick={() => chooseServiceLine(c)}>
    <span class="w-3 h-3 shrink-0 rounded-full" style="background: {serviceLineColor(c)}" aria-hidden="true"></span>
    <span class="truncate">{$t(serviceLineChoiceKey(c) as TranslationKey)}</span>
  </button>
{/snippet}

<div class="pb-2 space-y-2" data-line-choices>
  <div role="group" aria-label={$t('serviceLines.kind')} class="grid grid-cols-2 gap-1.5">
    {#each SERVICE_LINE_CHOICES as c (c.id)}{@render option(c)}{/each}
  </div>
  <details open={rare} class="text-xs">
    <summary class="cursor-pointer text-gray-500 px-1">{$t('serviceLines.more')}</summary>
    <div class="grid grid-cols-2 gap-1.5 pt-1.5">
      {#each MORE_SERVICE_LINE_CHOICES as c (c.id)}{@render option(c)}{/each}
    </div>
  </details>
  <!-- A riser runs straight up through the floors (#340): one click on the plan sets it. -->
  <button class="w-full flex items-center gap-2 rounded-lg border-2 px-2 py-1.5 text-xs text-left {$placingRiser ? 'border-blue-400 bg-blue-50 text-slate-800' : 'border-gray-100 text-gray-600 hover:border-gray-200'}"
    aria-pressed={$placingRiser} data-place-riser onclick={() => placingRiser.update(on => !on)}>
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="21" x2="12" y2="3"/><path d="M8 7l4-4 4 4"/><circle cx="12" cy="17" r="3"/></svg>
    <span class="min-w-0"><span class="block font-medium">{$t('risers.place')}</span><span class="block text-gray-400">{$t('risers.placeHelp')}</span></span>
  </button>
  <div role="group" aria-label={$t('serviceLines.run')} class="flex flex-wrap gap-1">
    {#each SERVICE_LINE_RUNS as run (run)}
      <button class="rounded-full border px-2 py-0.5 text-xs {$serviceLineRun === run ? 'border-blue-400 bg-blue-50 text-slate-800' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}"
        aria-pressed={$serviceLineRun === run} data-line-run={run} onclick={() => serviceLineRun.set(run)}>{$t(`serviceLines.run.${run}` as TranslationKey)}</button>
    {/each}
  </div>
</div>
