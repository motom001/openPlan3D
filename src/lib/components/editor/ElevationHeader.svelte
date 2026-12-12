<script lang="ts">
  /**
   * The wall view's header: which wall, cycling through them, its size, and which face it shows (#341):
   * the room you look from and the room behind the wall, with a button to look from the other side.
   */
  import { t } from '$lib/i18n';
  let { index, count, size, from, behind, oncycle, onflip }: {
    index: number; count: number; size: string; from: string | null; behind: string | null;
    oncycle: (dir: 1 | -1) => void; onflip: () => void;
  } = $props();
  const button = 'w-7 h-7 flex items-center justify-center rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-200 transition-colors disabled:opacity-30 disabled:pointer-events-none text-lg leading-none';
</script>

<div class="border-b border-gray-200 bg-slate-50 shrink-0 min-w-0">
  <div class="flex items-center gap-2 px-3 h-10 min-w-0">
    <button class={button} onclick={() => oncycle(-1)} disabled={count < 2} title={$t('elevationView.previous')} aria-label={$t('elevationView.previous')}>‹</button>
    <span class="text-sm font-semibold text-slate-700 tabular-nums shrink-0">{$t('elevationView.wall', { index, count })}</span>
    <button class={button} onclick={() => oncycle(1)} disabled={count < 2} title={$t('elevationView.next')} aria-label={$t('elevationView.next')}>›</button>
    <span class="text-xs text-gray-400 ml-1 shrink-0">{size}</span>
    <span class="flex-1 min-w-0 truncate text-right text-[11px] text-gray-400" title={$t('elevationView.help')}>{$t('elevationView.help')}</span>
  </div>
  <!-- Which face you look at and what is behind it, on its own row so it never gets cut off (#341). -->
  <div class="flex items-center gap-2 px-3 pb-2 min-w-0">
    <span class="text-sm text-slate-700 min-w-0" data-elevation-face>{$t('elevationView.face', { from: from ?? $t('elevationView.outside'), behind: behind ?? $t('elevationView.outside') })}</span>
    <button class="shrink-0 rounded-md border border-gray-300 bg-white px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-100" onclick={onflip} data-elevation-flip><span aria-hidden="true">⇄</span> {$t('elevationView.otherSide')}</button>
  </div>
</div>
