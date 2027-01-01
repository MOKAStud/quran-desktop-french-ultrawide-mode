/** French shipped with the app (see scripts/bundle-french.mjs). */
export const HAMIDULLAH = 31;
export interface FrenchSurah {
  words: Record<string, string>;
  verses: Record<string, string>;
}

/** Where the French translation sentence says the same thing as a word meaning: [start, end], or null. */
export function findGloss(sentence: string, gloss: string, near = 0): [number, number] | null {
  // accents and case are dropped one character at a time, so positions still match the sentence
  const plain = (s: string) => Array.from(s, (c) => (c.normalize('NFD')[0] ?? c).toLowerCase().replace('’', "'")).join('');
  const hay = plain(sentence);
  let words = plain(gloss).replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/[^a-z' -]/g, ' ').trim().split(/\s+/).filter(Boolean);
  const small = /^(le|la|les|de|des|du|d|l|a|au|aux|et|est|un|une|en|que|qui|ce|se|ne|c|s|il|ils|je|tu|nous|vous|on|y|dans|sur|par|pour|avec|ou|donc)$/;
  words = words.map((w) => w.replace(/^(l|d)'/, ''));
  while (words.length && small.test(words[0])) words.shift();
  while (words.length && small.test(words[words.length - 1])) words.pop();
  // longest run of the meaning's words found in the sentence; among several places, the one nearest to
  // where the Arabic word stands in its verse (`near`, 0 to 1)
  for (let n = words.length; n > 0; n--) {
    let best: [number, number] | null = null;
    for (let i = 0; i + n <= words.length; i++) {
      const run = words.slice(i, i + n);
      if (small.test(run[0]) || small.test(run[n - 1]) || run.join(' ').length < (n === 1 ? 4 : 3)) continue;
      // longer words also match their other endings ("amasse", "amassé", "amassent")
      const pattern = run.map((w) => (w.length >= 6 ? `${w.slice(0, w.length >= 7 ? -2 : -1)}[a-z]*` : w)).join(' ');
      for (const m of hay.matchAll(new RegExp(`(?<![a-z])${pattern}(?![a-z])`, 'g'))) {
        const off = (at: number) => Math.abs(at / hay.length - near);
        if (!best || off(m.index) < off(best[0])) best = [m.index, m.index + m[0].length];
      }
    }
    if (best) return best;
  }
  return null;
}
