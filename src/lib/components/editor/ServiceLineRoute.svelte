<script lang="ts">
  import type { Floor, ServiceLine } from '$lib/models/types';
  import { t } from '$lib/i18n';
  import { updateServiceLine } from '$lib/stores/project';
  import { serviceLineHints, suggestServiceLineRoute, type ServiceLineHint } from '$lib/utils/serviceLineRoutes';

  /** Suggest where a line runs and say calmly where it cannot be right (#240). */
  let { line, floor }: { line: ServiceLine; floor: Floor } = $props();
  const hints = $derived(serviceLineHints(line, floor));
  const canSuggest = $derived(line.run === undefined || line.run === 'wall' || line.run === 'floor' || line.run === 'ceiling');
  let noWay = $state(false);

  function suggest() {
    const from = line.points[0], to = line.points[line.points.length - 1];
    const route = suggestServiceLineRoute(from, to, line.run ?? 'wall', floor);
    noWay = !route;
    if (!route) return;
    // Point marks belonged to the old points.
    updateServiceLine(line.id, { points: route.points, height: route.height, suggested: true, junctions: [], breaks: [] });
  }

  function hintText(hint: ServiceLineHint): string {
    if (hint.kind === 'throughOpening')
      return $t(hint.opening === 'door' ? 'serviceLines.hint.throughDoor' : 'serviceLines.hint.throughWindow', { from: hint.from, to: hint.to });
    if (hint.kind === 'acrossWall') return $t('serviceLines.hint.acrossWall');
    return $t('serviceLines.hint.outsideZones', { height: hint.height });
  }
</script>

<div class="border-t border-gray-100 pt-1 space-y-1">
  {#if line.suggested}
    <div class="flex items-center gap-2">
      <span class="flex-1 text-gray-500">{$t('serviceLines.suggested')}</span>
      <button class="px-2 py-0.5 rounded border border-gray-200 hover:bg-gray-50" onclick={() => updateServiceLine(line.id, { suggested: undefined })}>{$t('serviceLines.confirm')}</button>
    </div>
  {/if}
  {#if canSuggest}
    <button class="w-full px-2 py-0.5 rounded border border-gray-200 hover:bg-gray-50 text-left" onclick={suggest}>{$t('serviceLines.suggest')}</button>
  {/if}
  {#if noWay}<p class="text-gray-500" role="status">{$t('serviceLines.noWay')}</p>{/if}
  {#if hints.length}
    <ul class="space-y-0.5 text-gray-600" aria-label={$t('serviceLines.hints')}>
      {#each hints as hint, i (i)}<li>· {hintText(hint)}</li>{/each}
    </ul>
    <p class="text-gray-400">{$t('serviceLines.hint.detector')}</p>
  {/if}
</div>
