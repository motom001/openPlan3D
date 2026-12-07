<script lang="ts">
  import type { ServiceLine } from '$lib/models/types';
  import { t } from '$lib/i18n';
  import { updateServiceLine } from '$lib/stores/project';
  import { hostConnections, connectionsFor } from '$lib/stores/hostConnections';

  /** Which connection a service line carries (#236); only shown when a host offers connections. */
  let { line }: { line: ServiceLine } = $props();
  const choices = $derived(connectionsFor($hostConnections, line.kind));
  const lost = $derived(line.connection !== undefined && !choices.some(c => c.id === line.connection));
</script>

{#if $hostConnections.length > 0 || line.connection}
  <label class="flex items-center gap-2">
    <span class="w-20 shrink-0">{$t('serviceLines.connection')}</span>
    <select class="flex-1 min-w-0 border border-gray-200 rounded px-1 py-0.5" value={line.connection ?? ''}
      onchange={(ev) => { const v = (ev.currentTarget as HTMLSelectElement).value; updateServiceLine(line.id, { connection: v || undefined }); }}>
      <option value="">{$t('serviceLines.connectionNone')}</option>
      {#if lost && line.connection}
        <option value={line.connection}>{$hostConnections.find(c => c.id === line.connection)?.label ?? $t('serviceLines.connectionUnknown')}</option>
      {/if}
      {#each choices as c (c.id)}<option value={c.id}>{c.label}</option>{/each}
    </select>
  </label>
{/if}
