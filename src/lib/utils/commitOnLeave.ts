/**
 * Keeps what was typed into a field of a panel when the user clicks elsewhere.
 *
 * A text field applies its value on `change`, which the browser fires on blur. A click on the
 * plan canvas does not always take the focus away (the canvas calls preventDefault), and it
 * changes the selection before any blur happens: the typed name was lost, or the panel then
 * wrote it to the newly selected piece. This attachment blurs the focused field of the panel on
 * the first pointer press outside it, in the capture phase, so the field's own change or blur
 * handler runs while the old selection is still in place.
 */
export function commitOnLeave(panel: HTMLElement): () => void {
  const onPointerDown = (event: PointerEvent) => {
    const active = document.activeElement;
    if (!(active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || active instanceof HTMLSelectElement)) return;
    if (!panel.contains(active)) return;
    if (event.target instanceof Node && panel.contains(event.target)) return;
    active.blur();
  };
  window.addEventListener('pointerdown', onPointerDown, true);
  return () => window.removeEventListener('pointerdown', onPointerDown, true);
}
