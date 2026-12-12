<script lang="ts">
  /**
   * The foot of a dialog that applies every change at once (#344): says so, and closes with "Done",
   * so nobody wonders whether ✕ throws their change away.
   */
  import { t } from '$lib/i18n';

  let { onDone }: { onDone: () => void } = $props();
</script>

<div class="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 px-5 py-3 dark:border-gray-700" data-dialog-done>
  <p class="text-xs text-gray-500 dark:text-gray-400">{$t('dialog.liveHint')}</p>
  <button class="rounded bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700" onclick={onDone}>{$t('dialog.done')}</button>
</div>
