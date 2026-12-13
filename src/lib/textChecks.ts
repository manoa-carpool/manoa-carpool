// Spam checks for text people type (#206): ride notes, chat messages, names and car descriptions.
// Every check looks at repetition, never at language or alphabet, so a note written in Japanese,
// Hawaiian or any other language passes as long as it isn't the same thing over and over.
// No imports, so forms, server actions and unit tests can all share it.

export const REPEATED_TEXT_MESSAGE = 'This looks like repeated text. Please write a short note.';
export const LINK_MESSAGE = 'Links aren’t allowed here. Please describe it in words.';
export const MAX_LINE_BREAKS = 3;
export const RIDE_NOTE_MAX = 200;
export const CHAT_MESSAGE_MAX = 300;
export const DIRECT_MESSAGE_MAX = 200;

/** The same character more than this many times in a row counts as spam ("!!!!!!!!!!!"). */
const MAX_RUN = 10;
/** Only this much of a long text is analyzed, so a huge paste can't slow the server down. */
const MAX_ANALYZED = 2000;

const segmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  : null;

/** Splits text into the characters a person sees, so an emoji or an accented letter is one item. */
export function characters(text: string): string[] {
  if (segmenter) return Array.from(segmenter.segment(text), (part) => part.segment);
  return Array.from(text);
}

/** How many characters a person sees in the text. */
export function characterCount(text: string): number {
  return characters(text).length;
}

/** Shortens text to at most `max` whole characters, adding "…" when it was cut. Never splits an emoji. */
export function truncateText(text: string, max: number): string {
  const all = characters(text);
  if (all.length <= max) return text;
  return `${all.slice(0, Math.max(0, max - 1)).join('').trimEnd()}…`;
}

export function lineBreakCount(text: string): number {
  return (text.match(/\r\n|\r|\n/g) ?? []).length;
}

const LINK = /\b(?:https?:\/\/|www\.)|\b[\p{L}\p{N}-]+\.(?:com|net|org|io|ly|co|me|gg|xyz|info|biz|app|link|site|top|edu|gov|us|tv|cc|ru|cn|tk)\b(?:\/|\s|$|[.,!?)])/iu;

/** True when the text contains a web address such as "https://…", "www.…" or "example.com". */
export function hasLink(text: string): boolean {
  return LINK.test(text);
}

/**
 * True when the text is mostly the same thing repeated:
 * - one character more than 10 times in a row ("aaaaaaaaaaaa", "😂😂😂😂😂😂😂😂😂😂😂"),
 * - one word or emoji making up more than half of 4+ words ("ride ride ride ride"),
 * - a phrase pasted over and over ("free ride free ride free ride…"), with or without spaces.
 */
export function looksRepeated(text: string): boolean {
  const chars = characters(text.toLocaleLowerCase()).slice(0, MAX_ANALYZED);

  // 1. the same visible character more than MAX_RUN times in a row
  let run = 0;
  for (let i = 0; i < chars.length; i += 1) {
    if (/^\s+$/u.test(chars[i])) { run = 0; continue; }
    run = i > 0 && chars[i] === chars[i - 1] ? run + 1 : 1;
    if (run > MAX_RUN) return true;
  }

  // 2. one word (or emoji) is most of the words
  const words = chars.join('').split(/\s+/u)
    .map((word) => word.replace(/[\p{P}]+/gu, ''))
    .filter(Boolean);
  if (words.length >= 4) {
    const counts = new Map<string, number>();
    for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
    const top = Math.max(...counts.values());
    if (top >= 3 && top / words.length > 0.5) return true;
  }

  // 3. a phrase pasted again and again: more than half the text is an exact copy of the phrase
  // just before it. Only whole copies count, so "Stop 1, Stop 2, Stop 3" is fine.
  // Spaces and punctuation are ignored so "free ride, free ride, free ride" and "freeridefreeride" match.
  const solid = chars.filter((char) => !/^[\s\p{P}]+$/u.test(char));
  const n = solid.length;
  if (n >= 16) {
    for (let period = 1; period <= Math.floor(n / 3); period += 1) {
      const minCopy = Math.max(period, 3);
      let copied = 0;
      let streak = 0;
      for (let i = period; i <= n; i += 1) {
        if (i < n && solid[i] === solid[i - period]) { streak += 1; continue; }
        if (streak >= minCopy) copied += streak;
        streak = 0;
      }
      if (copied / n > 0.5) return true;
    }
  }
  return false;
}

type Limits = { max: number; label: string; allowLinks?: boolean; maxLineBreaks?: number };

/** The first problem with a ride note or chat message, or null when it's fine. */
export function messageProblem(text: string, { max, label, allowLinks = false, maxLineBreaks = MAX_LINE_BREAKS }: Limits): string | null {
  const value = text.trim();
  if (!value) return null;
  if (characterCount(value) > max) return `${label} must be ${max} characters or fewer.`;
  if (lineBreakCount(value) > maxLineBreaks) return `${label} can have at most ${maxLineBreaks} line breaks.`;
  if (!allowLinks && hasLink(value)) return LINK_MESSAGE;
  if (looksRepeated(value)) return REPEATED_TEXT_MESSAGE;
  return null;
}
