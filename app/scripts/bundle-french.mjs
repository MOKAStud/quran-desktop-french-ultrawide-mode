// Puts the French word meanings, the French translation (Muhammad Hamidullah) and the French surah names in the
// installer (static/data/fr*), so French works with no connection. Fails the build if English comes back instead.
import { mkdir, writeFile, access, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const data = join(dirname(fileURLToPath(import.meta.url)), '..', 'static', 'data');
const V4 = 'https://api.quran.com/api/v4';
const HAMIDULLAH = 31;

async function get(url) {
  let last;
  for (let i = 0; i < 5; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(40000) });
      if (r.ok) return await r.json();
      last = new Error(`${r.status} ${url}`);
    } catch (e) {
      last = e;
    }
    await new Promise((r) => setTimeout(r, 600 * (i + 1)));
  }
  throw last;
}
const stripTags = (html) => html.replace(/<sup[^>]*>.*?<\/sup>/g, '').replace(/<[^>]+>/g, '').trim();
const wordsOf = (verses) => {
  const out = {};
  for (const v of verses) for (const w of v.words ?? []) if (w.char_type_name === 'word' && w.translation?.text) out[`${v.verse_number}-${w.position}`] = w.translation.text;
  return out;
};
const page = (ch, n, query) => get(`${V4}/verses/by_chapter/${ch}?words=true&per_page=50&page=${n}&${query}`);

const info = (await get(`${V4}/resources/translations`)).translations.find((t) => t.id === HAMIDULLAH);
if (info?.language_name?.toLowerCase() !== 'french') throw new Error(`translation ${HAMIDULLAH} is not French: ${JSON.stringify(info)}`);
console.log('translation:', info.name);

// which query gives French word meanings? Compare with the English ones of the same verses.
const english = JSON.stringify(wordsOf((await page(1, 1, 'language=en')).verses));
let query;
for (const q of ['language=fr', 'word_translation_language=fr', 'language=fr&word_translation_language=fr']) {
  const words = wordsOf((await page(1, 1, q)).verses);
  console.log(q, '→', words['2-1'], '|', words['2-2']);
  if (Object.keys(words).length && JSON.stringify(words) !== english) { query = q; break; }
}
if (!query) throw new Error('the API returned no French word meanings');

await mkdir(join(data, 'fr'), { recursive: true });
let same = 0, total = 0;
for (let ch = 1; ch <= 114; ch++) {
  const file = join(data, 'fr', `${ch}.json`);
  if (await access(file).then(() => true, () => false)) continue;
  const words = {}, verses = {};
  for (let n = 1; ; n++) {
    const d = await page(ch, n, `${query}&translations=${HAMIDULLAH}`);
    Object.assign(words, wordsOf(d.verses));
    for (const v of d.verses) if (v.translations?.[0]) verses[v.verse_number] = stripTags(v.translations[0].text);
    if (!d.pagination.next_page) break;
  }
  // check against the English meanings bundled with the text: a surah answered in English must not slip through
  const en = JSON.parse(await readFile(join(data, 'verses', `${ch}.json`), 'utf8'));
  for (const v of en) for (const w of v.words) { total++; if ((words[`${v.n}-${w.pos}`] ?? w.translation) === w.translation) same++; }
  await writeFile(file, JSON.stringify({ words, verses }));
}
console.log(`words identical to English or missing: ${same}/${total}`);
if (total && same / total > 0.25) throw new Error('too many word meanings are still English');

const names = (await get(`${V4}/chapters?language=fr`)).chapters.map((c) => [c.id, c.translated_name.name]);
await writeFile(join(data, 'chapters-fr.json'), JSON.stringify(Object.fromEntries(names)));
