/**
 * quran.com writes the pronunciation for English readers. This respells the sounds a French reader would
 * otherwise say differently ("sh" → "ch", "u" → "ou"). It is an approximation, not a phonetic standard.
 */
const FRENCH: Record<string, string> = { sh: 'ch', Sh: 'Ch', 'ū': 'oû', 'Ū': 'Oû', u: 'ou', U: 'Ou', j: 'dj', J: 'Dj' };

export const frenchPhonetic = (text: string) => text.replace(/sh|Sh|ū|Ū|u|U|j|J/g, (m) => FRENCH[m]);
