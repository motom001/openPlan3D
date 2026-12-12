<script lang="ts">
  /**
   * The ridge direction (#348) as small house sketches seen from above, named by the compass when
   * north is set ("Ridge runs north–south"), else by the plan.
   */
  import { t } from '$lib/i18n';
  import { currentProject } from '$lib/stores/project';
  import { ridgeAxis, type Roof } from '$lib/utils/roof';
  import { ridgeCompass } from '$lib/utils/roofCompass';

  let { roof, box, onchange }: { roof: Roof; box: { minX: number; minY: number; maxX: number; maxY: number }; onchange: (ridge: 'x' | 'y' | undefined) => void } = $props();
  const north = $derived($currentProject?.north?.angle);
  const current = $derived(ridgeAxis(roof, box));
  const sx = $derived(box.maxX - box.minX), sy = $derived(box.maxY - box.minY);
  // The sketch keeps the house's proportions within 44 × 30 px.
  const scale = $derived(Math.min(44 / Math.max(sx, 1), 30 / Math.max(sy, 1)));
  const w = $derived(Math.max(8, sx * scale)), h = $derived(Math.max(8, sy * scale));
  const name = (axis: 'x' | 'y') => {
    const dir = ridgeCompass(axis, north);
    return dir ? $t('roof.ridgeRuns', { direction: $t(`compass.${dir}`) }) : $t(axis === 'x' ? 'roof.ridgeAcross' : 'roof.ridgeDown');
  };
</script>

<fieldset class="col-span-2" data-roof-ridge>
  <legend class="block text-xs text-gray-500 dark:text-gray-400 mb-1">{$t('roof.ridge')}</legend>
  <div class="flex gap-2">
    {#each ['x', 'y'] as const as axis (axis)}
      <button type="button" aria-pressed={current === axis} data-ridge={axis} title={name(axis)}
        class="flex flex-1 flex-col items-center gap-1 rounded border px-1 py-1 text-xs {current === axis ? 'border-blue-500 bg-blue-50 text-blue-800 dark:bg-blue-900/30 dark:text-blue-100' : 'border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-300'}"
        onclick={() => onchange(axis)}>
        <svg width="52" height="38" viewBox="-26 -19 52 38" aria-hidden="true">
          <rect x={-w / 2} y={-h / 2} width={w} height={h} fill="none" stroke="currentColor" stroke-width="1.2" />
          {#if axis === 'x'}<line x1={-w / 2} y1="0" x2={w / 2} y2="0" stroke="#9a3412" stroke-width="2.5" />
          {:else}<line x1="0" y1={-h / 2} x2="0" y2={h / 2} stroke="#9a3412" stroke-width="2.5" />{/if}
        </svg>
        <span class="leading-tight text-center">{name(axis)}</span>
      </button>
    {/each}
  </div>
  {#if roof.ridge}
    <button type="button" class="mt-1 text-xs text-blue-600 hover:text-blue-800 underline" onclick={() => onchange(undefined)}>{$t('roof.ridgeLong')}</button>
  {/if}
</fieldset>
