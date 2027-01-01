/**
 * French interface. The components keep their English text; this swaps it on screen and puts it back when
 * English is chosen, so updates from the original project stay easy to merge. Quran text is never touched.
 */
import { FR, PATTERNS } from './i18n-fr';

const SKIP = '.ar, .tr, .phon, .tflow p, .tafsir-text p, .m, script, style, textarea, [data-noi18n]';
const ATTRS = ['title', 'aria-label', 'placeholder'];
const extra: Record<string, string> = {};

// dictionary entries with {} stand for sentences that carry a name or a number
const TEMPLATES: [RegExp, string][] = Object.entries(FR)
  .filter(([en]) => en.includes('{}'))
  .sort(([a], [b]) => b.replaceAll('{}', '').length - a.replaceAll('{}', '').length)
  .map(([en, fr]) => {
    let n = 0;
    const re = en.split('{}').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.*?)');
    return [new RegExp(`^${re}$`), fr.replace(/\{\}/g, () => `$${++n}`)];
  });

function translate(s: string): string {
  const key = s.trim().replace(/\s+/g, ' ');
  if (!key) return s;
  const hit = FR[key] ?? extra[key];
  if (hit !== undefined) return s.replace(s.trim(), () => hit);
  for (const [re, out] of [...PATTERNS, ...TEMPLATES]) {
    const m = key.match(re);
    if (m) return s.replace(s.trim(), () => out.replace(/\$(\d)/g, (_, i) => translate(m[+i] ?? '')));
  }
  return s;
}

type Seen = { orig: string; shown: string };
const texts = new WeakMap<Node, Seen>();
const attrs = new WeakMap<Element, Record<string, Seen>>();

function next(seen: Seen | undefined, now: string, french: boolean): Seen {
  // a value we did not write ourselves is a new English original
  const orig = seen && seen.shown === now ? seen.orig : now;
  return { orig, shown: french ? translate(orig) : orig };
}

function doText(n: Text, french: boolean) {
  if (n.parentElement?.closest(SKIP)) return;
  const s = next(texts.get(n), n.data, french);
  texts.set(n, s);
  if (n.data !== s.shown) n.data = s.shown;
}

function doAttrs(el: Element, french: boolean) {
  for (const a of ATTRS) {
    const now = el.getAttribute(a);
    if (now === null) continue;
    const all = attrs.get(el) ?? {};
    all[a] = next(all[a], now, french);
    attrs.set(el, all);
    if (now !== all[a].shown) el.setAttribute(a, all[a].shown);
  }
}

function walk(root: Node, french: boolean) {
  if (root.nodeType === Node.TEXT_NODE) return doText(root as Text, french);
  if (!(root instanceof Element)) return;
  doAttrs(root, french);
  for (const c of root.childNodes) walk(c, french);
}

/** surah name meanings ("The Opener") come from data, so they are added from the bundled French list */
async function surahNames() {
  try {
    const en = (await (await fetch('/data/chapters.json')).json()) as { id: number; translated_name: { name: string } }[];
    const fr = (await (await fetch('/data/chapters-fr.json')).json()) as Record<string, string>;
    for (const c of en) if (fr[c.id]) extra[c.translated_name.name] = fr[c.id];
  } catch {
    /* not in this build: the names stay in English */
  }
}

/** Show the interface in French (or restore English) and keep doing so as it changes. Returns a stop function. */
export function applyLanguage(french: boolean): () => void {
  document.documentElement.lang = french ? 'fr' : 'en';
  walk(document.body, french);
  if (!french) return () => {};
  const mo = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach((n) => walk(n, true));
      else if (m.type === 'characterData') doText(m.target as Text, true);
      else doAttrs(m.target as Element, true);
    }
  });
  mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  let live = true;
  surahNames().then(() => live && walk(document.body, true));
  return () => {
    live = false;
    mo.disconnect();
  };
}
