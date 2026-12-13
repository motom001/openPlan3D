<script lang="ts">
  /**
   * One tool in the Build tab: an icon, its name, an optional key and a line of help. Shared by the
   * floor's tools and the plot's (#339, #336), so both look and behave the same.
   */
  import type { Snippet } from 'svelte';
  let { label, help, keyHint, active = false, pressed, onclick, icon, data, drag }: {
    label: string;
    help?: string;
    keyHint?: string;
    active?: boolean;
    /** Set for tools that stay armed (aria-pressed); left out for one-off actions. */
    pressed?: boolean;
    onclick: (event: MouseEvent) => void;
    icon: Snippet;
    /** A data attribute name for tests and hosts, e.g. "data-site-tool". */
    data?: Record<string, string>;
    /** Lets the tool be dragged onto the plan too, as [type, id] for the canvas drop (doors, windows). */
    drag?: [string, string];
  } = $props();
</script>

<button
  class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors {active ? 'bg-blue-50 text-slate-800 ring-1 ring-blue-200' : 'hover:bg-gray-50 text-gray-700'}"
  aria-pressed={pressed}
  {onclick}
  draggable={drag ? 'true' : undefined}
  ondragstart={drag ? (e) => { e.dataTransfer?.setData('application/o3d-type', drag[0]); e.dataTransfer?.setData('application/o3d-id', drag[1]); } : undefined}
  {...data}
>
  <div class="w-9 h-9 shrink-0 rounded-lg bg-gray-100 flex items-center justify-center {active ? 'bg-blue-100' : ''}">
    {@render icon()}
  </div>
  <div class="text-left min-w-0">
    <div class="font-medium">{label}{#if keyHint}{' '}<span class="text-gray-400 text-xs ml-1">{keyHint}</span>{/if}</div>
    {#if help}<div class="text-xs text-gray-400">{help}</div>{/if}
  </div>
</button>
