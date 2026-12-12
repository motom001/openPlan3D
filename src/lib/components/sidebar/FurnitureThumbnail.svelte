<script lang="ts">
  import { getModelFile, isModelMirrored } from '$lib/utils/furnitureModelFiles';
  import { resolvedTheme } from '$lib/stores/theme';
  import { canvasPalette } from '$lib/utils/canvasPalette';

  let { catalogId, preview, name, color }: {
    /** A catalog item, previewed from its model file. */
    catalogId?: string;
    /** Any other model (a project's own, a host's object): makes its preview, or null when it has none. */
    preview?: () => Promise<string | null>;
    name: string;
    color: string;
  } = $props();
  let element: HTMLDivElement;
  let src = $state<string | null>(null);
  // The placeholder of an item without a preview: a near-black catalogue colour would vanish on the dark sidebar.
  const swatch = $derived(canvasPalette($resolvedTheme).legible(color));

  $effect(() => {
    const file = catalogId ? getModelFile(catalogId) : undefined;
    const make = preview;
    if (!element) return;
    src = null;
    let disposed = false;
    let started = false;
    const load = async () => {
      if (started) return;
      started = true;
      if (!file && !make && !catalogId) return;
      try {
        // Three.js and model bytes are needed only for visible catalog previews.
        const { generateThumbnail, generateBuiltThumbnail } = await import('$lib/utils/furnitureThumbnails');
        if (disposed) return;
        // A catalog piece without a model file is previewed from the shape the 3D view builds for it.
        const result = file ? await generateThumbnail(file, isModelMirrored(catalogId!)) : make ? await make() : await generateBuiltThumbnail(catalogId!);
        if (!disposed) src = result;
      } catch { /* Keep the usable color placeholder if a preview cannot load. */ }
    };
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        void load();
      }
    });
    observer.observe(element);
    return () => { disposed = true; observer.disconnect(); };
  });
</script>

<div bind:this={element} class="flex h-full w-full items-center justify-center">
  {#if src}
    <img {src} alt={name} class="max-h-full max-w-full object-contain" />
  {:else}
    <div class="w-8 h-8 rounded-lg flex items-center justify-center" style:background-color={`${swatch}20`}>
      <div class="w-4 h-4 rounded-sm opacity-70" style:background-color={swatch}></div>
    </div>
  {/if}
</div>
