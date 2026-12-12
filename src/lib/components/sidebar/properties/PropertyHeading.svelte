<script lang="ts">
  // The one heading every element's properties start with: a small coloured symbol, the title, and room
  // on the right for a control such as the lock.
  import type { Snippet } from 'svelte';
  let { icon, iconClass, title, children }: { icon: string; iconClass: string; title: string; children?: Snippet } = $props();
</script>

<h3 class="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
  <span class="w-6 h-6 {iconClass} rounded flex items-center justify-center text-xs">{icon}</span>
  {title}
  {@render children?.()}
</h3>
