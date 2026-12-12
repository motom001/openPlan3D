<script lang="ts">
  /**
   * Room templates in the Build tab (#339): shapes (rectangle, L, T, U) and furnished rooms, put in
   * the middle of the view or dragged onto the plan. Folds away; the choice is kept in this browser.
   * Was the separate Rooms tab.
   */
  import { t } from '$lib/i18n';
  import { roomPresetLabels, roomTemplateLabels } from '$lib/i18n/roomLabels';
  import { get } from 'svelte/store';
  import { canvasCamX, canvasCamY } from '$lib/stores/project';
  import { roomPresets } from '$lib/utils/roomPresets';
  import { roomTemplates, placeRoomTemplate } from '$lib/utils/roomTemplates';

  const KEY = 'o3d_room_templates_open';
  let open = $state(readOpen());
  function readOpen(): boolean {
    try { return localStorage.getItem(KEY) !== 'false'; } catch { return true; }
  }
  function toggle() {
    open = !open;
    try { localStorage.setItem(KEY, String(open)); } catch { /* kept for this session */ }
  }

  function place(presetId: string, templateName?: string) {
    const preset = roomPresets.find(p => p.id === presetId);
    if (!preset) return;
    const template = templateName ? roomTemplates.find(entry => entry.name === templateName) ?? null : null;
    placeRoomTemplate(preset, { x: get(canvasCamX), y: get(canvasCamY) }, template);
  }

  const ICONS: Record<string, string> = { 'Living Room': '🛋️', Bedroom: '🛏️', Kitchen: '🍳', Bathroom: '🛁', Office: '🖥️', 'Dining Room': '🍽️' };
</script>

<button class="w-full flex items-center justify-between px-1 py-2 mt-3" onclick={toggle} aria-expanded={open} data-room-templates-toggle>
  <span class="text-xs font-semibold text-gray-400 uppercase">{$t('buildTools.roomTemplates')}</span>
  <span class="text-gray-400 text-xs" aria-hidden="true">{open ? '▼' : '▶'}</span>
</button>
{#if open}
  <div class="space-y-2" data-room-templates>
    <p class="text-xs text-gray-400">{$t('roomChoices.presetsHelp')}</p>
    <div class="grid grid-cols-2 gap-2">
      {#each roomPresets as preset (preset.id)}
        <button
          class="flex flex-col items-center gap-1.5 p-3 rounded-lg border-2 border-gray-100 hover:border-blue-300 hover:bg-blue-50 transition-colors cursor-grab active:cursor-grabbing"
          onclick={() => place(preset.id)}
          draggable="true"
          ondragstart={(e) => { e.dataTransfer?.setData('application/o3d-type', 'room'); e.dataTransfer?.setData('application/o3d-id', preset.id); }}
        >
          <div class="w-12 h-12 rounded-lg bg-gray-50 flex items-center justify-center text-2xl font-mono">{preset.icon}</div>
          <span class="text-xs font-medium text-gray-600">{roomPresetLabels[preset.id] ? $t(roomPresetLabels[preset.id]) : preset.name}</span>
        </button>
      {/each}
    </div>
    <h4 class="text-xs font-semibold text-gray-400 uppercase pt-2">{$t('roomChoices.templates')}</h4>
    <p class="text-xs text-gray-400">{$t('roomChoices.templatesHelp')}</p>
    <div class="grid grid-cols-2 gap-2">
      {#each roomTemplates as tmpl (tmpl.name)}
        <button
          class="flex flex-col items-center gap-1.5 p-3 rounded-lg border-2 border-gray-100 hover:border-green-300 hover:bg-green-50 transition-colors cursor-grab active:cursor-grabbing"
          onclick={() => place(tmpl.presetId, tmpl.name)}
          draggable="true"
          ondragstart={(e) => { e.dataTransfer?.setData('application/o3d-type', 'room-template'); e.dataTransfer?.setData('application/o3d-id', tmpl.name); }}
        >
          <div class="w-12 h-12 rounded-lg bg-green-50 flex items-center justify-center text-lg">{ICONS[tmpl.name] ?? '🏠'}</div>
          <span class="text-xs font-medium text-gray-600">{roomTemplateLabels[tmpl.name] ? $t(roomTemplateLabels[tmpl.name]) : tmpl.name}</span>
          <span class="text-[10px] text-gray-400">{$t(tmpl.furniture.length === 1 ? 'roomChoices.item' : 'roomChoices.items', { count: tmpl.furniture.length })}</span>
        </button>
      {/each}
    </div>
  </div>
{/if}
