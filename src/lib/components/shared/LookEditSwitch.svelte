<script lang="ts">
  /**
   * One switch with one wording for 2D and 3D (#129): "Look" moves only the view, "Edit" selects
   * and changes things. 2D maps Look to pan mode; 3D maps Edit to its edit mode.
   */
  import { t } from '$lib/i18n';

  let { editing, onchange, tone = 'bar', keys }: {
    editing: boolean;
    onchange: (editing: boolean) => void;
    /** `bar`: on the dark top bar. `viewer`: over the 3D view. */
    tone?: 'bar' | 'viewer';
    /** Keyboard shortcuts to name in the tooltips, where the view has them. */
    keys?: { look: string; edit: string };
  } = $props();

  const hint = (text: string, key?: string) => key ? `${text} (${key})` : text;
  const options = $derived([
    { edit: false, label: $t('lookEdit.look'), title: hint($t('lookEdit.lookHint'), keys?.look) },
    { edit: true, label: $t('lookEdit.edit'), title: hint($t('lookEdit.editHint'), keys?.edit) },
  ]);
</script>

<div
  data-look-edit
  role="group"
  aria-label={$t('lookEdit.title')}
  class="flex rounded-full p-0.5 {tone === 'bar' ? 'bg-white/15' : 'bg-black/70 shadow-lg'}"
>
  {#each options as option (option.edit)}
    {@const active = option.edit === editing}
    <button
      type="button"
      class="{tone === 'bar' ? 'px-2' : 'px-2.5'} py-1 text-xs font-semibold rounded-full transition-colors inline-flex items-center gap-1 {active ? (tone === 'bar' ? 'bg-white text-slate-800' : 'bg-blue-600 text-white') : 'text-white/80 hover:text-white'}"
      aria-pressed={active}
      title={option.title}
      onclick={() => onchange(option.edit)}
    >
      <!-- The top bar is tight on a 1280 px tablet: words only there. -->
      {#if tone === 'viewer' && option.edit}
        <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
      {:else if tone === 'viewer'}
        <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>
      {/if}
      {option.label}
    </button>
  {/each}
</div>
