<script lang="ts">
  /**
   * "Layers: 9 of 11", the step after the floor in the top bar (#347): ticks for what the plan and
   * 3D show, opening where it was clicked. The Elements list with single parts stays one click away
   * ("Single elements …"). Replaces the "33 elements" button in the status bar (#193, #346).
   */
  import { onMount } from 'svelte';
  import { t, type TranslationKey } from '$lib/i18n';
  import { activeFloor, currentProject, layerVisibility, serviceLineLayers } from '$lib/stores/project';
  import { projectSettings } from '$lib/stores/settings';
  import { elementsOpen } from '$lib/stores/panelState';
  import { getFloorBelow } from '$lib/utils/floors';
  import { SERVICE_LINE_KINDS, SERVICE_LINE_COLORS } from '$lib/utils/serviceLines';
  import { allLayers, layerChoices, layerCount, type LayerChoice, type PlanLayerKey } from '$lib/utils/layerChoices';

  const LABELS: Record<PlanLayerKey, TranslationKey> = {
    walls: 'layers.walls', doors: 'layers.doors', windows: 'layers.windows', stairs: 'layers.stairs', columns: 'layers.columns',
    roomLabels: 'layerVisibility.roomLabels', furniture: 'layers.furniture', entourage: 'layers.entourage',
    annotations: 'layerVisibility.dimensions', measurements: 'layers.measurements', guides: 'layers.guides',
    textAnnotations: 'layers.textAnnotations', floorBelow: 'layerVisibility.below',
  };

  const below = $derived(getFloorBelow($currentProject));
  const lineKinds = $derived(SERVICE_LINE_KINDS.filter(kind => $activeFloor?.serviceLines?.some(line => line.kind === kind)));
  const choices = $derived(layerChoices({ layers: $layerVisibility, lines: $serviceLineLayers, automaticDimensions: $projectSettings.showDimensions, lineKinds, hasFloorBelow: !!below }));
  const count = $derived(layerCount(choices));

  function label(choice: LayerChoice): string {
    if (choice.kind === 'automaticDimensions') return $t('layerVisibility.automaticDimensions');
    if (choice.kind === 'line') return $t(`serviceLines.kind.${choice.key}` as TranslationKey);
    if (choice.key === 'floorBelow' && below) return $t('layerVisibility.belowNamed', { name: below.name });
    return $t(LABELS[choice.key]);
  }
  function set(choice: LayerChoice, on: boolean) {
    if (choice.kind === 'automaticDimensions') projectSettings.update(s => ({ ...s, showDimensions: on }));
    else if (choice.kind === 'line') serviceLineLayers.update(v => ({ ...v, [choice.key]: on }));
    else layerVisibility.update(v => ({ ...v, [choice.key]: on }));
  }
  function setAll(on: boolean) {
    const next = allLayers({ layers: $layerVisibility, lines: $serviceLineLayers, lineKinds }, on);
    layerVisibility.set(next.layers);
    serviceLineLayers.set(next.lines);
    projectSettings.update(s => ({ ...s, showDimensions: next.automaticDimensions }));
  }

  let open = $state(false);
  let root: HTMLDivElement | undefined = $state();
  onMount(() => {
    const outside = (e: MouseEvent) => { if (open && root && !root.contains(e.target as Node)) open = false; };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape' && open) open = false; };
    document.addEventListener('click', outside, true);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('click', outside, true);
      document.removeEventListener('keydown', escape, true);
    };
  });

  const small = 'rounded px-2 py-0.5 text-xs text-blue-700 hover:bg-blue-50';
</script>

<div class="relative flex items-center" bind:this={root} data-layers-menu>
  <button
    onclick={() => { open = !open; }}
    class="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded border border-white/20 px-2 py-1 text-xs transition-colors {open ? 'bg-white/20 text-white' : 'text-white/80 hover:text-white hover:bg-white/10'}"
    title={$t('layersMenu.hint')}
    aria-expanded={open}
    aria-haspopup="true"
    aria-label={$t('layersMenu.button', { on: count.on, all: count.all })}
    data-layers-toggle
  >
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/></svg>
    <!-- Below 1800 px the top bar is full: the count alone, below 1024 px or on touch below 1536 px the icon; the words stay in the button's name. -->
    <span class="hidden min-[1800px]:inline" aria-hidden="true">{$t('layersMenu.button', { on: count.on, all: count.all })}</span>
    <span class="max-lg:hidden min-[1800px]:hidden max-2xl:pointer-coarse:hidden" aria-hidden="true">{count.on}/{count.all}</span>
    <svg class="shrink-0" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
  </button>
  {#if open}
    <div data-popup="menu" class="absolute left-0 top-full mt-1 bg-white rounded-lg shadow-lg border border-gray-200 py-1 w-64 z-50 max-h-[70vh] overflow-y-auto">
      <div class="flex items-center gap-1 px-3 pt-1 pb-1">
        <span class="flex-1 text-xs text-gray-500" id="layers-menu-label">{$t('layersMenu.title')}</span>
        <button class={small} onclick={() => setAll(true)}>{$t('layersMenu.all')}</button>
        <button class={small} onclick={() => setAll(false)}>{$t('layersMenu.none')}</button>
      </div>
      <div role="group" aria-labelledby="layers-menu-label">
        {#each choices as choice (choice.kind + ':' + ('key' in choice ? choice.key : ''))}
          {@const disabled = choice.kind === 'layer' && choice.disabled}
          <label class="flex items-center gap-2 px-3 py-1.5 text-sm text-gray-700 {disabled ? 'opacity-40' : 'hover:bg-gray-100 cursor-pointer'}">
            <input type="checkbox" class="accent-blue-600 w-3.5 h-3.5" checked={choice.shown} {disabled} onchange={(e) => set(choice, e.currentTarget.checked)} />
            {#if choice.kind === 'line'}<span class="w-2.5 h-2.5 rounded-full shrink-0" style="background: {SERVICE_LINE_COLORS[choice.key]}" aria-hidden="true"></span>{/if}
            <span class="truncate">{label(choice)}</span>
          </label>
        {/each}
      </div>
      <hr class="my-1 border-gray-100" />
      <button class="w-full px-3 py-2 text-sm text-blue-700 hover:bg-gray-100 text-left" aria-pressed={$elementsOpen} data-elements-toggle
        onclick={() => { open = false; elementsOpen.set(true); }}>{$t('layersMenu.elements')}</button>
    </div>
  {/if}
</div>
