<script lang="ts">
  import PropertyHeading from './PropertyHeading.svelte';
  import DimensionField from './DimensionField.svelte';
  // Properties of a window. Moved out of PropertiesPanel.svelte; behaviour unchanged.
  import type { Floor, Wall, Window as Win } from '$lib/models/types';
  import { t } from '$lib/i18n';
  import { updateWindow } from '$lib/stores/project';
  import { openingDistances, openingPositionForDistance, type OpeningSide } from '$lib/utils/openingClearDistance';
  import { projectSettings } from '$lib/stores/settings';
  import { displayLength, lengthUnit, dimensionInput as typedLength, scalarInput } from './lengthInput';
  let settings = $derived($projectSettings);
  const displayValue = (cm: number) => displayLength(cm, settings.units);
  const unitLabel = () => lengthUnit(settings.units);
  const dimensionInput = (e: Event, current: number, save: (cm: number) => void, zeroAllowed = false, max = Infinity) =>
    typedLength(e, current, save, settings.units, zeroAllowed, max);
  let { selectedWindow, floor, is3D = false }: { selectedWindow: Win; floor: Floor; is3D?: boolean } = $props();
  let selectedWindowWall = $derived(floor.walls.find(w => w.id === selectedWindow.wallId) ?? null);
  // Distances follow Measure walls: clear distances in Edge to edge mode.
  const distancesOf = (wall: Wall | null, opening: { position: number; width: number } | null) =>
    wall && opening ? openingDistances(wall, opening, floor.walls, settings.wallMeasureMode) : null;
  let windowDistances = $derived(distancesOf(selectedWindowWall, selectedWindow));
  let windowDistFromA = $derived(windowDistances?.fromA ?? 0);
  let windowDistFromB = $derived(windowDistances?.fromB ?? 0);
  // A typed distance becomes the stated one.
  function onOpeningDistance(e: Event, side: OpeningSide) {
    const wall = selectedWindowWall, opening = selectedWindow;
    const stated = distancesOf(wall, opening);
    if (!wall || !stated) return;
    dimensionInput(e, side === 'A' ? stated.fromA : stated.fromB, value => {
      const position = openingPositionForDistance(wall, opening, floor.walls, settings.wallMeasureMode, side, value);
      if (position !== null) updateWindow(opening.id, { position });
    }, true, stated.max + (stated.clear ? 0.13 : 0)); // a rounded inch reading of the largest distance still fits
  }
  const onWindowDistFromA = (e: Event) => onOpeningDistance(e, 'A');
  const onWindowDistFromB = (e: Event) => onOpeningDistance(e, 'B');

  const onWindowType = (e: Event) => updateWindow(selectedWindow.id, { type: (e.target as HTMLSelectElement).value as Win['type'] });
  const onWindowWidth = (e: Event) => dimensionInput(e, selectedWindow.width, value => updateWindow(selectedWindow.id, { width: value }));
  const onWindowHeight = (e: Event) => dimensionInput(e, selectedWindow.height, value => updateWindow(selectedWindow.id, { height: value }));
  const onWindowSill = (e: Event) => dimensionInput(e, selectedWindow.sillHeight ?? 90, value => updateWindow(selectedWindow.id, { sillHeight: value }), true);
</script>

<PropertyHeading icon="🪟" iconClass="bg-cyan-100" title={$t('openingProperties.window')} />
<div class="space-y-3">
  <label class="block">
    <span class="text-xs text-gray-500">{$t('openingProperties.type')}</span>
    <select value={selectedWindow.type ?? 'standard'} onchange={onWindowType} class="w-full px-2 py-1 border border-gray-200 rounded text-sm">
      <option value="standard">{$t('openingCatalog.standard')}</option>
      <option value="fixed">{$t('openingCatalog.fixed')}</option>
      <option value="casement">{$t('openingCatalog.casement')}</option>
      <option value="sliding">{$t('openingCatalog.sliding')}</option>
      <option value="bay">{$t('openingCatalog.bay')}</option>
    </select>
  </label>
  <DimensionField label={$t('openingProperties.width')} value={selectedWindow.width} onedit={onWindowWidth} min="0" />
  <DimensionField label={$t(windowDistances?.clear ? 'openingProperties.fromAEdge' : 'openingProperties.fromA')} labelTitle={windowDistances?.clear ? $t('openingProperties.fromEdgeHelp') : undefined} value={windowDistFromA} onedit={onWindowDistFromA} />
  <DimensionField label={$t(windowDistances?.clear ? 'openingProperties.fromBEdge' : 'openingProperties.fromB')} labelTitle={windowDistances?.clear ? $t('openingProperties.fromEdgeHelp') : undefined} value={windowDistFromB} onedit={onWindowDistFromB} />
  {#if windowDistances?.clear}<p class="text-xs text-gray-500">{$t('openingProperties.fromEdgeHelp')}</p>{/if}
  <DimensionField label={$t('openingProperties.height')} value={selectedWindow.height} onedit={onWindowHeight} />
  <DimensionField label={$t('openingProperties.sill')} value={selectedWindow.sillHeight} onedit={onWindowSill} />
</div>

