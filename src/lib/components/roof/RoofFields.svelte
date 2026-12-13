<script lang="ts">
  /**
   * The values of a building's roof (#230, #348): shape, pitch (degrees, percent, measured), overhang
   * all round or per side, ridge direction, colour and gutters. Shown in the roof dialog and in the
   * properties when the roof is selected. Each change is one undo step; "No roof" takes it off.
   */
  import { t } from '$lib/i18n';
  import type { Floor } from '$lib/models/types';
  import { setRoof } from '$lib/stores/roofs';
  import { addAtticUnderRoof } from '$lib/stores/attic';
  import { MAX_PITCH, newRoof, ROOF_DEFAULTS, ROOF_SHAPES, roofBaseHeight, roofFootprint, type Roof, type RoofShape } from '$lib/utils/roof';
  import { eaveSides, type GutterSide } from '$lib/utils/gutters';
  import RoofPitchField from './RoofPitchField.svelte';
  import RoofOverhangFields from './RoofOverhangFields.svelte';
  import RoofRidgeField from './RoofRidgeField.svelte';

  let { floor }: { floor: Floor } = $props();
  const roof = $derived(floor.roof);
  const box = $derived(roofFootprint(floor) ?? { minX: 0, minY: 0, maxX: 1, maxY: 1 });

  function change(next: Partial<Roof>) {
    if (!roof) return;
    const merged: Roof = { ...roof, ...next };
    for (const key of Object.keys(next)) if (merged[key] === undefined) delete merged[key];
    setRoof(floor.id, merged);
  }
  function chooseShape(value: string) {
    if (!value) { setRoof(floor.id, undefined); return; }
    const shape = value as RoofShape;
    // Keep what was set when only the shape changes; a new roof starts from the usual values.
    setRoof(floor.id, roof ? { ...newRoof(shape), ...roof, shape, ...(shape === 'mansard' && !roof.upperPitch ? { pitch: 70, upperPitch: ROOF_DEFAULTS.upperPitch } : {}) } : newRoof(shape));
  }
  // Gutters only where the roof ends low (#242); a side that is no longer an eave keeps its choice.
  const eaves = $derived(roof ? eaveSides(roof, box) : []);
  function toggleGutter(side: GutterSide, on: boolean) {
    if (!roof) return;
    const gutters = (roof.gutters ?? []).filter(s => s !== side).concat(on ? [side] : []);
    change({ gutters: gutters.length ? gutters : undefined });
  }
  const field = 'w-full rounded border border-gray-300 px-2 py-1 text-sm text-gray-800 dark:bg-gray-700 dark:text-gray-100';
  const label = 'block text-xs text-gray-500 dark:text-gray-400 mb-1';
</script>

<label class="col-span-2"><span class={label}>{$t('roof.shape')}</span>
  <select class={field} value={roof?.shape ?? ''} onchange={(e) => chooseShape(e.currentTarget.value)} data-roof-shape>
    <option value="">{$t('roof.none')}</option>
    {#each ROOF_SHAPES as shape (shape)}<option value={shape}>{$t(`roof.shapes.${shape}`)}</option>{/each}
  </select>
</label>
{#if roof}
  {#if roof.shape !== 'flat'}
    <RoofPitchField pitch={roof.pitch} label={$t(roof.shape === 'mansard' ? 'roof.lowerPitch' : 'roof.pitch')} onchange={(pitch) => change({ pitch })} />
  {/if}
  {#if roof.shape === 'mansard'}
    <label><span class={label}>{$t('roof.upperPitch')}</span>
      <input class={field} type="number" min="0" max={MAX_PITCH} step="1" value={roof.upperPitch ?? ROOF_DEFAULTS.upperPitch}
        onchange={(e) => { const n = Number(e.currentTarget.value); if (Number.isFinite(n)) change({ upperPitch: Math.min(MAX_PITCH, Math.max(0, n)) }); }} /></label>
  {/if}
  <RoofOverhangFields {roof} {box} onchange={change} />
  {#if roof.shape !== 'flat' && roof.shape !== 'pyramid'}
    <RoofRidgeField {roof} {box} onchange={(ridge) => change({ ridge })} />
  {/if}
  <!-- Knee wall (#348): where the roof rests on the outer walls; lower than the room height gives sloped ceilings. -->
  <label class="col-span-2"><span class={label}>{$t('roof.eaveHeight')}</span>
    <input class={field} type="number" min="0" max="1000" step="5" value={roof.eaveHeight ?? ''} placeholder={String(Math.round(roofBaseHeight({ ...floor, roof: { ...roof, eaveHeight: undefined } })))} data-roof-eave-height
      onchange={(e) => { const raw = e.currentTarget.value.trim(), n = Number(raw); change({ eaveHeight: raw === '' || !Number.isFinite(n) ? undefined : Math.min(1000, Math.max(0, n)) }); }} />
    <span class="mt-1 block text-xs text-gray-500 dark:text-gray-400">{$t('roof.eaveHeightHint')}</span></label>
  {#if roof.shape !== 'flat' && roof.eaveHeight === undefined}
    <!-- The space under a pitched roof as its own storey (#348): knee walls, the roof moved up onto them. -->
    <div class="col-span-2">
      <button type="button" class="w-full rounded border border-gray-300 px-2 py-1 text-sm text-gray-800 hover:bg-gray-50 dark:text-gray-100 dark:hover:bg-gray-700" data-add-attic
        onclick={() => addAtticUnderRoof(floor.id, $t('roof.atticName'))}>{$t('roof.addAttic')}</button>
      <span class="mt-1 block text-xs text-gray-500 dark:text-gray-400">{$t('roof.addAtticHint')}</span>
    </div>
  {/if}
  <label><span class={label}>{$t('roof.color')}</span>
    <input class="h-8 w-full rounded border border-gray-300" type="color" value={roof.color ?? ROOF_DEFAULTS.color} onchange={(e) => change({ color: e.currentTarget.value })} /></label>
  {#if eaves.length}
    <fieldset class="col-span-2" data-roof-gutters>
      <legend class={label}>{$t('roof.gutters')}</legend>
      <div class="flex flex-wrap gap-x-4 gap-y-1">
        {#each eaves as side (side)}
          <label class="flex items-center gap-1 text-sm text-gray-800 dark:text-gray-100">
            <input type="checkbox" checked={roof.gutters?.includes(side) ?? false} onchange={(e) => toggleGutter(side, e.currentTarget.checked)} />
            {$t(`roof.gutterSide.${side}`)}
          </label>
        {/each}
      </div>
      <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">{$t('roof.guttersHint')}</p>
    </fieldset>
  {/if}
{/if}
