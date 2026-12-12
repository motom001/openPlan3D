<script lang="ts">
  /**
   * The card of a selected riser (#340), next to it on the plan: what runs in it, its size, the
   * floors it runs through and where it comes out on each of them.
   */
  import type { Point, Project } from '$lib/models/types';
  import { t, type TranslationKey } from '$lib/i18n';
  import { removeRiser, setRiserOutlet, updateRiser } from '$lib/stores/risers';
  import { sameBuildingFloors } from '$lib/utils/buildings';
  import { orderedFloors } from '$lib/utils/floors';
  import { riserFloors, type RiserOnFloor } from '$lib/utils/risers';
  import { ALL_SERVICE_LINE_CHOICES, serviceLineChoice, serviceLineChoiceId, serviceLineChoiceKey, serviceLineColor, serviceLineDiameter } from '$lib/utils/serviceLines';

  /** `seen` is the selected riser as this floor sees it; nothing shows without one. */
  let { seen, project, place }: { seen: RiserOnFloor | undefined; project: Project; place: (p: Point) => { left: number; top: number } } = $props();
  const riser = $derived(seen!.riser), homeId = $derived(seen!.floorId);

  const building = $derived(orderedFloors(sameBuildingFloors(project.floors, homeId)).map(entry => entry.floor));
  const through = $derived(riserFloors(project.floors, homeId, riser));
  const index = (id: string) => building.findIndex(f => f.id === id);
  const number = (ev: Event) => { const v = Number((ev.currentTarget as HTMLInputElement).value); return Number.isFinite(v) ? v : undefined; };

  function setChoice(id: string) {
    const c = serviceLineChoice(id);
    if (c) updateRiser(riser.id, { kind: c.kind, medium: c.medium });
  }
  function setFrom(id: string) {
    // The top stays at or above the bottom.
    updateRiser(riser.id, { fromFloorId: id, ...(index(riser.toFloorId) < index(id) ? { toFloorId: id } : {}) });
  }
  function setTo(id: string) {
    if (index(id) >= index(homeId)) updateRiser(riser.id, { toFloorId: id });
    else updateRiser(riser.id, { fromFloorId: id, toFloorId: homeId });
  }
</script>

{#if seen}
{@const at = place(seen.riser.position)}
<div class="absolute z-40 w-64 bg-white rounded-lg shadow-lg border border-gray-200 p-2 text-xs text-gray-700 space-y-1.5"
  style="left: {at.left}px; top: {at.top}px;" role="dialog" aria-label={$t('risers.properties')} data-riser-card>
  <div class="flex items-center gap-2">
    <span class="w-3 h-3 rounded-full shrink-0" style="background: {serviceLineColor(riser)}" aria-hidden="true"></span>
    <select class="flex-1 border border-gray-200 rounded px-1 py-0.5" aria-label={$t('serviceLines.kind')} value={serviceLineChoiceId(riser)}
      onchange={(ev) => setChoice((ev.currentTarget as HTMLSelectElement).value)}>
      {#each ALL_SERVICE_LINE_CHOICES as c (c.id)}<option value={c.id}>{$t(serviceLineChoiceKey(c) as TranslationKey)}</option>{/each}
    </select>
    <button class="w-6 h-6 flex items-center justify-center rounded hover:bg-red-50 text-gray-400 hover:text-red-600" title={$t('contextMenu.delete')} aria-label={$t('contextMenu.delete')}
      onclick={() => removeRiser(riser.id)}>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6h14"/></svg>
    </button>
  </div>
  <label class="flex items-center gap-2">
    <span class="w-20 shrink-0">{$t('risers.diameter')}</span>
    <input type="number" min="0.1" step="0.1" class="flex-1 min-w-0 border border-gray-200 rounded px-1 py-0.5" value={serviceLineDiameter(riser)}
      onchange={(ev) => { const v = number(ev); if (v && v > 0) updateRiser(riser.id, { diameter: v }); }} />
    <span>cm</span>
  </label>
  <label class="flex items-center gap-2">
    <span class="w-20 shrink-0">{$t('risers.from')}</span>
    <select class="flex-1 border border-gray-200 rounded px-1 py-0.5" value={homeId} onchange={(ev) => setFrom((ev.currentTarget as HTMLSelectElement).value)}>
      {#each building as floor (floor.id)}<option value={floor.id}>{floor.name}</option>{/each}
    </select>
  </label>
  <label class="flex items-center gap-2">
    <span class="w-20 shrink-0">{$t('risers.to')}</span>
    <select class="flex-1 border border-gray-200 rounded px-1 py-0.5" value={through[through.length - 1]?.id ?? homeId} onchange={(ev) => setTo((ev.currentTarget as HTMLSelectElement).value)}>
      {#each building as floor (floor.id)}<option value={floor.id}>{floor.name}</option>{/each}
    </select>
  </label>
  <div class="border-t border-gray-100 pt-1">
    <div class="text-gray-500 mb-0.5">{$t('risers.outlets')}</div>
    {#each [...through].reverse() as floor (floor.id)}
      <label class="flex items-center gap-2">
        <span class="w-20 shrink-0 truncate" title={floor.name}>{floor.name}</span>
        <input type="number" step="1" class="flex-1 min-w-0 border border-gray-200 rounded px-1 py-0.5" placeholder={$t('risers.noOutlet')}
          aria-label={$t('risers.outletOn', { floor: floor.name })} value={riser.outlets?.[floor.id] ?? ''}
          onchange={(ev) => setRiserOutlet(riser.id, floor.id, (ev.currentTarget as HTMLInputElement).value === '' ? undefined : number(ev))} />
        <span>cm</span>
      </label>
    {/each}
  </div>
</div>
{/if}
