<script lang="ts">
  /**
   * The "Topic" menu (DomusVox #502): one tick row per topic the host sent, and "Everything".
   * A plain menu like the host's "Display" menu; shown only when the host sent topics.
   */
  import { onMount } from 'svelte';
  import { t } from '$lib/i18n';
  import { activeTopic, chooseTopic, hostTopics, topicNote } from '$lib/stores/topics';

  let open = $state(false);
  let root: HTMLDivElement | undefined = $state();
  let said = $state('');

  onMount(() => {
    const outside = (e: MouseEvent) => { if (open && root && !root.contains(e.target as Node)) open = false; };
    const escape = (e: KeyboardEvent) => { if (open && e.key === 'Escape') open = false; };
    document.addEventListener('click', outside, true);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('click', outside, true); document.removeEventListener('keydown', escape); };
  });

  function pick(id: string | null) {
    chooseTopic(id);
    open = false;
    const note = $topicNote;
    said = note
      ? $t('topics.note', { name: note.name, on: note.on.map(kind => $t(`serviceLines.kind.${kind}`)).join(', ') || '–', off: note.off })
      : $t('topics.noteAll');
  }

  const row = 'w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2';
</script>

{#if $hostTopics.length > 0}
  <div class="relative flex items-center gap-1" bind:this={root} data-topic-menu>
    <span class="text-xs text-white/70 max-md:hidden" aria-hidden="true">{$t('topics.label')}</span>
    <button
      onclick={() => { open = !open; }}
      class="flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold transition-colors {open ? 'bg-white/20 text-white' : 'text-white/90 hover:bg-white/10 hover:text-white'}"
      aria-label={$t('topics.menu', { name: $activeTopic?.name ?? $t('topics.all') })}
      aria-expanded={open}
      aria-haspopup="true"
    >
      {$activeTopic?.name ?? $t('topics.all')}
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
    </button>
    {#if open}
      <div data-popup="menu" role="group" aria-label={$t('topics.label')} class="absolute left-0 top-full mt-1 bg-white rounded-lg shadow-lg border border-gray-200 py-1 w-56 z-50">
        <div class="px-3 pt-1 pb-1 text-xs text-gray-500">{$t('topics.label')}</div>
        <button class={row} aria-pressed={!$activeTopic} onclick={() => pick(null)}>
          <span class="w-4 text-blue-700" aria-hidden="true">{!$activeTopic ? '✓' : ''}</span>{$t('topics.all')}
        </button>
        {#each $hostTopics as topic (topic.id)}
          <button class={row} aria-pressed={$activeTopic?.id === topic.id} data-topic={topic.id} onclick={() => pick(topic.id)}>
            <span class="w-4 text-blue-700" aria-hidden="true">{$activeTopic?.id === topic.id ? '✓' : ''}</span>{topic.name}
          </button>
        {/each}
      </div>
    {/if}
    <span role="status" class="sr-only">{said}</span>
  </div>
{/if}
