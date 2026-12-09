import type { Locale } from './languages';

/** Soft hyphen: invisible unless the line breaks there. */
export const SOFT_HYPHEN = '­';

const VOWELS = new Set('aeiouäöüy');
/** Letter groups that stay together, longest first. */
const UNITS = ['sch', 'ch', 'ck', 'ph', 'th'];
/** Two consonant groups that may start a syllable together ("Arbeits-platte", "Kühl-schrank"). */
const ONSETS = new Set(['bl', 'br', 'dr', 'fl', 'fr', 'gl', 'gr', 'kl', 'kn', 'kr', 'pf', 'pl', 'pr', 'tr', 'zw', 'schl', 'schr', 'schw']);
/** Shortest piece left on either side of a break. */
const MIN_PIECE = 2;

function units(cluster: string): string[] {
  const out: string[] = [];
  for (let index = 0; index < cluster.length;) {
    const unit = UNITS.find(candidate => cluster.startsWith(candidate, index)) ?? cluster[index];
    out.push(unit);
    index += unit.length;
  }
  return out;
}

/**
 * Where a German word may break, as offsets into `word` (a break goes before that letter).
 * Between two vowel groups the last consonant group starts the next syllable (De-cken, leuch-te),
 * with a few two-consonant onsets kept whole (Ar-beits-plat-te). Not a dictionary: it only has to
 * beat breaking a word in the middle of a letter run when the browser cannot hyphenate.
 */
function germanBreaks(word: string): number[] {
  const lower = word.toLowerCase();
  const breaks: number[] = [];
  let index = 0;
  while (index < lower.length && !VOWELS.has(lower[index])) index++;
  while (index < lower.length) {
    while (index < lower.length && VOWELS.has(lower[index])) index++;
    const start = index;
    while (index < lower.length && !VOWELS.has(lower[index])) index++;
    if (index >= lower.length) break; // Final consonants belong to the last syllable.
    const parts = units(lower.slice(start, index));
    let onset = parts.at(-1)!;
    if (parts.length > 1 && ONSETS.has(parts.at(-2)! + onset)) onset = parts.at(-2)! + onset;
    const at = index - onset.length;
    if (at >= MIN_PIECE && word.length - at >= MIN_PIECE) breaks.push(at);
  }
  return breaks;
}

/**
 * Offsets in `text` where a soft hyphen may go. Browsers hyphenate with `hyphens: auto` only when
 * they carry a dictionary for the language; embedded web views often do not and then cut
 * "Deckenleuchte" as "Deckenleucht-e". German gets these explicit hints; other languages rely on the browser.
 */
export function hyphenationPoints(text: string, language: Locale): number[] {
  if (language !== 'de') return [];
  const points: number[] = [];
  for (const word of text.matchAll(/\p{L}+/gu)) {
    if (word[0].length < 2 * MIN_PIECE + 2) continue;
    for (const offset of germanBreaks(word[0])) points.push(word.index + offset);
  }
  return points;
}

/** `parts` of `text` (in order, together the whole text) with soft hyphens at the break points. */
export function withSoftHyphens<T extends { text: string }>(parts: readonly T[], language: Locale): T[] {
  const points = new Set(hyphenationPoints(parts.map(part => part.text).join(''), language));
  if (!points.size) return [...parts];
  let offset = 0;
  return parts.map(part => {
    let text = '';
    for (const character of part.text) {
      if (points.has(offset)) text += SOFT_HYPHEN;
      text += character;
      offset += character.length;
    }
    return { ...part, text };
  });
}
