// Puts the French word meanings, the French translation (Muhammad Hamidullah) and the French surah names in the
// installer (static/data/fr*), so French works with no connection.
// Word meanings: QuranWBW.com's data by Dr. Usama Nonnenmacher (via QUL, Tarteel). quran.com's public API answers in
// English when asked for French words, so they come from the pack published by mohkh77/quran-hikmah-data, which has
// QuranWBW.com's written permission on condition of attribution and unmodified meanings.
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';

const data = join(dirname(fileURLToPath(import.meta.url)), '..', 'static', 'data');
const V4 = 'https://api.quran.com/api/v4';
const HAMIDULLAH = 31;
const PACK = 'https://github.com/mohkh77/quran-hikmah-data/releases/download/packs-2026.12.05/wbw-fr-2026.12.05.zip';
const PACK_SHA256 = '4a2a3259d9d6d1190e8563a437ee00065aae6842b213ccd1898c819edba7193c';

/** one file out of a zip archive (stored or deflated), found through its central directory */
function unzip(zip, name) {
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--;
  let at = zip.readUInt32LE(end + 16);
  for (let i = zip.readUInt16LE(end + 10); i > 0; i--) {
    const [method, size, n, x, c, local] = [zip.readUInt16LE(at + 10), zip.readUInt32LE(at + 20), zip.readUInt16LE(at + 28), zip.readUInt16LE(at + 30), zip.readUInt16LE(at + 32), zip.readUInt32LE(at + 42)];
    if (zip.toString('utf8', at + 46, at + 46 + n) === name) {
      const from = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const body = zip.subarray(from, from + size);
      return method === 8 ? inflateRawSync(body) : body;
    }
    at += 46 + n + x + c;
  }
  throw new Error(`${name} is not in the archive`);
}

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

const info = (await get(`${V4}/resources/translations`)).translations.find((t) => t.id === HAMIDULLAH);
if (info?.language_name?.toLowerCase() !== 'french') throw new Error(`translation ${HAMIDULLAH} is not French: ${JSON.stringify(info)}`);

const res = await fetch(PACK, { signal: AbortSignal.timeout(60000) });
if (!res.ok) throw new Error(`${res.status} ${PACK}`);
const zip = Buffer.from(await res.arrayBuffer());
if (createHash('sha256').update(zip).digest('hex') !== PACK_SHA256) throw new Error('the word meanings pack is not the expected file');
const meanings = JSON.parse(unzip(zip, 'words.json').toString('utf8'));

await mkdir(join(data, 'fr'), { recursive: true });
let missing = 0, total = 0;
for (let ch = 1; ch <= 114; ch++) {
  const verses = {};
  for (let n = 1; ; n++) {
    const d = await get(`${V4}/verses/by_chapter/${ch}?words=false&per_page=50&page=${n}&translations=${HAMIDULLAH}`);
    for (const v of d.verses) if (v.translations?.[0]) verses[v.verse_number] = stripTags(v.translations[0].text);
    if (!d.pagination.next_page) break;
  }
  // every word of the bundled text gets its meaning; one the data lacks shows nothing rather than English
  const words = {};
  for (const v of JSON.parse(await readFile(join(data, 'verses', `${ch}.json`), 'utf8'))) {
    if (!verses[v.n]) throw new Error(`no French translation for ${ch}:${v.n}`);
    for (const w of v.words) {
      total++;
      words[`${v.n}-${w.pos}`] = meanings[`${ch}:${v.n}:${w.pos}`] ?? '';
      if (!words[`${v.n}-${w.pos}`]) missing++;
    }
  }
  await writeFile(join(data, 'fr', `${ch}.json`), JSON.stringify({ words, verses }));
}
console.log(`French word meanings: ${total - missing}/${total}`);
if (!total || missing / total > 0.01) throw new Error('the word meanings do not match the text');

const names = (await get(`${V4}/chapters?language=fr`)).chapters.map((c) => [c.id, c.translated_name.name]);
await writeFile(join(data, 'chapters-fr.json'), JSON.stringify(Object.fromEntries(names)));
