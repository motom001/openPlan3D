<script lang="ts">
  import { t } from '$lib/i18n';
  import type { Stair } from '$lib/models/types';
  import { updateStair } from '$lib/stores/project';

  /** The selected stair. On by default: a stair that reaches the next floor opens it (#93). */
  let { stair }: { stair: Stair } = $props();
</script>

<label class="flex items-start gap-2" data-stair-opening>
  <input type="checkbox" class="mt-0.5" checked={!stair.closedAbove}
    onchange={(e) => updateStair(stair.id, { closedAbove: e.currentTarget.checked ? undefined : true })} />
  <span>
    <span class="text-sm text-gray-700">{$t('stairProperties.opening')}</span>
    <span class="block text-xs text-gray-500">{$t('stairProperties.openingHint')}</span>
  </span>
</label>
