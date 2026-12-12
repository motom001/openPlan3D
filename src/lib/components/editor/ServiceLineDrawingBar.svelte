<script lang="ts">
  /**
   * The bar over the plan while a line is drawn (#340): what is being drawn, large and in its
   * colour, where it runs, and the next step. The same choice as under the line tool in the sidebar.
   */
  import type { ServiceLineRun } from '$lib/models/types';
  import { t, type TranslationKey } from '$lib/i18n';
  import { serviceLineKind } from '$lib/stores/project';
  import { chooseServiceLine, serviceLineMedium, serviceLineRun } from '$lib/stores/serviceLineDrawing';
  import { ALL_SERVICE_LINE_CHOICES, SERVICE_LINE_RUNS, serviceLineChoice, serviceLineChoiceId, serviceLineChoiceKey, serviceLineColor } from '$lib/utils/serviceLines';

  let { started }: { started: boolean } = $props();
  const current = $derived({ kind: $serviceLineKind, medium: $serviceLineMedium });
</script>

<div class="absolute top-2 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 bg-white text-gray-700 pl-3 pr-3 py-1.5 rounded-full text-xs shadow border-2 max-w-[calc(100%-1rem)]"
  style="border-color: {serviceLineColor(current)}" data-line-bar>
  <span class="w-4 h-4 shrink-0 rounded-full" style="background: {serviceLineColor(current)}" aria-hidden="true"></span>
  <select class="bg-transparent text-sm font-semibold text-gray-900 min-w-0" aria-label={$t('serviceLines.kind')} value={serviceLineChoiceId(current)}
    onchange={(ev) => { const c = serviceLineChoice((ev.currentTarget as HTMLSelectElement).value); if (c) chooseServiceLine(c); }}>
    {#each ALL_SERVICE_LINE_CHOICES as c (c.id)}<option value={c.id}>{$t(serviceLineChoiceKey(c) as TranslationKey)}</option>{/each}
  </select>
  <select class="bg-transparent text-sm min-w-0" aria-label={$t('serviceLines.run')} value={$serviceLineRun}
    onchange={(ev) => serviceLineRun.set((ev.currentTarget as HTMLSelectElement).value as ServiceLineRun)}>
    {#each SERVICE_LINE_RUNS as run (run)}<option value={run}>{$t(`serviceLines.run.${run}` as TranslationKey)}</option>{/each}
  </select>
  <span class="max-sm:hidden truncate">{$t(started ? 'serviceLines.hintNext' : 'serviceLines.hintStart')}</span>
</div>
