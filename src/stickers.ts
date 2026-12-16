// What 小表情 shows (user, 2026-12-15: https://emojirepo.org/zh 改成对接这里面的，不要meme了): every standard emoji as a 3D picture, and the small faces of 小红书 and
// TikTok. The list with names and search words lies in the app (emoji-index.json, made by scripts/emoji-index.mjs from that site's public pages); the
// pictures come from there once and are then kept on this Mac (memes.rs, scheme emoji://), so showing and copying one never waits for the network again.
const PIC = '__TAURI_INTERNALS__' in window ? 'emoji://localhost/' : 'https://image.emojirepo.org/'; // (browser preview: straight from the site)
/** where to load a picture from */
export const src = (pic: string) => PIC + pic;
/** the drawings there are of an emoji */
export const STYLES = [['3d', '3D'], ['apple', '苹果'], ['google', '谷歌'], ['twitter', '推特'], ['facebook', '脸书']] as const;
export type Style = (typeof STYLES)[number][0];
export type Sticker = { name: string; /** the character itself */ text?: string; /** its picture (folder/file), and what to show where that one is missing */ pics(style: Style): string[] };
/** so many at a time: five by five */
export const BATCH = 25;
export const GROUPS = ['笑脸', '人物', '动物', '食物', '出行', '活动', '物品', '符号'];
export type Kind = 'all' | 'red' | 'tik';

type Index = { all: [code: string, group: number, name: string, words: string, three: string][]; red: [file: string, name: string, code: string][]; tik: [file: string, name: string, code: string][] };
type Entry = { s: Sticker; kind: Kind; group: number; words: string[] };
let entries: Promise<Entry[]> | null = null;
const load = () => (entries ??= import('./emoji-index.json').then((m) => {
  const j = m.default as unknown as Index;
  const low = (t: string) => t.toLowerCase().split(/\s+/).filter(Boolean);
  return [
    ...j.all.map(([code, group, name, words, three]): Entry => {
      const at = (s: Style) => (s === '3d' ? three && `3d-emoji/${three}.png` : `${s}/${code}.png`);
      return { s: { name, text: String.fromCodePoint(...code.split('-').map((c) => parseInt(c, 16))), pics: (s) => [...new Set([at(s), at('apple'), at('3d')])].filter(Boolean) }, kind: 'all', group, words: low(words) };
    }),
    ...j.red.map(([file, name, code]): Entry => ({ s: { name: code.replace(/^\[|R?\]$/g, '') || name, pics: () => [`rednote-emoji/${file}`] }, kind: 'red', group: -1, words: low(name) })),
    ...j.tik.map(([file, name, code]): Entry => ({ s: { name, pics: () => [`tiktok/${file}`] }, kind: 'tik', group: -1, words: low(code.replace(/[[\]]/g, '')) })),
  ];
}));

/** how well it fits what was typed, 0 = not at all */
function fits(e: Entry, w: string): number {
  const n = e.s.name.toLowerCase();
  if (n === w || e.s.text === w) return 6;
  if (e.words.includes(w)) return 4;
  if (n.includes(w)) return 5;
  if (/^[\x20-\x7e]+$/.test(w)) return w.length > 2 && e.words.some((x) => x.startsWith(w)) ? 2 : 0;
  return e.words.some((x) => x.includes(w)) ? 3 : 0;
}
/** a chance order that is another one every day, and the same after a restart, so that nothing is fetched anew for it */
const shuffled = <T>(l: T[], id: string) => {
  let x = 7;
  for (const c of new Date().toDateString() + id) x = (Math.imul(x, 31) + c.charCodeAt(0)) | 0;
  const chance = () => {
    x = (x + 0x6d2b79f5) | 0;
    let t = Math.imul(x ^ (x >>> 15), 1 | x);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const a = [...l];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(chance() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const packs = new Map<string, Sticker[]>(); // (one chance order as long as the window lives: what was fetched beforehand is what comes)
/** all of a kind in a chance order, or what fits the words, the best first */
export async function pack(kind: Kind, group: number, find = ''): Promise<Sticker[]> {
  const words = find.trim().toLowerCase().split(/\s+/).filter(Boolean), all = await load();
  if (!words.length) {
    const id = kind + (kind === 'all' ? group : ''), l = packs.get(id) ?? shuffled(all.filter((e) => e.kind === kind && (kind !== 'all' || e.group === group)).map((e) => e.s), id);
    packs.set(id, l);
    return l;
  }
  return all
    .map((e) => ({ e, p: words.map((w) => fits(e, w)) }))
    .filter((x) => x.p.every(Boolean))
    .sort((a, b) => b.p.reduce((x, y) => x + y, 0) - a.p.reduce((x, y) => x + y, 0))
    .map((x) => x.e.s);
}

// ---------------------------------------------------------------- which drawing: the user's choice
const STYLE = 'tinypet-emoji-style';
export function style(): Style {
  const s = localStorage.getItem(STYLE);
  return STYLES.find(([id]) => id === s)?.[0] ?? '3d';
}
export const setStyle = (s: Style) => localStorage.setItem(STYLE, s);
/** one everybody knows, to show what a style looks like */
export const sample = (s: Style) => src(s === '3d' ? '3d-emoji/face_with_tears_of_joy_3d.png' : `${s}/1f602.png`);

/** the pictures of the first page of each kind that could be opened next, for fetching them beforehand */
export async function firstPages(look: Style, only?: number): Promise<string[]> {
  const ways: [Kind, number][] = only === undefined ? [...GROUPS.map((_, i): [Kind, number] => ['all', i]), ['red', -1], ['tik', -1]] : [['all', only]];
  return (await Promise.all(ways.map(([k, g]) => pack(k, g)))).flatMap((l) => l.slice(0, BATCH).map((m) => m.pics(look)[0]));
}
