<script lang="ts">
  /**
   * Under the line tool (#340): what the next line is, as buttons in its colour, and where it runs.
   * The bar over the plan repeats the choice; both change the same stores.
   */
  import { t, type TranslationKey } from '$lib/i18n';
  import { serviceLineKind } from '$lib/stores/project';
  import { chooseServiceLine, serviceLineMedium, serviceLineRun } from '$lib/stores/serviceLineDrawing';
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
  <div role="group" aria-label={$t('serviceLines.run')} class="flex flex-wrap gap-1">
    {#each SERVICE_LINE_RUNS as run (run)}
      <button class="rounded-full border px-2 py-0.5 text-xs {$serviceLineRun === run ? 'border-blue-400 bg-blue-50 text-slate-800' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}"
        aria-pressed={$serviceLineRun === run} data-line-run={run} onclick={() => serviceLineRun.set(run)}>{$t(`serviceLines.run.${run}` as TranslationKey)}</button>
    {/each}
  </div>
</div>
