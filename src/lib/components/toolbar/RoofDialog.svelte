<script lang="ts">
  /**
   * The building's roof (#230): shape, pitch, overhang, ridge direction and colour. It sits on the
   * building's top floor, whatever floor is being edited; a roof found on a lower floor can be
   * taken off here. Each change shows at once in 3D and is one undo step; "No roof" takes it off.
   */
  import { t } from '$lib/i18n';
  import { modalDialog } from '$lib/utils/modalDialog';
  import { currentProject } from '$lib/stores/project';
  import { extraRoofFloors, roofFloor, setRoof } from '$lib/stores/roofs';
  import { MAX_PITCH, newRoof, ROOF_DEFAULTS, ROOF_SHAPES, roofFootprint, type Roof, type RoofShape } from '$lib/utils/roof';
  import { eaveSides, type GutterSide } from '$lib/utils/gutters';
  import DialogDoneFooter from './DialogDoneFooter.svelte';
  import PartRoofList from './PartRoofList.svelte';
  import { roofDialogFocus } from '$lib/stores/roofs';

  let { open = $bindable(false) }: { open: boolean } = $props();
  const close = () => { open = false; roofDialogFocus.set(null); };

  const floor = $derived($currentProject ? roofFloor($currentProject.floors, $currentProject.activeFloorId) : undefined);
  const roof = $derived(floor?.roof);
  // Roofs on lower floors of the same building sit inside the house: shown here to take off.
  const extra = $derived($currentProject ? extraRoofFloors($currentProject.floors, $currentProject.activeFloorId) : []);

  function change(next: Partial<Roof>) {
    if (!floor || !roof) return;
    setRoof(floor.id, { ...roof, ...next });
  }
  function chooseShape(value: string) {
    if (!floor) return;
    if (!value) { setRoof(floor.id, undefined); return; }
    const shape = value as RoofShape;
    // Keep what was set when only the shape changes; a new roof starts from the usual values.
    setRoof(floor.id, roof ? { ...newRoof(shape), ...roof, shape, ...(shape === 'mansard' && !roof.upperPitch ? { pitch: 70, upperPitch: ROOF_DEFAULTS.upperPitch } : {}) } : newRoof(shape));
  }
  // Gutters only where the roof ends low (#242); a side that is no longer an eave keeps its choice.
  const eaves = $derived(floor && roof ? eaveSides(roof, roofFootprint(floor) ?? { minX: 0, minY: 0, maxX: 1, maxY: 0 }) : []);
  function toggleGutter(side: GutterSide, on: boolean) {
    if (!roof) return;
    const gutters = (roof.gutters ?? []).filter(s => s !== side).concat(on ? [side] : []);
    change({ gutters: gutters.length ? gutters : undefined });
  }
  const number = (value: string, min: number, max: number) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : undefined;
  };

  const field = 'w-full rounded border border-gray-300 px-2 py-1 text-sm text-gray-800 dark:bg-gray-700 dark:text-gray-100';
  const label = 'block text-xs text-gray-500 dark:text-gray-400 mb-1';
</script>

{#if open && floor}
  <dialog use:modalDialog class="modal-overlay fixed inset-0 bg-black/50 z-50 flex items-center justify-center" onclick={(e) => { if (e.target === e.currentTarget) close(); }} oncancel={(e) => { e.preventDefault(); close(); }} aria-label={$t('roof.title')}>
    <div class="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-[380px] max-w-[calc(100vw-1rem)] max-h-[80vh] flex flex-col" data-roof-dialog>
      <div class="flex items-center justify-between px-5 pt-4 pb-2">
        <h2 class="text-lg font-bold text-gray-800 dark:text-gray-100">{$t('roof.title')}</h2>
        <button class="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 text-xl leading-none" onclick={close} aria-label={$t('print.close')}>✕</button>
      </div>
      <div class="overflow-y-auto px-5 pb-5 grid grid-cols-2 gap-3">
        <p class="col-span-2 text-xs text-gray-500 dark:text-gray-400">{$t('roof.hint', { floor: floor.name })}</p>
        {#each extra as lower (lower.id)}
          <div class="col-span-2 rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-xs text-amber-800" role="note" data-roof-extra>
            {$t('roof.extra', { floor: lower.name })}
            <button class="mt-1 block underline" onclick={() => setRoof(lower.id, undefined)}>{$t('roof.removeExtra', { floor: lower.name })}</button>
          </div>
        {/each}
        <label class="col-span-2"><span class={label}>{$t('roof.shape')}</span>
          <select class={field} value={roof?.shape ?? ''} onchange={(e) => chooseShape(e.currentTarget.value)}>
            <option value="">{$t('roof.none')}</option>
            {#each ROOF_SHAPES as shape (shape)}<option value={shape}>{$t(`roof.shapes.${shape}`)}</option>{/each}
          </select>
        </label>
        {#if roof}
          {#if roof.shape !== 'flat'}
            <label><span class={label}>{$t(roof.shape === 'mansard' ? 'roof.lowerPitch' : 'roof.pitch')}</span>
              <input class={field} type="number" min="0" max={MAX_PITCH} step="1" value={roof.pitch}
                onchange={(e) => { const pitch = number(e.currentTarget.value, 0, MAX_PITCH); if (pitch !== undefined) change({ pitch }); }} /></label>
          {/if}
          {#if roof.shape === 'mansard'}
            <label><span class={label}>{$t('roof.upperPitch')}</span>
              <input class={field} type="number" min="0" max={MAX_PITCH} step="1" value={roof.upperPitch ?? ROOF_DEFAULTS.upperPitch}
                onchange={(e) => { const upperPitch = number(e.currentTarget.value, 0, MAX_PITCH); if (upperPitch !== undefined) change({ upperPitch }); }} /></label>
          {/if}
          <label><span class={label}>{$t('roof.overhang')}</span>
            <input class={field} type="number" min="0" max="300" step="5" value={roof.overhang ?? ROOF_DEFAULTS.overhang}
              onchange={(e) => { const overhang = number(e.currentTarget.value, 0, 300); if (overhang !== undefined) change({ overhang }); }} /></label>
          {#if roof.shape !== 'flat' && roof.shape !== 'pyramid'}
            <label><span class={label}>{$t('roof.ridge')}</span>
              <select class={field} value={roof.ridge ?? ''} onchange={(e) => { const v = e.currentTarget.value; const { ridge: _r, ...rest } = roof; setRoof(floor.id, v ? { ...rest, ridge: v as 'x' | 'y' } : rest as Roof); }}>
                <option value="">{$t('roof.ridgeLong')}</option>
                <option value="x">{$t('roof.ridgeX')}</option>
                <option value="y">{$t('roof.ridgeY')}</option>
              </select></label>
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
        <PartRoofList onterrace={close} />
      </div>
      <DialogDoneFooter onDone={close} />
    </div>
  </dialog>
{/if}
