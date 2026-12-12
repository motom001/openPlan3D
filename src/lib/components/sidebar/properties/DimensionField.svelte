<script lang="ts">
  // One labelled length field: shows centimetres in the project's units and saves through `oninput`
  // and `onblur` (see dimensionInput in lengthInput.ts).
  import { projectSettings } from '$lib/stores/settings';
  import { displayLength, lengthUnit } from './lengthInput';
  let { label, value, onedit, labelTitle, inputTitle, min, max, disabled }: {
    label: string; value: number; onedit: (e: Event) => void;
    labelTitle?: string; inputTitle?: string; min?: number | string; max?: number | string; disabled?: boolean;
  } = $props();
</script>

<label class="block">
  <span class="text-xs text-gray-500" title={labelTitle}>{label} ({lengthUnit($projectSettings.units)})</span>
  <input type="number" value={displayLength(value, $projectSettings.units)} oninput={onedit} onblur={onedit} {min} {max} {disabled} title={inputTitle} step="any" class="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
</label>
