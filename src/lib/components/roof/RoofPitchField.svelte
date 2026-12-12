<script lang="ts">
  /**
   * A roof's pitch (#348): in degrees and in percent, both editable, and a helper that works it
   * out from two heights measured on the slope a known distance apart, without a drawing.
   */
  import { t } from '$lib/i18n';
  import { MAX_PITCH, percentToPitch, pitchFromHeights, pitchToPercent } from '$lib/utils/roof';

  let { pitch, label, onchange }: { pitch: number; label: string; onchange: (pitch: number) => void } = $props();
  let low = $state(''), high = $state(''), run = $state('100');
  const measured = $derived.by(() => {
    const a = Number(low), b = Number(high), d = Number(run);
    return low !== '' && high !== '' && Number.isFinite(a) && Number.isFinite(b) && d > 0 ? Math.min(MAX_PITCH, Math.round(pitchFromHeights(a, b, d) * 10) / 10) : null;
  });
  const set = (value: number) => { if (Number.isFinite(value)) onchange(Math.min(MAX_PITCH, Math.max(0, Math.round(value * 10) / 10))); };
  const field = 'w-full rounded border border-gray-300 px-2 py-1 text-sm text-gray-800 dark:bg-gray-700 dark:text-gray-100';
  const small = 'block text-xs text-gray-500 dark:text-gray-400 mb-1';
</script>

<div class="col-span-2 grid grid-cols-2 gap-2" data-roof-pitch>
  <label><span class={small}>{label}</span>
    <input class={field} type="number" min="0" max={MAX_PITCH} step="1" value={pitch} data-pitch-degrees
      onchange={(e) => set(Number(e.currentTarget.value))} /></label>
  <label><span class={small}>{$t('roof.pitchPercent')}</span>
    <input class={field} type="number" min="0" step="1" value={Math.round(pitchToPercent(pitch))} data-pitch-percent
      onchange={(e) => set(percentToPitch(Number(e.currentTarget.value)))} /></label>
  <details class="col-span-2 text-xs text-gray-600 dark:text-gray-300" data-pitch-helper>
    <summary class="cursor-pointer text-blue-600 hover:text-blue-800">{$t('roof.pitchHelper')}</summary>
    <p class="mt-1 text-gray-500 dark:text-gray-400">{$t('roof.pitchHelperHint')}</p>
    <div class="mt-1 grid grid-cols-3 gap-2">
      <label><span class={small}>{$t('roof.pitchLow')}</span><input class={field} type="number" bind:value={low} data-pitch-low /></label>
      <label><span class={small}>{$t('roof.pitchHigh')}</span><input class={field} type="number" bind:value={high} data-pitch-high /></label>
      <label><span class={small}>{$t('roof.pitchRun')}</span><input class={field} type="number" min="1" bind:value={run} data-pitch-run /></label>
    </div>
    {#if measured !== null}
      <button type="button" class="mt-2 rounded border border-blue-300 px-2 py-1 text-blue-700 hover:bg-blue-50" data-pitch-apply
        onclick={() => set(measured)}>{$t('roof.pitchApply', { pitch: String(measured), percent: String(Math.round(pitchToPercent(measured))) })}</button>
    {/if}
  </details>
</div>
