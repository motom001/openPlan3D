<script lang="ts">
  /**
   * The small properties card of a selected line (#83), next to it on the plan. Kept out of
   * FloorPlanCanvas.svelte; the kind is chosen from the same list as the line tool's (#340).
   */
  import type { Floor, ServiceLine, ServiceLineRun } from '$lib/models/types';
  import { t, type TranslationKey } from '$lib/i18n';
  import { updateServiceLine, removeServiceLine } from '$lib/stores/project';
  import { formatLength } from '$lib/stores/settings';
  import { ALL_SERVICE_LINE_CHOICES, SERVICE_LINE_RUNS, defaultServiceLineHeight, serviceLineChoice, serviceLineChoiceId, serviceLineChoiceKey, serviceLineColor, serviceLineLength, toggleMark } from '$lib/utils/serviceLines';
  import ServiceLineConnection from './ServiceLineConnection.svelte';
  import ServiceLineRoute from './ServiceLineRoute.svelte';
  import RainLineFields from './RainLineFields.svelte';
  import { isRainLine } from '$lib/utils/rainwater';
  import { lineFaceRooms } from '$lib/utils/wallFaces';

  let { line, floor, units, at, onremove }: {
    line: ServiceLine; floor: Floor | null | undefined; units: Parameters<typeof formatLength>[1];
    at: { left: number; top: number }; onremove: () => void;
  } = $props();

  const faces = $derived(floor ? lineFaceRooms(line, floor) : null);
  function setChoice(id: string) {
    const c = serviceLineChoice(id);
    if (c) updateServiceLine(line.id, { kind: c.kind, medium: c.medium });
  }
  function setRun(run: ServiceLineRun) {
    updateServiceLine(line.id, { run, height: defaultServiceLineHeight(run, floor?.wallHeight ?? 280) });
  }
</script>

<div
  class="absolute z-40 w-64 bg-white rounded-lg shadow-lg border border-gray-200 p-2 text-xs text-gray-700 space-y-1.5"
  style="left: {at.left}px; top: {at.top}px;"
  role="dialog"
  aria-label={$t('serviceLines.properties')}
>
  <div class="flex items-center gap-2">
    <span class="w-3 h-3 rounded-full shrink-0" style="background: {serviceLineColor(line)}" aria-hidden="true"></span>
    <select class="flex-1 border border-gray-200 rounded px-1 py-0.5" aria-label={$t('serviceLines.kind')} value={serviceLineChoiceId(line)}
      onchange={(ev) => setChoice((ev.currentTarget as HTMLSelectElement).value)}>
      {#each ALL_SERVICE_LINE_CHOICES as c (c.id)}<option value={c.id}>{$t(serviceLineChoiceKey(c) as TranslationKey)}</option>{/each}
    </select>
    <button class="w-6 h-6 flex items-center justify-center rounded hover:bg-red-50 text-gray-400 hover:text-red-600" title={$t('contextMenu.delete')} aria-label={$t('contextMenu.delete')}
      onclick={() => { removeServiceLine(line.id); onremove(); }}>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6h14"/></svg>
    </button>
  </div>
  <label class="flex items-center gap-2">
    <span class="w-20 shrink-0">{$t('serviceLines.run')}</span>
    <select class="flex-1 border border-gray-200 rounded px-1 py-0.5" value={line.run ?? 'wall'}
      onchange={(ev) => setRun((ev.currentTarget as HTMLSelectElement).value as ServiceLineRun)}>
      {#each SERVICE_LINE_RUNS as run (run)}<option value={run}>{$t(`serviceLines.run.${run}` as TranslationKey)}</option>{/each}
    </select>
  </label>
  {#if (line.run ?? 'wall') === 'wall' && faces}
    <!-- Chased into one face of the wall, named by the room it faces (#341). -->
    <label class="flex items-center gap-2">
      <span class="w-20 shrink-0">{$t('serviceLines.side')}</span>
      <select class="flex-1 min-w-0 border border-gray-200 rounded px-1 py-0.5" value={line.side ?? ''} data-line-side
        onchange={(ev) => updateServiceLine(line.id, { side: ((ev.currentTarget as HTMLSelectElement).value || undefined) as ServiceLine['side'] })}>
        <option value="">{$t('serviceLines.sideMiddle')}</option>
        <option value="left">{$t('serviceLines.sideToward', { room: faces.left ?? $t('elevationView.outside') })}</option>
        <option value="right">{$t('serviceLines.sideToward', { room: faces.right ?? $t('elevationView.outside') })}</option>
        <option value="both">{$t('serviceLines.sideBoth')}</option>
      </select>
    </label>
  {/if}
  <label class="flex items-center gap-2">
    <span class="w-20 shrink-0">{$t('serviceLines.height')}</span>
    <input type="number" step="1" class="flex-1 min-w-0 border border-gray-200 rounded px-1 py-0.5" value={line.height}
      onchange={(ev) => { const v = Number((ev.currentTarget as HTMLInputElement).value); if (Number.isFinite(v)) updateServiceLine(line.id, { height: v }); }} />
    <span>cm</span>
  </label>
  <label class="flex items-center gap-2">
    <span class="w-20 shrink-0">{$t('serviceLines.content')}</span>
    <input type="text" class="flex-1 min-w-0 border border-gray-200 rounded px-1 py-0.5" value={line.content ?? ''} placeholder={$t('serviceLines.contentPlaceholder')}
      onchange={(ev) => updateServiceLine(line.id, { content: (ev.currentTarget as HTMLInputElement).value.trim() })} />
  </label>
  {#if isRainLine(line)}<RainLineFields {line} {floor} />{/if}
  <ServiceLineConnection {line} />
  {#if floor}<ServiceLineRoute {line} {floor} />{/if}
  <div class="text-gray-500">{$t('serviceLines.length')}: {formatLength(serviceLineLength(line.points), units)}</div>
  <div class="border-t border-gray-100 pt-1">
    <div class="text-gray-500 mb-0.5">{$t('serviceLines.points')}</div>
    <div class="max-h-28 overflow-y-auto space-y-0.5">
      {#each line.points as _, i (i)}
        <div class="flex items-center gap-1">
          <span class="w-6 text-gray-400">{i + 1}</span>
          <label class="flex items-center gap-1 flex-1"><input type="checkbox" class="accent-blue-500" checked={line.junctions?.includes(i) ?? false}
            onchange={() => updateServiceLine(line.id, { junctions: toggleMark(line.junctions, i) })} />{$t('serviceLines.junction')}</label>
          <label class="flex items-center gap-1 flex-1"><input type="checkbox" class="accent-blue-500" checked={line.breaks?.includes(i) ?? false}
            onchange={() => updateServiceLine(line.id, { breaks: toggleMark(line.breaks, i) })} />{$t('serviceLines.break')}</label>
        </div>
      {/each}
    </div>
  </div>
</div>
