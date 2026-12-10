import { writable } from 'svelte/store';
import { isEmbedded } from '$lib/embed/session';

/**
 * The fork's side of embed mode that the interface asks, kept apart from the messaging (embedHost.ts) so the
 * layout can check it without loading the editor's stores. Whether the page is embedded at all is laanlabs' v1
 * decision (`$lib/embed/session`: `?embed=1`, inside a frame, and PUBLIC_EMBED_ALLOWED_ORIGINS set). See
 * docs/embedding-v1.md and, for the fork's extensions, docs/embedding.md.
 */
export { isEmbedded };

/**
 * View mode (`/editor?embed=1&view=1`): the host shows the plan in 3D only, for looking at it on a
 * wall tablet. No tool bars, no editing, touch to turn and zoom, a button back to the start view.
 */
export function isEmbedView(url: URL | Location | undefined = typeof window === 'undefined' ? undefined : window.location): boolean {
  return isEmbedded() && !!url && new URLSearchParams(url.search).get('view') === '1';
}

/** The host asked to offer the templates after loading (`start: 'templates'`, #213). */
export const embedTemplateOffer = writable(false);

/**
 * What the host decides when it embeds the editor (#31): the language and theme it handed over are
 * not offered again in the settings, and AI images (which send views of the plan to an outside
 * provider) stay hidden unless the host allows them with `ai: true`. A host that names the plan
 * (`name`, such as the house in DomusVox) owns the name: the editor shows it but does not offer
 * a second name or description field (#137).
 */
export const embedHostChoices = writable({ language: false, theme: false, ai: false, name: false });
