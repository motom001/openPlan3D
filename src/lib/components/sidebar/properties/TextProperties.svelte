<script lang="ts">
  import PropertyHeading from './PropertyHeading.svelte';
  // Properties of a text note. Moved out of PropertiesPanel.svelte; behaviour unchanged.
  import type { TextAnnotation } from '$lib/models/types';
  import { t } from '$lib/i18n';
  import { updateTextAnnotation } from '$lib/stores/project';
  import { projectSettings } from '$lib/stores/settings';
  import { displayLength, lengthUnit, dimensionInput as typedLength, scalarInput } from './lengthInput';
  let settings = $derived($projectSettings);
  const displayValue = (cm: number) => displayLength(cm, settings.units);
  const unitLabel = () => lengthUnit(settings.units);
  const dimensionInput = (e: Event, current: number, save: (cm: number) => void, zeroAllowed = false, max = Infinity) =>
    typedLength(e, current, save, settings.units, zeroAllowed, max);
  let { selectedTextAnnotation }: { selectedTextAnnotation: TextAnnotation } = $props();
</script>

<div class="space-y-3">
  <PropertyHeading icon="🏷️" iconClass="bg-emerald-100" title={$t('annotationProperties.heading')} />
  <label class="block">
    <span class="text-xs text-gray-500">{$t('annotationProperties.text')}</span>
    <textarea rows="3" value={selectedTextAnnotation.text} oninput={(e) => updateTextAnnotation(selectedTextAnnotation!.id, { text: (e.target as HTMLTextAreaElement).value })} class="w-full px-2 py-1 border border-gray-200 rounded text-sm resize-y"></textarea>
  </label>
  <label class="block">
    <span class="text-xs text-gray-500">{$t('annotationProperties.fontSize')}</span>
    <input type="number" value={selectedTextAnnotation.fontSize} min="8" max="72" oninput={(e) => scalarInput(e, selectedTextAnnotation!.fontSize, value => updateTextAnnotation(selectedTextAnnotation!.id, { fontSize: value }))} onblur={(e) => scalarInput(e, selectedTextAnnotation!.fontSize, value => updateTextAnnotation(selectedTextAnnotation!.id, { fontSize: value }))} step="any" class="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
  </label>
  <label class="block">
    <span class="text-xs text-gray-500">{$t('furnitureProperties.color')}</span>
    <div class="flex items-center gap-2">
      <input type="color" value={selectedTextAnnotation.color} oninput={(e) => updateTextAnnotation(selectedTextAnnotation!.id, { color: (e.target as HTMLInputElement).value })} class="w-8 h-6 rounded border border-gray-200 cursor-pointer" />
      <span class="text-xs text-gray-400">{selectedTextAnnotation.color}</span>
    </div>
  </label>
  <label class="block">
    <span class="text-xs text-gray-500">{$t('symbolProperties.rotation')}</span>
    <input type="number" value={selectedTextAnnotation.rotation} oninput={(e) => scalarInput(e, selectedTextAnnotation!.rotation, value => updateTextAnnotation(selectedTextAnnotation!.id, { rotation: value }))} onblur={(e) => scalarInput(e, selectedTextAnnotation!.rotation, value => updateTextAnnotation(selectedTextAnnotation!.id, { rotation: value }))} step="any" class="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
  </label>
  <label class="block">
    <span class="text-xs text-gray-500">X</span>
    <input type="number" value={selectedTextAnnotation.x} oninput={(e) => scalarInput(e, selectedTextAnnotation!.x, value => updateTextAnnotation(selectedTextAnnotation!.id, { x: value }))} onblur={(e) => scalarInput(e, selectedTextAnnotation!.x, value => updateTextAnnotation(selectedTextAnnotation!.id, { x: value }))} step="any" class="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
  </label>
  <label class="block">
    <span class="text-xs text-gray-500">Y</span>
    <input type="number" value={selectedTextAnnotation.y} oninput={(e) => scalarInput(e, selectedTextAnnotation!.y, value => updateTextAnnotation(selectedTextAnnotation!.id, { y: value }))} onblur={(e) => scalarInput(e, selectedTextAnnotation!.y, value => updateTextAnnotation(selectedTextAnnotation!.id, { y: value }))} step="any" class="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
  </label>
</div>
