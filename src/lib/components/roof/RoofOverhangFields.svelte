<script lang="ts">
  /**
   * A roof's overhang (#348): one value all round, or for gable, lean-to and flat roofs one per side
   * of the plan, each named as eave or verge and by the compass when north is set.
   */
  import { t } from '$lib/i18n';
  import { currentProject } from '$lib/stores/project';
  import { eaveSides } from '$lib/utils/gutters';
  import { ROOF_DEFAULTS, ROOF_SIDES, roofOverhangs, SIDED_OVERHANG_SHAPES, type Roof, type RoofSide } from '$lib/utils/roof';
  import { sideCompass } from '$lib/utils/roofCompass';

  let { roof, box, onchange }: { roof: Roof; box: { minX: number; minY: number; maxX: number; maxY: number }; onchange: (next: Partial<Roof>) => void } = $props();
  const sided = $derived(SIDED_OVERHANG_SHAPES.includes(roof.shape));
  const each = $derived(roofOverhangs(roof));
  const eaves = $derived(eaveSides(roof, box));
  const north = $derived($currentProject?.north?.angle);
  const number = (value: string) => {
    const n = Number(value);
    return value !== '' && Number.isFinite(n) ? Math.min(300, Math.max(0, n)) : undefined;
  };
  function setAll(value: number) {
    // One value all round takes back the values per side.
    const { overhangs: _sides, ...rest } = roof;
    onchange({ ...rest, overhang: value, overhangs: undefined });
  }
  function setSide(side: RoofSide, value: number) {
    const sides = { ...each, [side]: value };
    const all = roof.overhang ?? ROOF_DEFAULTS.overhang;
    const own = Object.fromEntries(ROOF_SIDES.filter(s => sides[s] !== all).map(s => [s, sides[s]]));
    onchange({ overhangs: Object.keys(own).length ? own : undefined });
  }
  const sideName = (side: RoofSide) => {
    const dir = sideCompass(side, north);
    const kind = roof.shape === 'flat' ? '' : $t(eaves.includes(side) ? 'roof.eave' : 'roof.verge');
    const place = dir ? $t(`compass.side.${dir}`) : $t(`roof.gutterSide.${side}`);
    return kind ? `${place} · ${kind}` : place;
  };
  const field = 'w-full rounded border border-gray-300 px-2 py-1 text-sm text-gray-800 dark:bg-gray-700 dark:text-gray-100';
  const small = 'block text-xs text-gray-500 dark:text-gray-400 mb-1';
</script>

<label class={sided ? 'col-span-2' : ''}><span class={small}>{$t(sided ? 'roof.overhangAll' : 'roof.overhang')}</span>
  <input class={field} type="number" min="0" max="300" step="5" value={roof.overhang ?? ROOF_DEFAULTS.overhang} data-overhang-all
    onchange={(e) => { const v = number(e.currentTarget.value); if (v !== undefined) setAll(v); }} /></label>
{#if sided}
  <fieldset class="col-span-2 grid grid-cols-2 gap-2" data-roof-overhangs>
    <legend class={small}>{$t('roof.overhangSides')}</legend>
    {#each ROOF_SIDES as side (side)}
      <label><span class={small}>{sideName(side)}</span>
        <input class={field} type="number" min="0" max="300" step="5" value={each[side]} data-overhang={side}
          onchange={(e) => { const v = number(e.currentTarget.value); if (v !== undefined) setSide(side, v); }} /></label>
    {/each}
  </fieldset>
{/if}
