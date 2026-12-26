<script lang="ts">
  /**
   * The floor plan templates inside an embedded editor (#213): the host asked with
   * `start: 'templates'`. A template fills the active floor; "Start empty" just closes.
   * On a floor with a locked outline only the templates that fit into it are offered.
   */
  import { get } from 'svelte/store';
  import { t } from '$lib/i18n';
  import { templateLabels } from '$lib/i18n/templateLabels';
  import { houseTemplates, type HouseTemplate } from '$lib/utils/houseTemplates';
  import { activeFloor, fillFloorFromTemplate } from '$lib/stores/project';
  import { embedTemplateOffer } from '$lib/services/embedMode';
  import { outlineWalls, templateInOutline } from '$lib/utils/templateInOutline';
  import { modalDialog } from '$lib/utils/modalDialog';

  const close = () => embedTemplateOffer.set(false);
  const outline = outlineWalls(get(activeFloor));
  const offered = outline ? houseTemplates.filter(template => templateInOutline(template.create().floors[0], outline)) : houseTemplates;
  function choose(template: HouseTemplate) {
    fillFloorFromTemplate(template.create());
    close();
  }
</script>

<dialog
  use:modalDialog
  class="modal-overlay fixed inset-0 bg-black/50 flex items-center justify-center z-50"
  aria-labelledby="embed-templates-title"
  oncancel={(e) => { e.preventDefault(); close(); }}
>
  <div class="bg-white rounded-2xl shadow-2xl p-6 max-w-xl w-full mx-4 max-h-[85vh] overflow-y-auto">
    <h2 id="embed-templates-title" class="text-xl font-bold text-gray-800 mb-1">{$t('welcome.templatesTitle')}</h2>
    <p class="text-sm text-gray-500 mb-4">{$t(!outline ? 'welcome.templatesSubtitle' : offered.length ? 'embed.templatesOutline' : 'embed.templatesNoFit')}</p>
    <ul class="space-y-3">
      {#each offered as template (template.name)}
        <li>
          <button
            type="button"
            onclick={() => choose(template)}
            class="w-full flex items-center gap-4 p-4 rounded-xl border-2 border-gray-200 hover:border-blue-400 hover:bg-blue-50 transition-all text-left"
          >
            <span class="text-3xl" aria-hidden="true">{template.icon}</span>
            <span class="flex-1 min-w-0">
              <span class="block font-semibold text-gray-800">{templateLabels[template.name] ? $t(templateLabels[template.name].name) : template.name}</span>
              <span class="block text-xs text-gray-500">{templateLabels[template.name] ? $t(templateLabels[template.name].description) : template.description}</span>
            </span>
            {#if !outline}<span class="text-xs font-medium text-blue-600 bg-blue-50 px-2 py-1 rounded-lg shrink-0">{template.area}</span>{/if}
          </button>
        </li>
      {/each}
    </ul>
    <div class="mt-4 flex justify-end">
      <button type="button" onclick={close} class="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50">
        {$t('embed.templatesEmpty')}
      </button>
    </div>
  </div>
</dialog>
