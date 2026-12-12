<script lang="ts">
  /**
   * The values of one part roof (#342): its kind (flat by default), pitch, the side its water runs
   * to and its overhang, and using it as a roof terrace (#337). In the roof dialog and in the
   * properties when the part roof is selected (#348). Each change is one undo step.
   */
  import { t } from '$lib/i18n';
  import { setPartRoof } from '$lib/stores/roofs';
  import { roofTerraceOver } from '$lib/stores/outdoorAreas';
  import { PART_ROOF_DEFAULT } from '$lib/utils/partRoofs';
  import { newRoof, type Roof, type RoofShape } from '$lib/utils/roof';
  import RoofPitchField from './RoofPitchField.svelte';

  let { floorId, roomId, roof, upperName = '', onterrace }: { floorId: string; roomId: string; roof: Roof | null; upperName?: string; onterrace?: () => void } = $props();
  const SHAPES: RoofShape[] = ['flat', 'shed', 'gable', 'hip'];
  const SIDES = ['top', 'bottom', 'left', 'right'] as const;

  function chooseShape(value: string) {
    if (!value) { setPartRoof(floorId, roomId, null); return; }
    const shape = value as RoofShape;
    if (shape === 'flat' && !roof?.fall) { setPartRoof(floorId, roomId, undefined); return; }
    const base = roof ?? PART_ROOF_DEFAULT;
    setPartRoof(floorId, roomId, { ...newRoof(shape), overhang: base.overhang, ...(base.fall && (shape === 'flat' || shape === 'shed') ? { fall: base.fall } : {}), shape });
  }
  function change(roof: Roof, next: Partial<Roof>) {
    const merged: Roof = { ...roof, ...next };
    if (next.fall === undefined && 'fall' in next) delete merged.fall;
    setPartRoof(floorId, roomId, merged);
  }
  const number = (value: string, min: number, max: number) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : undefined;
  };
  const field = 'w-full rounded border border-gray-300 px-2 py-1 text-sm text-gray-800 dark:bg-gray-700 dark:text-gray-100';
  const label = 'block text-xs text-gray-500 dark:text-gray-400 mb-1';
</script>

<label class="col-span-2"><span class={label}>{$t('roof.shape')}</span>
  <select class={field} value={roof?.shape ?? ''} onchange={(e) => chooseShape(e.currentTarget.value)}>
    <option value="">{$t('roof.partNone')}</option>
    {#each SHAPES as shape (shape)}<option value={shape}>{$t(`roof.shapes.${shape}`)}</option>{/each}
  </select></label>
{#if roof}
  {#if roof.shape !== 'flat'}
    <RoofPitchField pitch={roof.pitch} label={$t('roof.pitch')} onchange={(pitch) => change(roof, { pitch })} />
  {/if}
  {#if roof.shape === 'flat' || roof.shape === 'shed'}
    <label><span class={label}>{$t('roof.fall')}</span>
      <select class={field} value={roof.fall ?? ''} onchange={(e) => change(roof, { fall: (e.currentTarget.value || undefined) as Roof['fall'] })}>
        <option value="">{$t(roof.shape === 'flat' ? 'roof.fallNone' : 'roof.fallDefault')}</option>
        {#each SIDES as side (side)}<option value={side}>{$t(`roof.gutterSide.${side}`)}</option>{/each}
      </select></label>
  {/if}
  <label><span class={label}>{$t('roof.overhang')}</span>
    <input class={field} type="number" min="0" max="300" step="5" value={roof.overhang ?? PART_ROOF_DEFAULT.overhang}
      onchange={(e) => { const overhang = number(e.currentTarget.value, 0, 300); if (overhang !== undefined) change(roof, { overhang }); }} /></label>
{/if}
{#if !roof || roof.shape === 'flat'}
  <button type="button" data-roof-terrace class="col-span-2 text-left text-xs text-blue-600 hover:text-blue-800 underline"
    title={$t('roof.useAsTerraceHint', { floor: upperName })}
    onclick={() => { roofTerraceOver(floorId, roomId); onterrace?.(); }}>{$t('roof.useAsTerrace')}</button>
{/if}
