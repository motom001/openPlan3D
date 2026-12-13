<script lang="ts">
  /** Floors in one place (#27): storey height, elevation and slab of every floor. */
  import { t } from '$lib/i18n';
  import { modalDialog } from '$lib/utils/modalDialog';
  import FloorElevations from './FloorElevations.svelte';
  import DialogDoneFooter from './DialogDoneFooter.svelte';
  import { currentProject } from '$lib/stores/project';
  import { activeBuilding } from '$lib/utils/buildings';

  let { open = $bindable(false) }: { open: boolean } = $props();
  const close = () => { open = false; };
  // The building whose floors these are, when the plot holds buildings (#354).
  const building = $derived(activeBuilding($currentProject)?.name);
</script>

{#if open}
  <dialog use:modalDialog class="modal-overlay fixed inset-0 bg-black/50 z-50 flex items-center justify-center" onclick={(e) => { if (e.target === e.currentTarget) close(); }} oncancel={(e) => { e.preventDefault(); close(); }} aria-label={$t('floorsDialog.title')}>
    <div class="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-[1440px] max-w-[calc(100vw-1rem)] max-h-[80vh] flex flex-col">
      <div class="flex items-center justify-between px-5 pt-4 pb-2">
        <h2 class="text-lg font-bold text-gray-800 dark:text-gray-100">{building ? $t('floorsDialog.titleOf', { building }) : $t('floorsDialog.title')}</h2>
        <button class="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 text-xl leading-none" onclick={close} aria-label={$t('floorsDialog.close')}>✕</button>
      </div>
      <div class="overflow-y-auto px-5 pb-5">
        <FloorElevations />
      </div>
      <DialogDoneFooter onDone={close} />
    </div>
  </dialog>
{/if}
