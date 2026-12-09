<script lang="ts">
  import { t } from '$lib/i18n';
  import { hostLinks, openHostLink } from '$lib/stores/hostLinks';

  // What the embedding host keeps about the selected element (embed message `links`), such as the
  // fuse box a drawn box stands for: one button each, which opens it in the host.
  let { elementId }: { elementId: string | null } = $props();
  const links = $derived(elementId ? $hostLinks.filter(link => link.element === elementId) : []);
</script>

{#if links.length > 0}
  <nav class="mb-3 space-y-1" aria-label={$t('hostLinks.title')} data-testid="host-links">
    <p class="text-xs text-gray-500">{$t('hostLinks.title')}</p>
    {#each links as link (link.id)}
      <button type="button" onclick={() => openHostLink(link)}
        class="w-full flex items-center gap-2 px-2 py-1.5 border border-blue-200 bg-blue-50 text-blue-700 rounded text-sm text-left hover:bg-blue-100 transition-colors">
        <span class="flex-1 min-w-0 break-words">{link.label}</span><span aria-hidden="true">→</span>
      </button>
    {/each}
  </nav>
{/if}
