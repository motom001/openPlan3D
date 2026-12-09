<script lang="ts">
  import { locale, t } from '$lib/i18n';
  import { withSoftHyphens } from '$lib/i18n/hyphenate';
  import { highlightParts } from '$lib/utils/objectSearch';
  import FurnitureThumbnail from '../FurnitureThumbnail.svelte';

  // One card for every placeable 3D object, whatever it comes from: the catalog, the host app's packages or the project's own models.
  let { name, width, depth, catalogId, preview, color, origin, drag, query = '', compact = false, armed, busy = false, favorite, onplace, onfavorite, onplaced, onpreview }: {
    /** The name in the interface language. */
    name: string;
    /** Centimetres. */
    width: number;
    depth: number;
    /** A catalog item, whose preview is drawn from its model file. */
    catalogId?: string;
    /** The preview of any other object. */
    preview?: () => Promise<string | null>;
    /** Placeholder colour while there is no preview. */
    color: string;
    /** Where it comes from, a small label under the size; none for the built-in catalog. */
    origin?: string;
    /** What a drag onto the plan carries. */
    drag: { type: string; id: string };
    /** Search text whose matches are marked in the name. */
    query?: string;
    /** Three-across tile for the recent strip. */
    compact?: boolean;
    armed: boolean;
    /** Its model is being fetched and placed. */
    busy?: boolean;
    favorite: boolean;
    onplace: (event: MouseEvent) => void;
    onfavorite: () => void;
    /** A drag from this card ended on the plan. */
    onplaced: () => void;
    onpreview?: (event: MouseEvent | null) => void;
  } = $props();
</script>

<div class="relative">
  <button
    type="button"
    data-object-card
    class="w-full h-full flex flex-col items-center gap-1 {compact ? 'px-1 py-2' : 'p-3'} rounded-lg border-2 transition-colors cursor-grab active:cursor-grabbing scroll-mt-28 scroll-mb-16 {armed ? 'border-blue-400 bg-blue-50 ring-1 ring-blue-300' : 'border-gray-100 hover:border-blue-300 hover:bg-blue-50'} {busy ? 'opacity-60' : ''}"
    aria-current={armed ? 'true' : undefined}
    aria-busy={busy || undefined}
    onclick={onplace}
    draggable="true"
    ondragstart={(e) => { e.dataTransfer?.setData('application/o3d-type', drag.type); e.dataTransfer?.setData('application/o3d-id', drag.id); onpreview?.(null); }}
    ondragend={(e) => { if (e.dataTransfer && e.dataTransfer.dropEffect !== 'none') onplaced(); }}
    onmouseenter={onpreview}
    onmousemove={onpreview}
    onmouseleave={() => onpreview?.(null)}
  >
    <div class={compact ? 'w-9 h-9' : 'w-12 h-12'}><FurnitureThumbnail {catalogId} {preview} {name} {color} /></div>
    <span class="{compact ? 'text-[10px] leading-tight' : 'text-xs'} font-medium text-gray-600 text-center break-words hyphens-auto max-w-full">{#each withSoftHyphens(highlightParts(name, query), $locale) as part}{#if part.match}<mark class="bg-yellow-200 text-black rounded-sm">{part.text}</mark>{:else}{part.text}{/if}{/each}</span>
    <span class="text-[10px] text-gray-400">{Math.round(width)}×{Math.round(depth)}cm</span>
    {#if origin && !compact}<span data-object-origin title={origin} class="max-w-full truncate rounded bg-gray-100 px-1.5 py-px text-[9px] font-medium text-gray-500">{origin}</span>{/if}
  </button>
  <button
    type="button"
    data-object-favorite
    class="absolute top-0.5 right-0.5 flex items-center justify-center rounded-full leading-none cursor-pointer {compact ? 'w-5 h-5 text-[11px]' : 'w-6 h-6 text-[13px]'} {favorite ? 'text-pink-500' : 'text-gray-300 hover:text-pink-400'}"
    onclick={onfavorite}
    aria-label={$t(favorite ? 'objectControls.remove' : 'objectControls.add', { name })}
    aria-pressed={favorite}
    title={$t(favorite ? 'objectControls.removeHint' : 'objectControls.addHint')}
  >{favorite ? '♥' : '♡'}</button>
</div>
