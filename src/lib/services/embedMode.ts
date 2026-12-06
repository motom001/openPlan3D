import { writable } from 'svelte/store';

/**
 * Embed mode (`/editor?embed=1`), kept apart from the messaging in embedHost.ts so the layout can
 * check it without loading the editor's stores. See docs/embedding.md.
 */
export function isEmbedded(url: URL | Location | undefined = typeof window === 'undefined' ? undefined : window.location): boolean {
  return !!url && new URLSearchParams(url.search).get('embed') === '1';
}

/**
 * View mode (`/editor?embed=1&view=1`): the host shows the plan in 3D only, for looking at it on a
 * wall tablet. No tool bars, no editing, touch to turn and zoom, a button back to the start view.
 */
export function isEmbedView(url: URL | Location | undefined = typeof window === 'undefined' ? undefined : window.location): boolean {
  return isEmbedded(url) && new URLSearchParams(url!.search).get('view') === '1';
}

/** The running embed session: `done` saves and hands the plan back to the host app. */
export const embedSession = writable<{ done: () => Promise<void> } | null>(null);

/** Whether the host wants a Done button (it may have its own way back). */
export const embedShowsDone = writable(true);

/**
 * What the host decides when it embeds the editor (#31): the language and theme it handed over are
 * not offered again in the settings, and AI images (which send views of the plan to an outside
 * provider) stay hidden unless the host allows them with `ai: true`. A host that names the plan
 * (`name`, such as the house in DomusVox) owns the name: the editor shows it but does not offer
 * a second name or description field (#137).
 */
/** The host asked to offer the templates after loading (`start: 'templates'`, #213). */
export const embedTemplateOffer = writable(false);

export const embedHostChoices = writable({ language: false, theme: false, ai: false, name: false });
