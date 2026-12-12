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
  import RoofFields from '../roof/RoofFields.svelte';
  import DialogDoneFooter from './DialogDoneFooter.svelte';
  import PartRoofList from './PartRoofList.svelte';
  import { roofDialogFocus } from '$lib/stores/roofs';

  let { open = $bindable(false) }: { open: boolean } = $props();
  const close = () => { open = false; roofDialogFocus.set(null); };

  const floor = $derived($currentProject ? roofFloor($currentProject.floors, $currentProject.activeFloorId) : undefined);
  // Roofs on lower floors of the same building sit inside the house: shown here to take off.
  const extra = $derived($currentProject ? extraRoofFloors($currentProject.floors, $currentProject.activeFloorId) : []);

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
        <RoofFields {floor} />
        <PartRoofList onterrace={close} />
      </div>
      <DialogDoneFooter onDone={close} />
    </div>
  </dialog>
{/if}
