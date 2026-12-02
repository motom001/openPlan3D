<script lang="ts">
  import { t } from '$lib/i18n';
  import { propertiesKeptOpen } from '$lib/stores/panelState';
</script>

<!-- Pinned, the Properties panel stays open when nothing is selected, so the plan does not move
     left and right with every selection (#135). Unpinned it shows only for a selection. -->
<button
  data-properties-pin
  class="max-md:hidden w-6 h-6 flex items-center justify-center rounded transition-colors {$propertiesKeptOpen ? 'text-slate-800 bg-slate-100 hover:bg-slate-200' : 'text-gray-400 hover:text-gray-700 hover:bg-gray-100'}"
  onclick={() => propertiesKeptOpen.update(v => !v)}
  title={$t($propertiesKeptOpen ? 'propertiesDock.unpinHint' : 'propertiesDock.pinHint')}
  aria-label={$t('propertiesDock.pin')}
  aria-pressed={$propertiesKeptOpen}
>
  <svg width="14" height="14" viewBox="0 0 24 24" fill={$propertiesKeptOpen ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>
</button>
