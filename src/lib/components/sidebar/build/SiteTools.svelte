<script lang="ts">
  /**
   * The Build tab on the plot's own level (#336): the plot's tools instead of the floor's. The
   * boundary, garden areas, other buildings, trees and hedges, and labels and measuring; no walls,
   * doors, columns or scan import.
   */
  import { t } from '$lib/i18n';
  import { entourageLabels } from '$lib/i18n/entourageLabels';
  import { get } from 'svelte/store';
  import { activateMeasurementTool, canvasCamX, canvasCamY, chooseTool, currentProject, placingEntourageId, placingFurnitureId, selectedTool } from '$lib/stores/project';
  import type { Tool } from '$lib/stores/project';
  import { addBuilding } from '$lib/stores/buildings';
  import { startBoundary } from '$lib/utils/boundaryEditing';
  import { addGardenArea, gardenAreas, AREA_STYLE } from '$lib/utils/gardenAreas';
  import { SITE_AREA_KINDS, type GardenAreaKind } from '$lib/utils/gardenAreaModel';
  import type { BuildingTemplate } from '$lib/utils/buildingTemplates';
  import ToolButton from './ToolButton.svelte';

  const noBoundary = $derived(($currentProject?.site?.boundary.length ?? 0) < 3);

  function addArea(kind: GardenAreaKind) {
    const count = gardenAreas(get(currentProject)).filter(a => a.kind === kind).length + 1;
    addGardenArea(kind, `${$t(`gardenArea.kind.${kind}`)} ${count}`, { x: get(canvasCamX), y: get(canvasCamY) });
  }

  const BUILDINGS: Exclude<BuildingTemplate, 'empty'>[] = ['carport', 'garage', 'shed'];
  /** A carport, garage or shed goes beside the house and opens, as Add building in the plot menu does. */
  function addOne(template: BuildingTemplate) {
    addBuilding($t(`buildingTemplates.${template}`), $t('buildings.firstName'), template);
  }

  const PLANTS = ['tree-deciduous', 'tree-conifer', 'shrub', 'hedge'] as const;
  function armPlant(id: string) {
    placingEntourageId.set($placingEntourageId === id ? null : id);
    selectedTool.set('select');
    placingFurnitureId.set(null);
  }

  function setTool(tool: Tool) {
    if (tool === 'measure' || tool === 'annotate') activateMeasurementTool(tool);
    else chooseTool(tool);
    placingFurnitureId.set(null);
  }

  const chip = 'flex items-center gap-1.5 rounded-lg border-2 border-gray-100 px-2 py-2 text-xs font-medium text-gray-600 hover:border-gray-200 hover:bg-gray-50 text-left';
</script>

<div class="space-y-1" data-site-tools>
  <h3 class="text-xs font-semibold text-gray-400 uppercase mb-2">{$t('site.boundary')}</h3>
  {#if noBoundary}
    <ToolButton label={$t('site.startBoundary')} help={$t('siteTools.boundaryHelp')} onclick={startBoundary} data={{ 'data-start-boundary': '' }}>
      {#snippet icon()}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 2"><rect x="3" y="4" width="18" height="16" rx="1"/></svg>{/snippet}
    </ToolButton>
  {:else}
    <p class="px-1 text-xs text-gray-400">{$t('siteTools.boundaryEdit')}</p>
  {/if}

  <h3 class="text-xs font-semibold text-gray-400 uppercase mb-2 mt-3">{$t('siteTools.areas')}</h3>
  <p class="px-1 pb-1 text-xs text-gray-400">{$t('siteTools.areasHelp')}</p>
  <div class="grid grid-cols-2 gap-2">
    {#each SITE_AREA_KINDS as kind (kind)}
      <button class={chip} data-add-garden-area={kind} onclick={() => addArea(kind)}>
        <span class="w-3 h-3 shrink-0 rounded-sm border" style="background: {AREA_STYLE[kind].fill}; border-color: {AREA_STYLE[kind].stroke}" aria-hidden="true"></span>
        <span class="min-w-0 truncate" title={$t(`gardenArea.kind.${kind}`)}>{$t(`gardenArea.kind.${kind}`)}</span>
      </button>
    {/each}
  </div>

  <h3 class="text-xs font-semibold text-gray-400 uppercase mb-2 mt-3">{$t('siteTools.buildings')}</h3>
  <div class="grid grid-cols-2 gap-2">
    {#each BUILDINGS as template (template)}
      <button class={chip} data-add-building={template} onclick={() => addOne(template)}>{$t(`buildingTemplates.${template}`)}</button>
    {/each}
  </div>

  <h3 class="text-xs font-semibold text-gray-400 uppercase mb-2 mt-3">{$t('siteTools.plants')}</h3>
  <div class="grid grid-cols-2 gap-2">
    {#each PLANTS as id (id)}
      <button class="{chip} {$placingEntourageId === id ? 'border-blue-400! bg-blue-50' : ''}" aria-pressed={$placingEntourageId === id} data-site-plant={id} onclick={() => armPlant(id)}>
        <span aria-hidden="true">{id === 'hedge' ? '🌿' : id === 'shrub' ? '🌱' : '🌳'}</span>
        {$t(entourageLabels[id])}
      </button>
    {/each}
  </div>

  <h3 class="text-xs font-semibold text-gray-400 uppercase mb-2 mt-3">{$t('buildTools.annotateMeasure')}</h3>
  <ToolButton label={$t('buildTools.text')} help={$t('buildTools.textHelp')} active={$selectedTool === 'text'} onclick={() => setTool('text')}>
    {#snippet icon()}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7V4h16v3"/><line x1="12" y1="4" x2="12" y2="20"/><line x1="8" y1="20" x2="16" y2="20"/></svg>{/snippet}
  </ToolButton>
  <ToolButton label={$t('buildTools.dimension')} help={$t('buildTools.dimensionHelp')} active={$selectedTool === 'annotate'} onclick={() => setTool('annotate')}>
    {#snippet icon()}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><line x1="16" y1="5" x2="22" y2="5"/><line x1="19" y1="2" x2="19" y2="8"/><line x1="3" y1="12" x2="12" y2="12"/></svg>{/snippet}
  </ToolButton>
  <ToolButton label={$t('buildTools.measure')} help={$t('buildTools.measureHelp')} active={$selectedTool === 'measure'} onclick={() => setTool('measure')}>
    {#snippet icon()}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h5l2-7 4 14 2-7h7"/></svg>{/snippet}
  </ToolButton>
</div>
