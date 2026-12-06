<script lang="ts">
  /**
   * Plan and 3D side by side (#206): the plan or the wall view on the left, the 3D view on the right,
   * with a divider to move. Both sides read the same plan and the same selection. Keyboard shortcuts
   * go to the side last pointed at or focused, so 3D keys never act while you work on the plan.
   */
  import type { Snippet } from 'svelte';
  import { onMount } from 'svelte';
  import { t } from '$lib/i18n';
  import { splitRatio, splitActive, splitPane, clampSplitRatio, SPLIT_RATIO_MIN, SPLIT_RATIO_MAX, SPLIT_RATIO_STEP, SPLIT_RATIO_DEFAULT } from '$lib/stores/splitView';

  let { left, right }: { left: Snippet; right: Snippet } = $props();

  let root: HTMLDivElement | undefined = $state();
  let dragging = $state(false);

  onMount(() => {
    splitPane.set('plan');
    splitActive.set(true);
    return () => splitActive.set(false);
  });

  function ratioAt(clientX: number): number {
    const box = root!.getBoundingClientRect();
    return box.width > 0 ? (clientX - box.left) / box.width : SPLIT_RATIO_DEFAULT;
  }

  // Moves and the release are followed on the window, so a fast drag over the 3D canvas (or a
  // browser that ends pointer capture there, as Firefox can) still moves the divider.
  function onPointerDown(event: PointerEvent) {
    if (event.button !== 0) return;
    event.preventDefault();
    dragging = true;
    const move = (e: PointerEvent) => { if (dragging) splitRatio.set(ratioAt(e.clientX)); };
    const up = () => {
      dragging = false;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      splitRatio.save();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  function onKeyDown(event: KeyboardEvent) {
    const steps: Record<string, number> = { ArrowLeft: -SPLIT_RATIO_STEP, ArrowRight: SPLIT_RATIO_STEP, ArrowUp: SPLIT_RATIO_STEP, ArrowDown: -SPLIT_RATIO_STEP };
    let next: number | undefined;
    if (event.key in steps) next = $splitRatio + steps[event.key];
    else if (event.key === 'Home') next = SPLIT_RATIO_MIN;
    else if (event.key === 'End') next = SPLIT_RATIO_MAX;
    if (next === undefined) return;
    // The plan's own arrow keys (nudging a selection) must not move as well.
    event.preventDefault();
    event.stopPropagation();
    splitRatio.set(clampSplitRatio(next));
    splitRatio.save();
  }
</script>

<div bind:this={root} class="absolute inset-0 flex" data-split-view class:select-none={dragging}>
  <div
    class="relative min-w-0 h-full overflow-hidden"
    style="flex: 0 0 {$splitRatio * 100}%"
    data-split-pane="plan"
    onpointerdowncapture={() => splitPane.set('plan')}
    onfocusincapture={() => splitPane.set('plan')}
  >
    {@render left()}
  </div>
  <!-- A focusable separator is a widget (WAI-ARIA window splitter); Svelte counts it as static. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    role="separator"
    aria-orientation="vertical"
    aria-label={$t('splitView.divider')}
    aria-valuemin={SPLIT_RATIO_MIN * 100}
    aria-valuemax={SPLIT_RATIO_MAX * 100}
    aria-valuenow={Math.round($splitRatio * 100)}
    tabindex="0"
    title={$t('splitView.divider')}
    class="relative z-20 w-1.5 shrink-0 cursor-col-resize touch-none bg-slate-300 hover:bg-blue-400 focus-visible:bg-blue-500 focus-visible:outline-none transition-colors {dragging ? 'bg-blue-500' : ''}"
    onpointerdown={onPointerDown}
    onkeydown={onKeyDown}
    data-split-divider
  >
    <!-- A wider grip than the line itself. -->
    <span class="absolute inset-y-0 -left-1.5 -right-1.5" aria-hidden="true"></span>
  </div>
  <div
    class="relative flex-1 min-w-0 h-full overflow-hidden"
    data-split-pane="3d"
    onpointerdowncapture={() => splitPane.set('3d')}
    onfocusincapture={() => splitPane.set('3d')}
  >
    {@render right()}
  </div>
</div>
