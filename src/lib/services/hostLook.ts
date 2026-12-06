/**
 * The host's look (#208): an app that embeds the editor can hand over its own colours, so the
 * editor looks like part of it instead of a second app inside it (DomusVox: "one product").
 * Only plain colours are taken; anything else is ignored. Without a look nothing changes.
 * The colours become CSS variables on <html>, and src/lib/embed/hostLook.css maps the editor's
 * accent and its top bar onto them.
 */
export type HostLook = {
  /** Buttons, the chosen tool and tab, links. */
  accent?: string;
  /** Soft fill behind something chosen. */
  accentSoft?: string;
  /** Text. */
  ink?: string;
  /** Quiet text. */
  muted?: string;
  /** Lines and frames. */
  line?: string;
  /** Bars and panels. */
  surface?: string;
};

const KEYS = ['accent', 'accentSoft', 'ink', 'muted', 'line', 'surface'] as const;

/** #rgb, #rrggbb or #rrggbbaa: nothing that could carry more than a colour. */
const COLOUR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/** The colours of a look message that are plain colours; undefined when none is. */
export function readHostLook(value: unknown): HostLook | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const look: HostLook = {};
  for (const key of KEYS) {
    const colour = (value as Record<string, unknown>)[key];
    if (typeof colour === 'string' && COLOUR.test(colour)) look[key] = colour;
  }
  return Object.keys(look).length > 0 ? look : undefined;
}

const VARIABLE: Record<(typeof KEYS)[number], string> = {
  accent: '--host-accent',
  accentSoft: '--host-accent-soft',
  ink: '--host-ink',
  muted: '--host-muted',
  line: '--host-line',
  surface: '--host-surface',
};

/** Puts the look on the page; a later look replaces an earlier one. */
export function applyHostLook(look: HostLook | undefined, root: HTMLElement = document.documentElement): void {
  for (const key of KEYS) {
    const colour = look?.[key];
    if (colour) root.style.setProperty(VARIABLE[key], colour);
    else root.style.removeProperty(VARIABLE[key]);
  }
  root.classList.toggle('host-look', !!look);
}
