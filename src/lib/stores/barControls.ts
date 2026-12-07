/**
 * Choices a host's topic brings into the bar (#271): DomusVox's Network topic brings `wifi`,
 * the radio band whose coverage the host draws (off, 2.4 GHz, 5 GHz, DECT). The editor only
 * keeps the choice and tells the host; the host computes and sends the overlay.
 */
import { derived, writable } from 'svelte/store';
import { activeTopic } from './topics';

export const RADIO_CHOICES = ['off', '2.4', '5', 'dect'] as const;
export type RadioChoice = (typeof RADIO_CHOICES)[number];

const STORED = 'openplan3d.radio';

export const isRadioChoice = (value: unknown): value is RadioChoice =>
  typeof value === 'string' && (RADIO_CHOICES as readonly string[]).includes(value);

function stored(): RadioChoice {
  try {
    const value = localStorage.getItem(STORED);
    return isRadioChoice(value) ? value : '5';
  } catch {
    return '5';
  }
}

/** The band chosen on this device; kept while the topic is left and chosen again. */
export const radioChoice = writable<RadioChoice>(typeof window === 'undefined' ? '5' : stored());

export function chooseRadio(value: RadioChoice) {
  radioChoice.set(value);
  try {
    localStorage.setItem(STORED, value);
  } catch {
    /* private mode: the choice lasts this visit */
  }
}

/** Whether the chosen topic offers the radio choice. */
export const radioOffered = derived(activeTopic, topic => topic?.barControls.includes('wifi') ?? false);

/** What the host is told: the chosen band while the topic offers it, else off. */
export const radioForHost = derived([radioOffered, radioChoice], ([offered, choice]): RadioChoice => (offered ? choice : 'off'));
