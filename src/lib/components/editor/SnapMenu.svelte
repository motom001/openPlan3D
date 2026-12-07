<script lang="ts">
  import { t } from '$lib/i18n';
  import { snapEnabled } from '$lib/stores/project';
  import { projectSettings } from '$lib/stores/settings';
  import { SNAP } from '$lib/utils/canvasInteraction';
  import { currentSnapStep, settingsForStep, snapStatus, snapStepLabel, snapSteps } from '$lib/utils/snapStep';

  /**
   * Snapping in one place (#126): the status bar shows the current snapping and opens the choice
   * of off or a step (1, 5, 10 or 25 cm, #97), and whether things snap to walls. S switches between
   * the fine step and the grid step, and the Command Palette still turns snapping on and off.
   */
  let open = $state(false);
  let root: HTMLDivElement | undefined = $state();
  let button: HTMLButtonElement | undefined = $state();
  // The status bar clips what sticks out of it, so the choice is placed on the page, above the button.
  const WIDTH = 256, MARGIN = 8;
  let place = $state({ bottom: 48, left: 8 });
  function toggle() {
    if (!open && button) {
      const rect = button.getBoundingClientRect();
      const width = Math.min(WIDTH, window.innerWidth - 2 * MARGIN);
      const left = Math.min(Math.max(MARGIN, rect.right - width), window.innerWidth - width - MARGIN);
      place = { bottom: Math.max(MARGIN, window.innerHeight - rect.top + MARGIN), left };
    }
    open = !open;
  }

  const status = $derived(snapStatus($t, { enabled: $snapEnabled, snapToGrid: $projectSettings.snapToGrid, gridSize: $projectSettings.gridSize }, $projectSettings.units));
  const fine = $derived(snapStepLabel(SNAP, $projectSettings.units));
  const grid = $derived(snapStepLabel($projectSettings.gridSize, $projectSettings.units));
  const current = $derived(currentSnapStep({ enabled: $snapEnabled, snapToGrid: $projectSettings.snapToGrid, gridSize: $projectSettings.gridSize }));
  // The fine step and the grid step keep their names, so it stays clear which two S switches between.
  const choices = $derived([
    { value: 'off', label: $t('canvasDisplay.snapChoiceOff'), checked: current === null },
    ...snapSteps($projectSettings.gridSize).map(step => {
      const label = snapStepLabel(step, $projectSettings.units);
      return {
        value: String(step),
        label: step === SNAP ? $t('canvasDisplay.snapChoiceFine', { step: label })
          : step === $projectSettings.gridSize ? $t('canvasDisplay.snapChoiceGrid', { step: label }) : label,
        checked: current === step,
      };
    }),
  ]);

  function choose(value: string) {
    snapEnabled.set(value !== 'off');
    if (value !== 'off') projectSettings.update(s => ({ ...s, ...settingsForStep(Number(value)) }));
  }

  function close(returnFocus = false) {
    open = false;
    if (returnFocus) button?.focus();
  }

  let popup: HTMLDivElement | undefined = $state();
  function onWindowPointerDown(event: PointerEvent) {
    const target = event.target as Node;
    if (open && root && !root.contains(target) && !popup?.contains(target)) close();
  }

  /** Moves the choice to the page body: the status bar scrolls sideways on phones and clips. */
  function onPage(node: HTMLElement) {
    document.body.appendChild(node);
    return { destroy() { node.remove(); } };
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !open) return;
    event.preventDefault();
    event.stopPropagation();
    close(true);
  }
</script>

<svelte:window onpointerdown={onWindowPointerDown} onkeydowncapture={onKeydown} />

<div class="relative" bind:this={root}>
  <button
    bind:this={button}
    data-snap-button
    class="hover:text-gray-700"
    onclick={toggle}
    title={status.title}
    aria-haspopup="true"
    aria-expanded={open}
  >
    <span class:opacity-40={!$snapEnabled}>🧲</span> {status.label}
  </button>
  {#if open}
    <div
      bind:this={popup}
      use:onPage
      data-popup="panel"
      role="group"
      aria-label={$t('canvasDisplay.snapTitle')}
      style:bottom={`${place.bottom}px`}
      style:left={`${place.left}px`}
      class="fixed z-50 w-64 max-w-[calc(100vw-1rem)] whitespace-normal rounded-lg border border-gray-200 bg-white p-3 text-sm text-gray-700 shadow-lg"
    >
      <p class="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500">{$t('canvasDisplay.snapTitle')}</p>
      <div class="space-y-1">
        {#each choices as { value, label, checked } (value)}
          <label class="flex cursor-pointer items-center gap-2 rounded px-1 py-1 hover:bg-gray-50">
            <input type="radio" name="snap-step" value={value} {checked} onchange={() => choose(value)} />
            <span>{label}</span>
          </label>
        {/each}
      </div>
      <div class="my-2 h-px bg-gray-100"></div>
      <label class="flex cursor-pointer items-start gap-2 rounded px-1 py-1 hover:bg-gray-50">
        <input
          type="checkbox"
          class="mt-0.5"
          checked={$projectSettings.snapToWalls}
          aria-label={$t('settings.wallSnap')}
          aria-describedby="snap-walls-help"
          onchange={(e) => projectSettings.update(s => ({ ...s, snapToWalls: (e.target as HTMLInputElement).checked }))}
        />
        <span class="flex flex-col">
          <span>{$t('settings.wallSnap')}</span>
          <span id="snap-walls-help" class="text-xs text-gray-500">{$t('settings.wallSnapHelp')}</span>
        </span>
      </label>
      <p class="mt-2 text-xs text-gray-500">{$t('canvasDisplay.snapKeyHint', { fine, grid })}</p>
    </div>
  {/if}
</div>
