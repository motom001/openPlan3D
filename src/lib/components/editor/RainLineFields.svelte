<script lang="ts">
  /**
   * A rainwater line's own values (#343): the end the water runs to, the gutter's section and size,
   * and the downpipe it drains into, found at its low end.
   */
  import type { Floor, ServiceLine } from '$lib/models/types';
  import { t, locale } from '$lib/i18n';
  import { currentProject, updateServiceLine } from '$lib/stores/project';
  import { furnitureName } from '$lib/i18n/furnitureNames';
  import { siteFloor } from '$lib/utils/buildings';
  import { drainingDownpipe, GUTTER_SIZES } from '$lib/utils/rainwater';
  import { serviceLineDiameter } from '$lib/utils/serviceLines';

  let { line, floor }: { line: ServiceLine; floor: Floor | null | undefined } = $props();
  const gutter = $derived((line.run ?? 'wall') === 'eave');
  const site = $derived($currentProject ? siteFloor($currentProject) : undefined);
  const downpipe = $derived(drainingDownpipe(line, [...(floor?.furniture ?? []), ...(site && site.id !== floor?.id ? site.furniture : [])]));
  const size = $derived(Math.round(serviceLineDiameter(line) * 10));
</script>

<label class="flex items-center gap-2">
  <span class="w-20 shrink-0">{$t('rain.fall')}</span>
  <select class="flex-1 min-w-0 border border-gray-200 rounded px-1 py-0.5" value={line.fall ?? ''} data-line-fall
    onchange={(ev) => updateServiceLine(line.id, { fall: ((ev.currentTarget as HTMLSelectElement).value || undefined) as ServiceLine['fall'] })}>
    <option value="">{$t('rain.fallNone')}</option>
    <option value="start">{$t('rain.fallStart')}</option>
    <option value="end">{$t('rain.fallEnd')}</option>
  </select>
</label>
{#if gutter}
  <div class="flex items-center gap-2">
    <span class="w-20 shrink-0">{$t('rain.profile')}</span>
    <select class="flex-1 min-w-0 border border-gray-200 rounded px-1 py-0.5" value={line.profile ?? 'halfRound'} aria-label={$t('rain.profile')} data-gutter-profile
      onchange={(ev) => updateServiceLine(line.id, { profile: (ev.currentTarget as HTMLSelectElement).value as ServiceLine['profile'] })}>
      <option value="halfRound">{$t('rain.profileHalfRound')}</option>
      <option value="box">{$t('rain.profileBox')}</option>
    </select>
    <select class="w-20 border border-gray-200 rounded px-1 py-0.5" value={GUTTER_SIZES.includes(size as never) ? size : ''} aria-label={$t('rain.size')} data-gutter-size
      onchange={(ev) => { const mm = Number((ev.currentTarget as HTMLSelectElement).value); if (mm) updateServiceLine(line.id, { diameter: mm / 10 }); }}>
      {#if !GUTTER_SIZES.includes(size as never)}<option value="">{size}</option>{/if}
      {#each GUTTER_SIZES as mm (mm)}<option value={mm}>{$t('rain.sizeOption', { size: String(mm) })}</option>{/each}
    </select>
  </div>
{/if}
<div class="text-gray-500" data-line-drains>
  {$t('rain.drainsTo')}: {downpipe ? (downpipe.name || furnitureName('downpipe', $locale)) : $t(line.fall ? 'rain.drainsToNone' : 'rain.drainsToFall')}
</div>
