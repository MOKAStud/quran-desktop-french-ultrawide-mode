/** French shipped with the app (see scripts/bundle-french.mjs). */
export const HAMIDULLAH = 31;
export interface FrenchSurah {
  words: Record<string, string>;
  verses: Record<string, string>;
}

/** Where the French translation sentence says the same thing as a word meaning: [start, end], or null. */
export function findGloss(sentence: string, gloss: string): [number, number] | null {
  // accents and case are dropped one character at a time, so positions still match the sentence
  const plain = (s: string) => Array.from(s, (c) => (c.normalize('NFD')[0] ?? c).toLowerCase().replace('’', "'")).join('');
  const hay = plain(sentence);
  let words = plain(gloss).replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/[^a-z' -]/g, ' ').trim().split(/\s+/).filter(Boolean);
  const small = /^(le|la|les|de|des|du|d|l|a|au|aux|et|est|un|une|en|que|qui|ce|se|ne|c|s|il|ils|je|tu|nous|vous|on|y|dans|sur|par|pour|avec|ou|donc)$/;
  words = words.map((w) => w.replace(/^(l|d)'/, ''));
  while (words.length && small.test(words[0])) words.shift();
  while (words.length && small.test(words[words.length - 1])) words.pop();
  for (let n = words.length; n > 0; n--) {
    const needle = words.slice(0, n).join(' ');
    if (needle.length < 3 || small.test(needle)) continue;
    const m = new RegExp(`(^|[^a-z])(${needle})(?![a-z])`).exec(hay);
    if (m) return [m.index + m[1].length, m.index + m[0].length];
  }
  return null;
}
