<script lang="ts">
  /**
   * "33 elements" in the status bar, in 2D and 3D at the same place: opens and closes the Elements
   * list, where everything is shown, hidden and found (#193). Replaces the button bottom left (#130).
   */
  import { t } from '$lib/i18n';
  import { activeFloor, detectedRoomsStore } from '$lib/stores/project';
  import { elementsOpen } from '$lib/stores/panelState';
  import { elementCount } from '$lib/utils/elementCount';

  const count = $derived(elementCount($activeFloor, $detectedRoomsStore.length));
</script>

<button
  type="button"
  data-elements-toggle
  class="shrink-0 rounded border px-1.5 h-5 inline-flex items-center gap-1 text-xs font-medium leading-none transition-colors {$elementsOpen ? 'border-blue-600 bg-blue-600 text-white' : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400'}"
  title={$t('elements.toggleHint')}
  aria-expanded={$elementsOpen}
  onclick={() => elementsOpen.update(v => !v)}
>{$t(count === 1 ? 'elements.countOne' : 'elements.count', { count })}</button>
