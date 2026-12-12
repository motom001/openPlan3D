<script lang="ts">
  import PropertyHeading from './PropertyHeading.svelte';
  // Properties of the floor's background image. Moved out of PropertiesPanel.svelte; behaviour unchanged.
  import type { BackgroundImage } from '$lib/models/types';
  import { t } from '$lib/i18n';
  import { updateBackgroundImage, setBackgroundImage, calibrationMode, calibrationPoints, selectedTool } from '$lib/stores/project';
  import { loadImageSize, backgroundAnchorPoint, positionForAnchor, type BackgroundAnchor, type ImageSize } from '$lib/utils/backgroundImageFit';
  import { lengthToCm } from './lengthInput';
  import { projectSettings } from '$lib/stores/settings';
  import { displayLength, lengthUnit, dimensionInput as typedLength, scalarInput } from './lengthInput';
  let settings = $derived($projectSettings);
  const displayValue = (cm: number) => displayLength(cm, settings.units);
  const unitLabel = () => lengthUnit(settings.units);
  const dimensionInput = (e: Event, current: number, save: (cm: number) => void, zeroAllowed = false, max = Infinity) =>
    typedLength(e, current, save, settings.units, zeroAllowed, max);
  let { image, is3D = false }: { image: BackgroundImage; is3D?: boolean } = $props();
  // Position: X/Y state where a reference point of the image is on the rulers.
  // The lower left corner needs the image's pixel size; until that is known the centre is used.
  let bgSource = $derived(image.dataUrl);
  let bgSize = $state<ImageSize | null>(null);
  let bgAnchor = $state<BackgroundAnchor>('lowerLeft');
  $effect(() => {
    const source = bgSource;
    bgSize = null;
    if (!source) return;
    let current = true;
    loadImageSize(source).then(size => { if (current) bgSize = size; });
    return () => { current = false; };
  });
  let bgReference = $derived<BackgroundAnchor>(bgSize ? bgAnchor : 'center');
  let bgPoint = $derived(backgroundAnchorPoint(image, bgSize ?? { width: 0, height: 0 }, bgReference));
  function onBackgroundCoordinate(e: Event, axis: 'x' | 'y') {
    const input = e.target as HTMLInputElement;
    const value = lengthToCm(input.valueAsNumber, settings.units);
    if (input.value.trim() && input.validity.valid && Number.isFinite(value)) {
      if (input.valueAsNumber !== displayValue(bgPoint[axis])) updateBackgroundImage({
        position: positionForAnchor(image, bgSize ?? { width: 0, height: 0 }, bgReference, { ...bgPoint, [axis]: value }),
      });
    } else input.value = String(displayValue(bgPoint[axis]));
  }
  function toggleBackgroundFit() {
    const start = !$calibrationMode;
    calibrationPoints.set([]);
    if (start) selectedTool.set('select');
    calibrationMode.set(start);
  }
</script>

<div class="mt-4 pt-3 border-t border-gray-200">
  <PropertyHeading icon="🖼️" iconClass="bg-blue-100" title={$t('backgroundProperties.heading')} />
  <div class="space-y-3">
    <label class="block">
      <span class="text-xs text-gray-500">{$t('backgroundProperties.opacity')}</span>
      <input type="range" min="0.05" max="1" step="0.05" value={image.opacity} oninput={(e) => updateBackgroundImage({ opacity: Number((e.target as HTMLInputElement).value) })} class="w-full" />
    </label>
    <label class="block">
      <span class="text-xs text-gray-500">{$t('backgroundProperties.scale')}</span>
      <input type="range" min="0.1" max="5" step="0.05" value={image.scale} oninput={(e) => updateBackgroundImage({ scale: Number((e.target as HTMLInputElement).value) })} class="w-full" />
    </label>
    <label class="block">
      <span class="text-xs text-gray-500">{$t('backgroundProperties.rotation')}</span>
      <input type="number" value={image.rotation} oninput={(e) => scalarInput(e, image.rotation, value => updateBackgroundImage({ rotation: value }))} onblur={(e) => scalarInput(e, image.rotation, value => updateBackgroundImage({ rotation: value }))} step="any" class="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
    </label>
    <fieldset class="space-y-2">
      <legend class="text-xs text-gray-500">{$t('backgroundProperties.position')}</legend>
      <select aria-label={$t('backgroundProperties.reference')} bind:value={bgAnchor} class="w-full px-2 py-1 border border-gray-200 rounded text-sm">
        <option value="lowerLeft" disabled={!bgSize}>{$t('backgroundProperties.lowerLeft')}</option>
        <option value="center">{$t('backgroundProperties.center')}</option>
      </select>
      {#if bgPoint}
        <div class="grid grid-cols-2 gap-2">
          {#each ['x', 'y'] as const as axis}
            <label class="block">
              <span class="text-xs text-gray-500">{axis.toUpperCase()} ({unitLabel()})</span>
              <input type="number" step="any" data-background-coordinate={axis} value={displayValue(bgPoint[axis])} onchange={(e) => onBackgroundCoordinate(e, axis)} class="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
            </label>
          {/each}
        </div>
      {/if}
    </fieldset>
    <div class="flex gap-2">
      <button
        onclick={() => updateBackgroundImage({ locked: !image.locked })}
        class="flex-1 px-2 py-1.5 border rounded text-sm {image.locked ? 'bg-amber-100 border-amber-400 text-amber-700' : 'border-gray-200 hover:bg-gray-50'}"
      >{image.locked ? $t('symbolProperties.locked') : $t('symbolProperties.unlocked')}</button>
      <button
        onclick={toggleBackgroundFit}
        disabled={is3D}
        aria-pressed={$calibrationMode}
        title={$t('backgroundProperties.fitHelp')}
        class="flex-1 px-2 py-1.5 border rounded text-sm disabled:opacity-50 {$calibrationMode ? 'bg-blue-100 border-blue-400 text-blue-700' : 'border-gray-200 hover:bg-gray-50'}"
      >📏 {$t('backgroundProperties.fit')}</button>
    </div>
    <p class="text-xs text-gray-500">{$t(image.locked ? 'backgroundProperties.lockedHint' : 'backgroundProperties.moveHint')}</p>
    <button
      onclick={() => setBackgroundImage(undefined)}
      class="w-full px-2 py-1.5 border border-red-300 rounded text-sm text-red-600 hover:bg-red-50"
    >{$t('backgroundProperties.remove')}</button>
  </div>
</div>
