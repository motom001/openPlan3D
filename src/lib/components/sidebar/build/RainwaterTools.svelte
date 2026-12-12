<script lang="ts">
  /**
   * Rainwater under Build (#343): a gutter drawn along the eave (a rainwater line), and a downpipe
   * or rain barrel placed like any object. Found where the house is drawn, not only in the objects.
   */
  import { t } from '$lib/i18n';
  import { chooseTool, placingFurnitureId, selectedTool } from '$lib/stores/project';
  import { chooseServiceLine, serviceLineMedium, serviceLineRun } from '$lib/stores/serviceLineDrawing';
  import ToolButton from './ToolButton.svelte';

  let { onchoose }: { onchoose?: () => void } = $props();
  const drawingGutter = $derived($selectedTool === 'line' && $serviceLineMedium === 'rain' && $serviceLineRun === 'eave');
  function drawGutter() {
    onchoose?.();
    chooseTool('line');
    chooseServiceLine({ id: 'water-rain', kind: 'water', medium: 'rain' });
    serviceLineRun.set('eave');
  }
  function place(id: string) {
    onchoose?.();
    chooseTool('furniture');
    placingFurnitureId.set(id);
  }
</script>

<h3 class="text-xs font-semibold text-gray-400 uppercase mb-2 mt-3">{$t('buildTools.rainwater')}</h3>
<ToolButton label={$t('buildTools.gutter')} help={$t('buildTools.gutterHelp')} active={drawingGutter} pressed={drawingGutter} onclick={drawGutter} data={{ 'data-gutter-tool': '' }}>
  {#snippet icon()}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h18"/><path d="M4 8a8 8 0 0 0 16 0"/></svg>{/snippet}
</ToolButton>
<ToolButton label={$t('buildTools.downpipe')} help={$t('buildTools.downpipeHelp')} active={$selectedTool === 'furniture' && $placingFurnitureId === 'downpipe'} onclick={() => place('downpipe')} data={{ 'data-downpipe-tool': '' }}>
  {#snippet icon()}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3h8"/><path d="M12 3v14"/><path d="M12 17l4 4"/></svg>{/snippet}
</ToolButton>
<ToolButton label={$t('buildTools.rainBarrel')} help={$t('buildTools.rainBarrelHelp')} active={$selectedTool === 'furniture' && $placingFurnitureId === 'rain_barrel'} onclick={() => place('rain_barrel')} data={{ 'data-rain-barrel-tool': '' }}>
  {#snippet icon()}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="7" ry="2"/><path d="M5 5v14c0 1.1 3.1 2 7 2s7-.9 7-2V5"/></svg>{/snippet}
</ToolButton>
